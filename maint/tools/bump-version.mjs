#!/usr/bin/env node
/**
 * 版本号迭代器（maint/tools/bump-version.mjs）
 *
 * 背景：版本号散落在 6 个文件的 20 余处锚点（src/core/version.ts 是唯一真源，
 * 其余是必须与之同步的文档锚点）。此前全靠手改，漏一处 → check.ts 报错；
 * 全漏 → 内容变了、版本没变，「升包」比对判定「已是最新」，装不上去。
 *
 * 用法：
 *   node maint/tools/bump-version.mjs patch          # 1.6.0 → 1.6.1
 *   node maint/tools/bump-version.mjs minor          # 1.6.0 → 1.7.0
 *   node maint/tools/bump-version.mjs major          # 1.6.0 → 2.0.0
 *   node maint/tools/bump-version.mjs 1.7.2          # 指定版本
 *   选项：
 *     --date 2026-12-03    发布日期（默认今天）
 *     --note "一句话变化"   沿革表首行摘要（默认占位，需人补写）
 *     --apply             真正落盘（默认干跑，只打印将改什么）
 *
 * 只改「当前版本锚点」，不碰历史记录：dev/CHANGELOG.md、maint/DEVLOG.md、
 * VERSION.md 里已有的旧版本行都保持原样。
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');

const args = process.argv.slice(2);
const apply = args.includes('--apply');
const dateArg = valueOf('--date');
const note = valueOf('--note');
const target = args.find((a) => !a.startsWith('-') && a !== dateArg && a !== note) ?? '';

function valueOf(flag) {
  const eq = args.find((a) => a.startsWith(`${flag}=`));
  if (eq) return eq.slice(flag.length + 1);
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : undefined;
}

function die(msg) {
  console.error(`[bump] ${msg}`);
  process.exit(2);
}

/* ── 读当前版本（真源：src/core/version.ts） ── */
const verFile = path.join(ROOT, 'src/core/version.ts');
const verSrc = fs.readFileSync(verFile, 'utf8');
const cur = /export const VERSION = '([\d.]+)'/.exec(verSrc)?.[1];
const oldDate = /export const RELEASE_DATE = '(\d{4}-\d{2}-\d{2})'/.exec(verSrc)?.[1];
if (!cur) die('src/core/version.ts 里找不到 `export const VERSION = \'x.y.z\'`');
if (!target) {
  console.log(`[bump] 当前 v${cur}`);
  console.log('[bump] 用法：bump-version.mjs patch|minor|major|<x.y.z> [--date YYYY-MM-DD] [--note "…"] [--apply]');
  process.exit(0);
}

/* ── 算目标版本 ── */
const [cMaj, cMin, cPat] = cur.split('.').map(Number);
let next;
if (['patch', 'minor', 'major'].includes(target)) {
  next = target === 'patch' ? `${cMaj}.${cMin}.${cPat + 1}` : target === 'minor' ? `${cMaj}.${cMin + 1}.0` : `${cMaj + 1}.0.0`;
} else if (/^\d+\.\d+\.\d+$/.test(target)) {
  next = target;
} else {
  die(`无法识别的目标版本「${target}」：只接受 patch / minor / major / x.y.z`);
}
if (next === cur) die(`目标版本与当前版本相同（v${cur}），没有可迭代的空间`);

const today = (() => {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
})();
const date = dateArg ?? today;
if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) die(`--date 需要 YYYY-MM-DD，收到「${date}」`);

const rowNote = note ?? '（待补：本轮变化摘要——写清「改了什么 + 为什么」，别只写「若干优化」）';

console.log(`[bump] v${cur} → v${next}　发布日期 ${date}　${apply ? '落盘模式' : '干跑（加 --apply 落盘）'}`);
console.log('');

/* ── 逐文件替换 ── */
const edits = []; // { rel, text, count, inserted?: boolean }

