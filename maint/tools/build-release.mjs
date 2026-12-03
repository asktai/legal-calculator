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
 *   5. <产品>-千问版_v<版本>_<日期>_(<slug>).zip  千问：顶层 <slug>/、name=slug
 *   6. <产品>-豆包版_v<版本>_<日期>_(<slug>).zip  豆包：SKILL.md 在包根、metadata 三件套齐全
 *
 * 变体包不是专版：正文与 assets/lib/scripts 与 .skill 同源同字节，唯一差异是 SKILL.md 的
 * frontmatter（name 改技术标识、展示信息搬进 metadata、去掉平台不认的顶层扩展键）。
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

/**
 * 出包清单（2026-12-03 定版）：
 *   <base>.skill            技能包，顶层 <SLUG>/，保留真源完整 frontmatter —— WorkBuddy 原生形态 / 更新源
 *   <base>.zip              扁平通用包，SKILL.md 在包根，compat frontmatter —— WorkBuddy / 豆包 / 千问 都能装
 *   <base>-src.zip          完整工程源码 —— 归档，勿传技能库
 *   <base>.html             单文件网页版 —— 双击即用
 *   <qwenBase>.zip          千问版，顶层目录 = SLUG，compat frontmatter —— 千问要求「目录名 = name」
 *
 * 豆包不出专版：它的硬要求（SKILL.md 在包根、metadata 齐全、ASCII name）正是扁平 .zip 的形态，
 * 2026-12-03 实测可直接安装；少一个变体，就少一处"改了一处忘了另一处"。
 */

const kb = (n) => `${(n / 1024).toFixed(1)} KB`;
const mib = (n) => `${(n / 1048576).toFixed(2)} MiB`;

function sh(cmd, args, cwd) {
  execFileSync(cmd, args, { cwd, stdio: ['ignore', 'ignore', 'inherit'] });
}

/* 平台变体用的简介（豆包 metadata.display_description 必填；真源的 description 太长不适合展示位） */
const SHORT_DESC =
  '45 个法律计算器：诉讼费、律师费、保全费与担保费、利息违约金、劳动争议、税务与法务成本，可汇总为可导出报告。';

/**
 * 生成平台通用的最小 frontmatter。
 * 真源 frontmatter 面向 WorkBuddy（顶层 display_name / slug / tags / icon / banner / allowed-tools），
 * 豆包开放平台只认 name / description / metadata{display_name,display_description,icon}，
 * 千问只认 ASCII name；顶层多余键在严格校验器下会被判「格式错误」。
 * 这里只保留规范内的键，name 固定为技术标识，展示名放进 metadata——正文与其余文件逐字节不变。
 */
function compatSkillMd(raw) {
  if (!raw.startsWith('---')) throw new Error('SKILL.md 未以 frontmatter 开头');
  const end = raw.indexOf('\n---', 3);
  if (end < 0) throw new Error('SKILL.md frontmatter 未闭合');
  const fm = raw.slice(3, end);
  const body = raw.slice(end + 4).replace(/^\n+/, ''); // 闭括号之后的正文，去掉前导空行
  const get = (k) => (fm.match(new RegExp(`^${k}:\\s*(.+)$`, 'm')) ?? [])[1]?.trim() ?? '';
  const desc = get('description');
  const license = get('license');
  if (!desc) throw new Error('SKILL.md frontmatter 缺少 description（平台必填）');
  const displayName = get('display_name') || PRODUCT;
  const head = [
    '---',
    `name: ${SLUG}`,
    `display_name: ${displayName}`,
    `description: ${desc}`,
    `version: "${VERSION}"`,
    ...(license ? [`license: ${license}`] : []),
    'metadata:',
    `  display_name: ${displayName}`,
    `  display_description: ${SHORT_DESC}`,
    `  version: "${VERSION}"`,
    `  author: ${get('author') || ''}`,
    '  icon: ./assets/icon.png',
    '---',
  ].join('\n');
  return `${head}\n\n${body}`;
}

