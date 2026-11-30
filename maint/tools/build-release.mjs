#!/usr/bin/env node
/**
 * 发布件构建（maint/tools/build-release.mjs）
 * ============================================
 * 一条命令产出 release/ 下的全部发布件，并重写 SHA256SUMS.txt。
 *
 * 产物（版本号／日期／产品名从 src/core/version.ts 读取，不硬编码）：
 *   1. <产品>_v<版本>_<日期>_(<slug>).skill       技能包，顶层 <slug>/
 *   2. <产品>_v<版本>_<日期>_(<slug>).skill.zip   与 .skill 逐字节相同，供只认 .zip 的上传框
 *   3. <产品>_v<版本>_<日期>_(<slug>).zip         完整工程，白名单打包（开发者用，勿传技能库）
 *   4. <产品>_v<版本>_<日期>_(<slug>).html        单文件网页版（dist-single 原样）
 *   5. <产品>-千问版_v<版本>_<日期>_(<slug>).zip  千问工作版变体：只把 SKILL.md 的 name 改成 slug
 *
 * 变体包不是专版：内容与 .skill 同源同字节，唯一差异是 frontmatter 的一行 name。
 * 真源（skill/SKILL.md）保持中文 name，WorkBuddy 侧行为不变，也不维护第二套工程。
 *
 * 用法：node maint/tools/build-release.mjs
 * 前置：npm run build && SINGLE=1 npx vite build（需有 dist-single/index.html）
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '../..');
const REL = path.join(ROOT, 'release');
const TMP = path.join(ROOT, '.buildstage');

/* ── 版本常量：正则解析，避免为读四个字符串而引 TS 运行时 ── */
const verSrc = fs.readFileSync(path.join(ROOT, 'src/core/version.ts'), 'utf8');
const pick = (key) => {
  const m = verSrc.match(new RegExp(`export const ${key} = '([^']+)'`));
  if (!m) throw new Error(`src/core/version.ts 缺少常量 ${key}`);
  return m[1];
};
const VERSION = pick('VERSION');
const PRODUCT = pick('PRODUCT_NAME');
const SLUG = pick('SLUG');
const DATE = pick('RELEASE_DATE').replace(/-/g, '');

const base = `${PRODUCT}_v${VERSION}_${DATE}_(${SLUG})`;
const qwenBase = `${PRODUCT}-千问版_v${VERSION}_${DATE}_(${SLUG})`;

const kb = (n) => `${(n / 1024).toFixed(1)} KB`;
const mib = (n) => `${(n / 1048576).toFixed(2)} MiB`;

function sh(cmd, args, cwd) {
  execFileSync(cmd, args, { cwd, stdio: ['ignore', 'ignore', 'inherit'] });
}

/** 打包：把 srcParent/<dirName> 压成 outPath，压缩包顶层即 dirName */
function zipDir(srcParent, dirName, outPath) {
  if (fs.existsSync(outPath)) fs.unlinkSync(outPath);
  sh('zip', ['-r', '-X', '-q', outPath, dirName], srcParent);
}

/** 解压总量（用于核对平台体积上限） */
function unzipTotal(zipPath) {
  const out = execFileSync('unzip', ['-l', zipPath], { encoding: 'utf8' });
  const last = out.trim().split('\n').pop() ?? '';
  return Number(last.trim().split(/\s+/)[0]) || 0;
}

/** 校验 zip 顶层目录名与 SKILL.md 的 name 是否一致（千问硬要求） */
function verifyVariant(zipPath, expectName) {
  /* -Z1 只列路径，每行一个，不受列宽对齐影响（-l 的 Name 列会因数值位数漂移） */
  const entries = execFileSync('unzip', ['-Z1', zipPath], { encoding: 'utf8' })
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
  const tops = new Set(entries.map((p) => p.split('/')[0]));
  if (tops.size !== 1) throw new Error(`变体包顶层目录应唯一，实际：${[...tops].join(', ')}`);
  const [top] = [...tops];
  if (top !== expectName) throw new Error(`变体包顶层目录 ${top} ≠ 技能名 ${expectName}`);
  const md = execFileSync('unzip', ['-p', zipPath, `${top}/SKILL.md`], { encoding: 'utf8' });
  const name = (md.match(/^name:\s*(.+)$/m) ?? [])[1]?.trim();
  if (name !== expectName) throw new Error(`变体包 SKILL.md 的 name 为「${name}」，应为 ${expectName}`);
  return { top, name };
}

fs.mkdirSync(REL, { recursive: true });
fs.rmSync(TMP, { recursive: true, force: true });
fs.mkdirSync(TMP, { recursive: true });

const rows = [];