/**
 * 沿革表里的历史行——**只增不改**。
 * `| **v1.6.0** | 2026-11-20 | … |` 这种行的版本号是历史事实，
 * 被版本号替换命中就会把 v1.6.0 的条目改写成 v1.7.0（实测踩过：
 * 一条历史被抹掉、表里出现两行同版本）。所以整行跳过。
 */
const HISTORY_ROW = /^\|\s*\*{0,2}[vV]\d+\.\d+\.\d+\*{0,2}\s*\|/;

/** 把文本里所有「当前版本锚点」换成新版本；返回 [新文本, 替换次数] */
function swapAnchors(text) {
  let n = 0;
  const esc = cur.replace(/\./g, '\\.');
  const out = text
    .split('\n')
    .map((line) => {
      if (HISTORY_ROW.test(line)) return line; // 沿革表历史行：原样保留
      let l = line;

      // frontmatter / CARD 注册块：version: 1.6.0（可能带引号）
      // 用字符串拼接构造正则，避开模板字符串里 \s 退化成字面 s 的陷阱
      if (new RegExp('^version:\\s*"?' + esc + '"?\\r?$').test(l)) {
        n++;
        return `version: ${next}`;
      }
      // package.json
      l = l.replace(/"version":\s*"[^"]+"/, (m) => {
        n++;
        return `"version": "${next}"`;
      });
      // src/core/version.ts 的真源常量
      l = l.replace(/(export const VERSION = )'[^']+'/, (_m, head) => {
        n++;
        return `${head}'${next}'`;
      });
      // v1.6.0 / V1.6.0；前后只看数字与点，不用 \b——包名里是 `_v1.6.0_`，
      // 下划线属 word char，\b 会判定为「词内」而整片漏掉。
      l = l.replace(new RegExp(`(?<![\\d.])[vV]${esc}(?!\\d)`, 'g'), (m) => {
        n++;
        return `${m[0]}${next}`;
      });
      return l;
    })
    .join('\n');
  return [out, n];
}

/**
 * 日期锚点：只改「当前版本语境」的日期。
 * 判据＝该行已含新版本号（说明是当前版本陈述）或含「发布日期」字样。
 * 不按日期串盲目替换——旧发布日期与沿革表里上一条的日期往往相同，
 * 盲替换会把历史行一起改掉。
 */
function swapDates(text, oldDate) {
  if (!oldDate || oldDate === date) return [text, 0];
  /* 两种写法都要换：`2026-11-20`（正文）与 `20261120`（包名里的紧凑日期） */
  const oldCompact = oldDate.replace(/-/g, '');
  const newCompact = date.replace(/-/g, '');
  let n = 0;
  const out = text
    .split('\n')
    .map((line) => {
      if (HISTORY_ROW.test(line)) return line;
      const hasDate = line.includes(oldDate) || line.includes(oldCompact);
      if (!hasDate) return line;
      if (!line.includes(`v${next}`) && !/发布日期/.test(line)) return line;
      n++;
      return line.split(oldDate).join(date).split(oldCompact).join(newCompact);
    })
    .join('\n');
  return [out, n];
}

/** 在「表头 + 分隔行」后插入一行；找不到表头返回 null */
function insertAfterHeader(text, headerRe, row) {
  const lines = text.split('\n');
  const i = lines.findIndex((l) => headerRe.test(l));
  if (i < 0 || i + 1 >= lines.length) return null;
  if (!/^\|[\s:-]+\|/.test(lines[i + 1])) return null;
  lines.splice(i + 2, 0, row);
  return lines.join('\n');
}

function step(rel, transform) {
  const p = path.join(ROOT, rel);
  if (!fs.existsSync(p)) {
    console.log(`[bump]   ${rel.padEnd(24)} 跳过（文件不存在）`);
    return;
  }
  const before = fs.readFileSync(p, 'utf8');
  const { text, count, inserted } = transform(before);
  edits.push({ rel, p, text, count });
  const bits = [];
  if (count) bits.push(`${count} 处锚点`);
  if (inserted) bits.push('沿革表 +1 行');
  console.log(`[bump]   ${rel.padEnd(24)} ${bits.length ? bits.join('，') : '无变化'}`);
}

