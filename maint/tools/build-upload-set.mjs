#!/usr/bin/env node
/**
 * 上传试探包构建（maint/tools/build-upload-set.mjs）
 * ==================================================
 * 为什么要单独一套：release/ 下的正式包名是中文（产品名 + 版本 + 平台后缀），
 * 而「上传失败」目前无法在沙箱内复现——客户端上传属于 GUI 行为，本机日志不留痕。
 * 与其继续猜，不如把三个可疑变量做成可分辨的包，一次传一个，用结果定位：
 *
 *   A 文件名编码      → 全部改用纯 ASCII 文件名（含中文的文件名在 multipart 里常被截断）
 *   B 技能重名        → name 统一改为 legal-calculator-cn（本机已存在 legal-calculator 两份）
 *   C 包层级          → 同时给「扁平（SKILL.md 在包根）」与「套目录（<name>/）」两种
 *   D 通道是否通      → 一个仅 2 KB 的最小包，若能装说明平台通道正常，问题在内容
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
/* 唯一名：本机已有 legal-calculator 两份，改名避开「技能名已被占用」 */
const UPLOAD_NAME = 'legal-calculator-cn';

function sh(cmd, args, cwd) {
  execFileSync(cmd, args, { cwd, stdio: ['ignore', 'ignore', 'inherit'] });
}

/** 从真源 SKILL.md 生成上传用 frontmatter：只留规范键，name 用唯一 ASCII 名 */
function compatMd(raw, name) {
  const end = raw.indexOf('\n---', 3);
  const fm = raw.slice(3, end);
  const body = raw.slice(end + 4).replace(/^\n+/, '');
  const get = (k) => (fm.match(new RegExp(`^${k}:\\s*(.+)$`, 'm')) ?? [])[1]?.trim() ?? '';
  return [
    '---',
    `name: ${name}`,
    `description: ${get('description')}`,
    'metadata:',
    `  display_name: ${get('display_name') || PRODUCT}`,
    '  display_description: 45 个法律计算器：诉讼费、律师费、保全费与担保费、利息违约金、劳动争议、税务与法务成本。',
    `  version: "${VERSION}"`,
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

/* ── 0) 最小包：只测通道，2 KB 以内 ── */
const minDir = path.join(TMP, 'min');
fs.mkdirSync(minDir);
fs.writeFileSync(
  path.join(minDir, 'SKILL.md'),
  `---
name: ${UPLOAD_NAME}-probe
description: 导入通道自检用最小技能，只回答一句固定文本，不执行任何脚本。当用户说「探针自检」时返回一行确认信息。
metadata:
  display_name: 导入探针（可删）
  display_description: 仅用于验证平台能否导入技能包，装完即可卸载。
  version: "1.0.0"
---

# 导入探针

被调用时只回复一行：\`probe ok\`。不读写文件、不联网、不执行命令。
`,
);
const probeZip = path.join(OUT, 'probe-min.zip');
zipFlat(minDir, probeZip);
rows.push({ file: probeZip, note: '0 最小探针（1 个文件，<2 KB）：验证平台通道' });

/* ── 0.5) 文档包：只留 SKILL.md 精简版 + references + assets，去掉 lib/ 与 scripts/ ── */
const docDir = path.join(TMP, 'docs');
fs.mkdirSync(docDir);
for (const d of ['assets', 'references']) fs.cpSync(path.join(SRC, d), path.join(docDir, d), { recursive: true });
for (const f of ['CARD.md', 'LICENSE.md', 'VERSION.md']) fs.copyFileSync(path.join(SRC, f), path.join(docDir, f));
fs.writeFileSync(
  path.join(docDir, 'SKILL.md'),
  `---
name: ${UPLOAD_NAME}
description: 法律计算器大全（45 个计算器：诉讼费、律师费、保全费与担保费、利息违约金、劳动争议、税务、法务成本）。当需要测算案件受理费、保全费、律师费、LPR 利息、经济补偿金、工伤赔偿、印花税或汇总报告时使用。
metadata:
  display_name: 法律计算器大全 · 一站式诉讼测算
  display_description: 45 个法律计算器与报告导出，覆盖诉讼成本、劳动用工、税务与法务管理。
  version: "${VERSION}"
  icon: ./assets/icon.png
---

# 法律计算器大全

本包为**诊断用精简版**：只含文档与图标，不含计算内核（\`lib/\`）与脚本（\`scripts/\`），
因此只能查阅口径说明，不能执行测算。完整功能请安装 \`legal-calculator-cn-flat.zip\` 或
\`legal-calculator-cn-wrapped.zip\`。

## 它能做什么

45 个计算器覆盖七大类：诉讼费用（受理费／保全费／担保费／执行费／律师费）、利息与违约金、
劳动争议（经济补偿金／加班费／工伤）、时效与期限、税务（印花税／个税）、差旅费用、
法务成本与方案比选。

## 口径与边界

- 诉讼费按《诉讼费用交纳办法》分段累加，财产案件按标的额分十档。
- 律师费按标的额比例或计时／计件／风险代理，广东等地另有政府指导价。
- 所有结果仅供参考，正式立案与报价以法院、保险公司、律所书面口径为准。

详细规则见 \`references/DEV_SPEC.md\`。
`,
);
const docZip = path.join(OUT, `${UPLOAD_NAME}-docs.zip`);
zipFlat(docDir, docZip);
rows.push({ file: docZip, note: '0.5 文档包（无 lib/scripts，约 250 KB）：区分「体积」与「脚本」' });

/* ── 1) 扁平完整包（豆包等要求 SKILL.md 在包根） ── */
const flatDir = path.join(TMP, 'flat');
fs.cpSync(SRC, flatDir, { recursive: true });
fs.writeFileSync(path.join(flatDir, 'SKILL.md'), compatMd(raw, UPLOAD_NAME));
const flatZip = path.join(OUT, `${UPLOAD_NAME}-flat.zip`);
zipFlat(flatDir, flatZip);
rows.push({ file: flatZip, note: '1 扁平完整包（SKILL.md 在包根）' });

/* ── 2) 套目录完整包（WorkBuddy / 千问：<name>/SKILL.md） ── */
const wrapDir = path.join(TMP, 'wrap');
fs.cpSync(SRC, path.join(wrapDir, UPLOAD_NAME), { recursive: true });
fs.writeFileSync(path.join(wrapDir, UPLOAD_NAME, 'SKILL.md'), compatMd(raw, UPLOAD_NAME));
const wrapZip = path.join(OUT, `${UPLOAD_NAME}-wrapped.zip`);
zipDir(wrapDir, UPLOAD_NAME, wrapZip);
rows.push({ file: wrapZip, note: '2 套目录完整包（<name>/SKILL.md，目录名=name）' });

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

console.log('上传试探包 → release/upload/\n');
for (const r of rows) {
  const i = inspect(r.file, !r.file.includes('wrapped'));
  console.log(
    `  ${path.basename(r.file).padEnd(34)} ${(i.size < 1024 ? `${i.size} B` : `${Math.round(i.size / 1024)} KB`).padStart(6)}` +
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
    ['套目录', path.join(wrapDir, UPLOAD_NAME)],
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
