#!/usr/bin/env node
/**
 * 上传试探包构建（maint/tools/build-upload-set.mjs）
 * ==================================================
 * 背景：平台返回 `17416: ready skill "X" cannot be overwritten by legacy latest`。
 * 这不是格式错误，而是「同名技能已存在，且不允许被 zip 上传覆盖」的守卫。
 *
 * 上一版把 4 个包都写成同一个 name（legal-calculator-cn），于是第一个装成之后，
 * 后续每一个都撞在同一个 name 上——探针自己把自己堵死，等于没测。教训写在这里：
 * **一个包一个 name，且都不能是技能库里已有的名字。**
 *
 * 本版产出 3 个包，名字互不相同、且都是全新名字，可以任意顺序单独上传：
 *
 *   probe-min2                仅 1 个 SKILL.md      → 验「通道/入口/账号」
 *   legal-calculator-suite    完整包，SKILL.md 在根 → 主推（WorkBuddy / 豆包 都要扁平）
 *   legal-calculator-suite-n  完整包，套 <name>/    → 备选（千问要「顶层目录 = name」）
 *
 * 与正式件的差异只有三处：ASCII 文件名、ASCII 且全新的 name、frontmatter 只留
 * name／description／license／version + metadata{}。正文、lib/、scripts/、assets/
 * 与正式包逐字节相同。
 *
 * 产物写 release/upload/，不参与 release/SHA256SUMS.txt（那是正式发布件）。
 * 用法：node maint/tools/build-upload-set.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '../..');
const SRC = path.join(ROOT, 'skill');
const OUT = path.join(ROOT, 'release/upload');
const TMP = path.join(ROOT, '.uploadstage');

const verSrc = fs.readFileSync(path.join(ROOT, 'src/core/version.ts'), 'utf8');
const pick = (k) => {
  const m = verSrc.match(new RegExp(`export const ${k} = '([^']+)'`));
  if (!m) throw new Error(`version.ts 缺少 ${k}`);
  return m[1];
};
const VERSION = pick('VERSION');
const PRODUCT = pick('PRODUCT_NAME');

/* 全新名：不得与技能库中已有的 legal-calculator / 法律计算器大全 / legal-calculator-cn /
   legal-calculator-cn-probe 重复，否则必然再次撞 17416。 */
const NAME_MIN = 'lc-probe-min2';
const NAME_FLAT = 'legal-calculator-suite';
const NAME_WRAP = 'legal-calculator-suite-n';

function sh(cmd, args, cwd) {
  execFileSync(cmd, args, { cwd, stdio: ['ignore', 'ignore', 'inherit'] });
}

/** 从真源 SKILL.md 生成上传用 frontmatter：只留规范键 + 顶层 version（避免被判成 latest） */
function compatMd(raw, name) {
  const end = raw.indexOf('\n---', 3);
  const fm = raw.slice(3, end);
  const body = raw.slice(end + 4).replace(/^\n+/, '');
  const get = (k) => (fm.match(new RegExp(`^${k}:\\s*(.+)$`, 'm')) ?? [])[1]?.trim() ?? '';
  return [
    '---',
    `name: ${name}`,
    `description: ${get('description')}`,
    `version: "${VERSION}"`,
    `license: ${get('license')}`,
    'metadata:',
    `  display_name: ${get('display_name') || PRODUCT}`,
    '  display_description: 45 个法律计算器：诉讼费、律师费、保全费与担保费、利息违约金、劳动争议、税务与法务成本。',
    `  version: "${VERSION}"`,
    '  author: 胡皓',
    '  icon: ./assets/icon.png',
    '---',
    '',
    body,
  ].join('\n');
}

function zipFlat(dir, out) {
  if (fs.existsSync(out)) fs.unlinkSync(out);
  sh('zip', ['-r', '-X', '-q', out, ...fs.readdirSync(dir)], dir);
}
function zipDir(parent, dirName, out) {
  if (fs.existsSync(out)) fs.unlinkSync(out);
  sh('zip', ['-r', '-X', '-q', out, dirName], parent);
}

fs.rmSync(TMP, { recursive: true, force: true });
fs.mkdirSync(TMP, { recursive: true });
fs.mkdirSync(OUT, { recursive: true });
for (const f of fs.readdirSync(OUT)) fs.unlinkSync(path.join(OUT, f));

const raw = fs.readFileSync(path.join(SRC, 'SKILL.md'), 'utf8');
const rows = [];

/* ── 0) 最小包：只测通道 ── */
const minDir = path.join(TMP, 'min');
fs.mkdirSync(minDir);
fs.writeFileSync(
  path.join(minDir, 'SKILL.md'),
  `---
name: ${NAME_MIN}
description: 导入通道自检用最小技能，只回答一句固定文本，不执行任何脚本。当用户说「探针自检」时返回一行确认信息。
version: "1.0.0"
metadata:
  display_name: 导入探针（可删）
  display_description: 仅用于验证平台能否导入技能包，装完即可卸载。
  version: "1.0.0"
---

# 导入探针

被调用时只回复一行：\`probe ok\`。不读写文件、不联网、不执行命令。
`,
);
const probeZip = path.join(OUT, 'probe-min2.zip');
zipFlat(minDir, probeZip);
rows.push({ file: probeZip, note: '0 最小探针（1 个文件，<2 KB）：只验通道／入口／账号' });