/* 1. 真源：版本常量 + 发布日期 */
step('src/core/version.ts', (t) => {
  let [text, count] = swapAnchors(t);
  const before = count;
  text = text.replace(/(export const RELEASE_DATE = )'\d{4}-\d{2}-\d{2}'/, (_m, head) => `${head}'${date}'`);
  if (text !== t) count = before + 1;
  return { text, count };
});

/* 2. SKILL.md：锚点 + 沿革表首行 + updated 字段 */
step('skill/SKILL.md', (t) => {
  let [text, count] = swapAnchors(t);
  const [d1, dc1] = swapDates(text, oldDate);
  text = d1;
  count += dc1;
  text = text.replace(/^updated:\s*\d{4}-\d{2}-\d{2}\r?$/m, () => {
    count++;
    return `updated: ${date}`;
  });
  const withRow = insertAfterHeader(text, /^\|\s*版本\s*\|\s*时间\s*\|\s*关键变化\s*\|/, `| **v${next}** | ${date} | ${rowNote} |`);
  return { text: withRow ?? text, count, inserted: Boolean(withRow) };
});

/* 3. CARD.md */
step('skill/CARD.md', (t) => {
  let [text, count] = swapAnchors(t);
  const [d1, dc1] = swapDates(text, oldDate);
  text = d1;
  count += dc1;
  return { text, count };
});

/* 4. VERSION.md：顶部「当前」+ 沿革表首行 */
step('skill/VERSION.md', (t) => {
  let [text, count] = swapAnchors(t);
  const [d1, dc1] = swapDates(text, oldDate);
  text = d1;
  count += dc1;
  const withRow = insertAfterHeader(text, /^\|\s*版本\s*\|\s*时间\s*\|\s*关键变化\s*\|/, `| **v${next}** | ${date} | ${rowNote} |`);
  return { text: withRow ?? text, count, inserted: Boolean(withRow) };
});

/* 5. LICENSE.md 头部版本行 */
step('skill/LICENSE.md', (t) => {
  let [text, count] = swapAnchors(t);
  const [d1, dc1] = swapDates(text, oldDate);
  text = d1;
  count += dc1;
  return { text, count };
});

/* 6. README.md：锚点含 4 处包文件名 + 沿革表（4 列，带状态） */
step('README.md', (t) => {
  let [text, count] = swapAnchors(t);
  const [d1, dc1] = swapDates(text, oldDate);
  text = d1;
  count += dc1;
  const withRow = insertAfterHeader(
    text,
    /^\|\s*版本\s*\|\s*日期\s*\|\s*状态\s*\|\s*主要变更\s*\|/,
    `| **v${next}** | ${date} | Stable | ${rowNote} |`,
  );
  return { text: withRow ?? text, count, inserted: Boolean(withRow) };
});

/* 7. package.json */
step('package.json', (t) => {
  const before = t;
  const text = t.replace(/"version":\s*"[^"]+"/, `"version": "${next}"`);
  return { text, count: text === before ? 0 : 1 };
});

const total = edits.reduce((n, e) => n + e.count, 0);
console.log('');
console.log(`[bump] 合计 ${total} 处锚点替换${edits.some((e) => e.inserted) ? ' + 沿革表插行' : ''}`);

if (!apply) {
  console.log('[bump] 干跑结束，未写入任何文件。确认无误后加 --apply。');
  process.exit(0);
}

for (const e of edits) fs.writeFileSync(e.p, e.text, 'utf8');
console.log('[bump] 已落盘。');
console.log('');
console.log('[bump] 接下来必须做的三件事：');
console.log(`  1. 补写沿革表摘要：把「${rowNote.slice(0, 12)}…」换成真实变化（SKILL.md、VERSION.md、README.md 三处）`);
console.log('  2. 在 dev/CHANGELOG.md 顶部加本轮条目（保留历史，不改旧行）');
console.log('  3. cd skill && npx tsx scripts/check.ts        # 锚点不一致会当场报错');
console.log('     然后 npm run build:release                  # 包名里的版本号随真源走');