/** 打包目录内容到压缩包根部（不套一层目录）——豆包要求 SKILL.md 位于 ZIP 根 */
function zipFlat(dir, outPath) {
  if (fs.existsSync(outPath)) fs.unlinkSync(outPath);
  sh('zip', ['-r', '-X', '-q', outPath, ...fs.readdirSync(dir)], dir);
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

/** 校验变体包：顶层目录名与 name 一致（千问要求）、且顶层 display_name 为中文（WorkBuddy 面板读取） */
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
  assertDisplayName(md, '变体包');
  return { top, name };
}

/**
 * 顶层 display_name 必须是中文且与 metadata.display_name 一致。
 *
 * 为什么两处都要写：WorkBuddy 面板读 **顶层** display_name（官方内置技能 skill-creator 即
 * `name: skill-creator` + `display_name: 技能创建指南` 的写法）；豆包／千问的校验器读
 * **metadata.display_name**。只写 metadata 会让 WorkBuddy 面板显示英文标识
 * `legal-calculator-suite`，只写顶层则豆包判缺项。双写是唯一同时满足的形态。
 */
function assertDisplayName(md, where) {
  const fm = md.slice(0, md.indexOf('\n---', 3));
  const top = (fm.match(/^display_name:\s*(.+)$/m) ?? [])[1]?.trim() ?? '';
  const meta = (fm.match(/^\s+display_name:\s*(.+)$/m) ?? [])[1]?.trim() ?? '';
  if (!top) throw new Error(`${where} 缺顶层 display_name：WorkBuddy 面板会显示英文标识`);
  if (!/[\u4e00-\u9fa5]/.test(top)) throw new Error(`${where} display_name「${top}」不含中文`);
  if (meta && meta !== top) throw new Error(`${where} 顶层与 metadata 的 display_name 不一致：「${top}」vs「${meta}」`);
  return top;
}

/** 校验扁平包：SKILL.md 在包根、无外层目录、name=技术标识、顶层+metadata 双写展示名 */
function verifyFlat(zipPath, expectName) {
  const entries = execFileSync('unzip', ['-Z1', zipPath], { encoding: 'utf8' })
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
  if (!entries.includes('SKILL.md')) {
    const tops = [...new Set(entries.map((p) => p.split('/')[0]))];
    throw new Error(`扁平包根目录缺 SKILL.md（实际顶层：${tops.slice(0, 4).join(', ')}）`);
  }
  const md = execFileSync('unzip', ['-p', zipPath, 'SKILL.md'], { encoding: 'utf8' });
  const fm = md.slice(0, md.indexOf('\n---', 3));
  const name = (fm.match(/^name:\s*(.+)$/m) ?? [])[1]?.trim();
  if (name !== expectName) throw new Error(`扁平包 name=${name}，应为 ${expectName}`);
  for (const k of ['display_name', 'display_description', 'icon']) {
    if (!new RegExp(`^\\s+${k}:\\s*\\S`, 'm').test(fm)) throw new Error(`扁平包 metadata 缺 ${k}（豆包必填）`);
  }
  assertDisplayName(md, '扁平包');
  /* slug / banner / tags / allowed-tools 仍视为严格校验器可能拒收的扩展键；
     display_name 已改为白名单（WorkBuddy 面板靠它） */
  const bad = ['slug', 'banner', 'tags', 'allowed-tools'].filter((k) => new RegExp(`^${k}:`, 'm').test(fm));
  if (bad.length) throw new Error(`扁平包 frontmatter 仍有顶层扩展键：${bad.join('、')}`);
  return { name };
}

fs.mkdirSync(REL, { recursive: true });
fs.rmSync(TMP, { recursive: true, force: true });
fs.mkdirSync(TMP, { recursive: true });

const rows = [];

/* 1) .skill —— 顶层 <id>/ 包住 skill/，保留真源完整 frontmatter（WorkBuddy 原生形态 / 更新源） */
fs.cpSync(path.join(ROOT, 'skill'), path.join(TMP, SLUG), { recursive: true });
const skillPath = path.join(REL, `${base}.skill`);
zipDir(TMP, SLUG, skillPath);
rows.push({ name: `${base}.skill`, file: skillPath, note: `技能包（顶层 ${SLUG}/，原始 frontmatter）` });