/* ── 1) 扁平完整包（WorkBuddy、豆包都要求 SKILL.md 在包根） ── */
const flatDir = path.join(TMP, 'flat');
fs.cpSync(SRC, flatDir, { recursive: true });
fs.writeFileSync(path.join(flatDir, 'SKILL.md'), compatMd(raw, NAME_FLAT));
const flatZip = path.join(OUT, `${NAME_FLAT}.zip`);
zipFlat(flatDir, flatZip);
rows.push({ file: flatZip, note: '1 完整包·扁平（主推）：SKILL.md 在包根，功能齐全' });

/* ── 2) 套目录完整包（千问：顶层目录名须 = name） ── */
const wrapDir = path.join(TMP, 'wrap');
fs.cpSync(SRC, path.join(wrapDir, NAME_WRAP), { recursive: true });
fs.writeFileSync(path.join(wrapDir, NAME_WRAP, 'SKILL.md'), compatMd(raw, NAME_WRAP));
const wrapZip = path.join(OUT, `${NAME_WRAP}.zip`);
zipDir(wrapDir, NAME_WRAP, wrapZip);
rows.push({ file: wrapZip, note: '2 完整包·套目录（备选）：<name>/SKILL.md，目录名 = name' });

/* ── 自检：每个包的结构、name、体积 ── */
function inspect(zip, expectFlat) {
  const entries = execFileSync('unzip', ['-Z1', zip], { encoding: 'utf8' })
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
  const rootMd = entries.includes('SKILL.md');
  if (expectFlat && !rootMd) throw new Error(`${path.basename(zip)} 应扁平但根目录无 SKILL.md`);
  const mdPath = rootMd ? 'SKILL.md' : `${entries[0].split('/')[0]}/SKILL.md`;
  const md = execFileSync('unzip', ['-p', zip, mdPath], { encoding: 'utf8' });
  const name = (md.match(/^name:\s*(.+)$/m) ?? [])[1]?.trim();
  const size = fs.statSync(zip).size;
  const total = Number(
    execFileSync('unzip', ['-l', zip], { encoding: 'utf8' }).trim().split('\n').pop()?.trim().split(/\s+/)[0],
  );
  return { name, size, total, entries: entries.length, mdPath };
}

/* 名字唯一性：三个包不得互相重名，也不得撞上已安装的技能名 */
const installed = new Set();
for (const d of fs.readdirSync(path.join(process.env.HOME ?? '/root', '.codebuddy/skills'))) {
  const f = path.join(process.env.HOME ?? '/root', '.codebuddy/skills', d, 'SKILL.md');
  if (!fs.existsSync(f)) continue;
  const n = (fs.readFileSync(f, 'utf8').match(/^name:\s*(.+)$/m) ?? [])[1]?.trim().replace(/^"|"$/g, '');
  if (n) installed.add(n);
}

console.log('上传试探包 → release/upload/\n');
const seen = new Set();
for (const r of rows) {
  const i = inspect(r.file, !r.file.includes(`${NAME_WRAP}.zip`));
  if (seen.has(i.name)) throw new Error(`包间重名：${i.name}`);
  if (installed.has(i.name)) throw new Error(`name 已在技能库中：${i.name}（必然撞 17416）`);
  seen.add(i.name);
  console.log(
    `  ${path.basename(r.file).padEnd(30)} ${(i.size < 1024 ? `${i.size} B` : `${Math.round(i.size / 1024)} KB`).padStart(6)}` +
      `  解压 ${(i.total / 1048576).toFixed(2)} MiB  ${String(i.entries).padStart(2)} 项` +
      `  name=${i.name}\n      ${r.note}`,
  );
}

/* ── 官方校验器（若本机存在 skill-creator 的 quick_validate.py） ── */
const validator = path.join(
  process.env.HOME ?? '/root',
  '.codebuddy/skills/skill_2053082698440450048/scripts/quick_validate.py',
);
if (fs.existsSync(validator) && fs.existsSync('/usr/bin/python3')) {
  console.log('\n官方 quick_validate.py：');
  for (const [label, dir] of [
    ['扁平', flatDir],
    ['套目录', path.join(wrapDir, NAME_WRAP)],
  ]) {
    const out = execFileSync('python3', [validator, dir], { encoding: 'utf8' }).trim();
    console.log(`  ${label.padEnd(4)} ${out}`);
  }
}

const sum = rows.map((r) => {
  const h = crypto.createHash('sha256').update(fs.readFileSync(r.file)).digest('hex');
  return `${h}  ${path.basename(r.file)}`;
});
fs.writeFileSync(path.join(OUT, 'SHA256SUMS-upload.txt'), sum.join('\n') + '\n', 'utf8');
console.log(`\nSHA256SUMS-upload.txt：${sum.length} 行`);
fs.rmSync(TMP, { recursive: true, force: true });