/* 1) .skill —— 顶层 <slug>/ 包住 skill/ */
fs.cpSync(path.join(ROOT, 'skill'), path.join(TMP, SLUG), { recursive: true });
const skillPath = path.join(REL, `${base}.skill`);
zipDir(TMP, SLUG, skillPath);
rows.push({ name: `${base}.skill`, file: skillPath, note: `技能包（顶层 ${SLUG}/）` });

/* 2) .skill.zip —— 同字节，只换扩展名 */
const skillZipPath = path.join(REL, `${base}.skill.zip`);
fs.copyFileSync(skillPath, skillZipPath);
rows.push({ name: `${base}.skill.zip`, file: skillZipPath, note: '与 .skill 逐字节相同' });

/* 3) .zip —— 完整工程，白名单 */
const projRoot = path.join(TMP, 'proj');
const projDir = path.join(projRoot, base);
fs.mkdirSync(projDir, { recursive: true });
for (const f of ['index.html', 'package.json', 'pnpm-lock.yaml', 'README.md', 'tsconfig.json', 'vite.config.ts']) {
  fs.copyFileSync(path.join(ROOT, f), path.join(projDir, f));
}
for (const d of ['dist', 'examples', 'skill', 'src']) {
  fs.cpSync(path.join(ROOT, d), path.join(projDir, d), { recursive: true });
}
const projZip = path.join(REL, `${base}.zip`);
zipDir(projRoot, base, projZip);
rows.push({ name: `${base}.zip`, file: projZip, note: '完整工程（勿传技能库）' });

/* 4) .html —— 单文件网页版 */
const single = path.join(ROOT, 'dist-single/index.html');
if (!fs.existsSync(single)) throw new Error('缺少 dist-single/index.html，请先 SINGLE=1 npx vite build');
const htmlPath = path.join(REL, `${base}.html`);
fs.copyFileSync(single, htmlPath);
rows.push({ name: `${base}.html`, file: htmlPath, note: '单文件网页版' });

/* 5) -千问版.zip —— 只改 name，其余同源 */
const qStage = path.join(TMP, 'qwen');
const qDir = path.join(qStage, SLUG);
fs.cpSync(path.join(ROOT, 'skill'), qDir, { recursive: true });
const qSkillMd = path.join(qDir, 'SKILL.md');
const raw = fs.readFileSync(qSkillMd, 'utf8');
const patched = raw.replace(/^name:.*$/m, `name: ${SLUG}`);
if (patched === raw) throw new Error('变体包未改到 name 行，检查 SKILL.md frontmatter');
fs.writeFileSync(qSkillMd, patched);
const qwenZip = path.join(REL, `${qwenBase}.zip`);
zipDir(qStage, SLUG, qwenZip);
rows.push({ name: `${qwenBase}.zip`, file: qwenZip, note: `千问工作版（name: ${SLUG}）` });

/* ── 体积与合规自检 ── */
const skillTotal = unzipTotal(skillPath);
const qwenTotal = unzipTotal(qwenZip);
const variant = verifyVariant(qwenZip, SLUG);
const limits = [
  { what: '技能库解压上限', limit: 5242880, got: skillTotal, unit: mib },
  { what: '千问 zip 包上限', limit: 10 * 1048576, got: fs.statSync(qwenZip).size, unit: mib },
  { what: '千问解压合规（无硬上限，仅记录）', limit: Infinity, got: qwenTotal, unit: mib },
];

/* ── 校验和 ── */
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const lines = rows.map((r) => `${sha(r.file)}  ${r.name}`);

console.log(`发布件 v${VERSION}（${DATE}）→ release/\n`);
for (const r of rows) {
  const size = fs.statSync(r.file).size;
  console.log(`  ${r.name.padEnd(64)} ${kb(size).padStart(10)}  ${r.note}`);
}
console.log(`\n体积自检：`);
for (const l of limits) {
  const mark = l.got <= l.limit ? 'OK  ' : 'FAIL';
  const cap = Number.isFinite(l.limit) ? l.limit.toLocaleString('en-US') : '—';
  console.log(`  ${mark} ${l.what}：${l.unit(l.got)}（上限 ${cap}）`);
}
console.log(`  OK   变体包结构：顶层 ${variant.top}/ · SKILL.md name=${variant.name}`);

const over = limits.filter((l) => l.got > l.limit);
if (over.length) {
  console.error(`\n体积超限，未写校验和：${over.map((l) => l.what).join('、')}`);
  process.exit(1);
}

fs.writeFileSync(path.join(REL, 'SHA256SUMS.txt'), lines.join('\n') + '\n', 'utf8');
console.log(`\nSHA256SUMS.txt：${lines.length} 行`);
fs.rmSync(TMP, { recursive: true, force: true });