/* 2) .zip —— 扁平通用包：SKILL.md 在包根，WorkBuddy／豆包／千问都能装（最宽容的形态） */
const flatStage = path.join(TMP, 'flat');
fs.cpSync(path.join(ROOT, 'skill'), flatStage, { recursive: true });
const rawSkillMd = fs.readFileSync(path.join(ROOT, 'skill/SKILL.md'), 'utf8');
fs.writeFileSync(path.join(flatStage, 'SKILL.md'), compatSkillMd(rawSkillMd));
const flatZip = path.join(REL, `${base}.zip`);
zipFlat(flatStage, flatZip);
rows.push({ name: `${base}.zip`, file: flatZip, note: '通用安装包（扁平 · SKILL.md 在包根）' });

/* 3) -src.zip —— 完整工程，白名单 */
const projRoot = path.join(TMP, 'proj');
const projDir = path.join(projRoot, base);
fs.mkdirSync(projDir, { recursive: true });
for (const f of ['index.html', 'package.json', 'pnpm-lock.yaml', 'README.md', 'tsconfig.json', 'vite.config.ts']) {
  fs.copyFileSync(path.join(ROOT, f), path.join(projDir, f));
}
for (const d of ['dist', 'examples', 'skill', 'src']) {
  fs.cpSync(path.join(ROOT, d), path.join(projDir, d), { recursive: true });
}
const projZip = path.join(REL, `${base}-src.zip`);
zipDir(projRoot, base, projZip);
rows.push({ name: `${base}-src.zip`, file: projZip, note: '完整工程源码（勿传技能库）' });

/* 4) .html —— 单文件网页版 */
const single = path.join(ROOT, 'dist-single/index.html');
if (!fs.existsSync(single)) throw new Error('缺少 dist-single/index.html，请先 SINGLE=1 npx vite build');
const htmlPath = path.join(REL, `${base}.html`);
fs.copyFileSync(single, htmlPath);
rows.push({ name: `${base}.html`, file: htmlPath, note: '单文件网页版' });

/* 5) -千问版.zip —— 顶层目录 = 技能名（千问硬要求），frontmatter 只留规范字段 */
const qStage = path.join(TMP, 'qwen');
const qDir = path.join(qStage, SLUG);
fs.cpSync(path.join(ROOT, 'skill'), qDir, { recursive: true });
fs.writeFileSync(path.join(qDir, 'SKILL.md'), compatSkillMd(rawSkillMd));
const qwenZip = path.join(REL, `${qwenBase}.zip`);
zipDir(qStage, SLUG, qwenZip);
rows.push({ name: `${qwenBase}.zip`, file: qwenZip, note: `千问（顶层 ${SLUG}/ · name: ${SLUG}）` });

/* 豆包不再出专版：第 2 件那个扁平 .zip 它直接能用（2026-12-03 实测），少一个变体少一处走样 */

/* ── 体积与合规自检 ── */
const skillTotal = unzipTotal(skillPath);
const flatTotal = unzipTotal(flatZip);
const qwenTotal = unzipTotal(qwenZip);
const variant = verifyVariant(qwenZip, SLUG);
const flat = verifyFlat(flatZip, SLUG);
const limits = [
  { what: '技能库解压上限（.skill）', limit: 5242880, got: skillTotal, unit: mib },
  { what: '技能库解压上限（.zip 通用包）', limit: 5242880, got: flatTotal, unit: mib },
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
console.log(`  OK   千问包结构：顶层 ${variant.top}/ · SKILL.md name=${variant.name}`);
console.log(`  OK   通用包结构：SKILL.md 在包根 · name=${flat.name} · metadata 三件套齐全`);

const over = limits.filter((l) => l.got > l.limit);
if (over.length) {
  console.error(`\n体积超限，未写校验和：${over.map((l) => l.what).join('、')}`);
  process.exit(1);
}

fs.writeFileSync(path.join(REL, 'SHA256SUMS.txt'), lines.join('\n') + '\n', 'utf8');
console.log(`\nSHA256SUMS.txt：${lines.length} 行`);
fs.rmSync(TMP, { recursive: true, force: true });
