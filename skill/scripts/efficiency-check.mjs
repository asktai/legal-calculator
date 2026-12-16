#!/usr/bin/env node
/**
 * 技能高效不臃肿检测（DEV-RULES 第 14.6 条）
 * ============================================================
 * 检测四项：A token 占用 / B 包体积 / C 重复冗余 / D 运行效率。
 *
 * 性质：**软提示，不阻断**——超阈值只打印告警，退出码恒为 0。
 * 这是预防性检测（当前无超标项），由开发者看报告自行判断，不替他拿主意。
 *
 * 阈值来源：2026-12-10 本机实测基线 ×1.5（宽松起步，实测后再收紧），
 * 均写在本文件常量里、注明出处；**规范正文不写死秒数/KB**（12.5.5）。
 *
 * 用法：node skill/scripts/efficiency-check.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

/* 阈值：2026-12-10 本机实测值 ×1.5，取整数 */
const LIMITS = {
  skillLines: 630,      // SKILL.md 现 419 行
  refLines: 1160,       // references 现合计 772 行
  bytes: {
    skill: 998130,      // 665420 × 1.5
    zip: 995307,        // 663538 × 1.5
    html: 470324,       // 313549 × 1.5
    srcZip: 4998920,    // 3332613 × 1.5
  },
  loadMs: 50,           // 模块加载现 8ms
  calcMs: 200,          // 45 计算器全算现 44ms
};

const warns = [];
const report = [];
const warn = (msg) => { warns.push(msg); console.log('  ⚠ ' + msg); };
const line = (label, val, limit, unit = '') => {
  const over = val > limit;
  console.log(`  ${over ? '⚠' : '✓'} ${label}: ${val}${unit} / 阈值 ${limit}${unit}`);
  if (over) warn(`${label} 超阈值：${val}${unit} > ${limit}${unit}`);
  return val;
};

/* ── A. token 占用 ── */
console.log('\n[A] token 占用（行数越少越省上下文）');
const countLines = (p) => fs.readFileSync(p, 'utf8').split(/\r?\n/).length;
line('SKILL.md 行数', countLines(path.join(ROOT, 'skill/SKILL.md')), LIMITS.skillLines);
const refDir = path.join(ROOT, 'skill/references');
const refFiles = fs.existsSync(refDir)
  ? fs.readdirSync(refDir).filter((f) => f.endsWith('.md')) : [];
const refTotal = refFiles.reduce((n, f) => n + countLines(path.join(refDir, f)), 0);
line('references 合计行数', refTotal, LIMITS.refLines);
report.push(`A token: SKILL.md ${countLines(path.join(ROOT, 'skill/SKILL.md'))} 行, references ${refTotal} 行`);

/* ── B. 包体积 ── */
console.log('\n[B] 包体积（四件套）');
const relDir = path.join(ROOT, 'release');
const relFiles = fs.existsSync(relDir) ? fs.readdirSync(relDir) : [];
const latest = (re, exclude) => relFiles.filter((f) => re.test(f) && (!exclude || !exclude.test(f)))
  .map((f) => ({ f, m: fs.statSync(path.join(relDir, f)).mtimeMs }))
  .sort((a, b) => b.m - a.m)[0]?.f;
const pairs = [
  ['.skill', /\.skill$/, null, LIMITS.bytes.skill],
  // 通用 zip 须排除 -src.zip，否则 .zip$ 会把源码包也算进去
  ['.zip（通用）', /\.zip$/, /-src\.zip$/, LIMITS.bytes.zip],
  ['.html', /\.html$/, null, LIMITS.bytes.html],
  ['-src.zip', /-src\.zip$/, null, LIMITS.bytes.srcZip],
];
for (const [label, re, exclude, lim] of pairs) {
  const f = latest(re, exclude);
  if (!f) { console.log(`  · ${label}: 未找到包，跳过`); continue; }
  const size = fs.statSync(path.join(relDir, f)).size;
  line(label + ' 大小', size, lim, ' B');
  report.push(`${label}: ${size} B`);
}

/* ── C. 重复冗余 ── */
console.log('\n[C] 重复冗余（完全重复文件 + 孤儿文档）');
const hashes = new Map();
let dup = 0;
const walk = (dir) => {
  if (!fs.existsSync(dir)) return;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { walk(p); continue; }
    if (!/\.(md|mjs|ts|json)$/.test(e.name)) continue;
    const h = crypto.createHash('md5').update(fs.readFileSync(p)).digest('hex');
    if (hashes.has(h)) { dup++; console.log(`  ⚠ 重复: ${p} 与 ${hashes.get(h)}`); }
    else hashes.set(h, p);
  }
};
walk(path.join(ROOT, 'skill'));
line('完全重复文件数', dup, 0, ' 个');
report.push(`C 重复文件: ${dup}`);

/* ── D. 运行效率 ── */
console.log('\n[D] 运行效率（模块加载 + 全量计算）');
const t0 = performance.now();
const mod = await import(pathToFileURL(path.join(ROOT, 'skill/lib/calculators.mjs')).href);
const t1 = performance.now();
let n = 0;
for (const c of mod.ALL_CALCULATORS) { c.calc(mod.defaultValues(c)); n++; }
const t2 = performance.now();
line('模块加载', +(t1 - t0).toFixed(0), LIMITS.loadMs, 'ms');
line(`${n} 计算器全算`, +(t2 - t1).toFixed(0), LIMITS.calcMs, 'ms');
report.push(`D 运行: 加载 ${(t1 - t0).toFixed(0)}ms, 全算 ${(t2 - t1).toFixed(0)}ms`);

/* ── 结论 ── */
console.log('\n' + '='.repeat(56));
if (warns.length) {
  console.log(`结论：${warns.length} 项超阈值（软提示，不阻断）`);
  for (const w of warns) console.log('  - ' + w);
} else {
  console.log('结论：四项均在宽松基线内，未发现臃肿迹象。');
}
console.log('摘要：' + report.join(' | '));
process.exit(0); // 软提示：恒 0
