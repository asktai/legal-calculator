#!/usr/bin/env node
/**
 * 验证档位建议器（maint/tools/suggest-verify.mjs）
 * ========================================================
 * 解决什么：开发者改了代码，AI 该跑哪一档验证？
 *
 * 原来的做法是每次都凭感觉挑，要么图省事只跑冒烟（漏了口径回归），
 * 要么图稳妥一律全量（几十秒，还常常白跑）。这个脚本把选择变成**可实算的**：
 * 读 git 改动范围 → 命中哪一类改动 → 该跑哪一档 → 打印命令与实测耗时。
 *
 * 它只给建议，不代替开发者决定。真正的执行由人点头后另跑。
 *
 * 用法：
 *   node maint/tools/suggest-verify.mjs                 # 对比最近一个 tag
 *   node maint/tools/suggest-verify.mjs --base main     # 对比指定基线
 *   node maint/tools/suggest-verify.mjs --json          # 机器可读输出
 *
 * 退出码：0 = 成功（无论是否需要验证）；1 = 参数错误。
 */
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');

/* ── 档位定义：命令与耗时都是实测值（2026-12-04 于本机实测，见 DEV_CARD） ──
   耗时写在这里而不是文档里，是因为它会变——机器换了、依赖装了，数字就不同。
   文档写「~6 秒」是承诺，写在这里是事实。 */
const TIERS = [
  {
    id: 'L1',
    name: '轻量',
    cost: '约 1 秒',
    commands: [
      'node skill/scripts/smoke.mjs      # 45 个计算器能算',
      'node skill/scripts/audit.mjs      # 70 条法定口径用例',
      'node skill/scripts/check.mjs      # 包内一致性守卫',
    ],
    covers: '计算口径、注册表、文档改动',
  },
  {
    id: 'L2',
    name: '全量',
    cost: '约 4 秒',
    commands: [
      'npx tsc --noEmit                 # 类型检查',
      'npx tsx skill/scripts/check.ts   # 开发侧全部守卫',
    ],
    covers: '类型、跨文件同步、守卫与文档一致性',
  },
  {
    id: 'L3',
    name: '端到端',
    cost: '约 60 秒',
    commands: ['node maint/tools/e2e-web.mjs   # 真浏览器走完整用户路径，含真实下载'],
    covers: '网页界面、导出格式、入口行为',
  },
];

/** 改动路径 → 命中哪一档。规则按「改了什么会坏什么」定，不按目录大小定。 */
function classify(files) {
  const tiers = new Set();
  const reasons = [];
  const hit = (t, r) => {
    tiers.add(t);
    reasons.push(r);
  };

  for (const f of files) {
    if (/^src\/core\/calculators\//.test(f) || /^src\/core\/(lawyerFee|progressive)\.ts$/.test(f)) {
      hit('L1', `计算口径（${f}）`);
    } else if (/^src\/core\/(costSheet|report|reportImage|xlsxLite)\.ts$/.test(f)) {
      hit('L1', `测算单与导出（${f}）`);
      hit('L2', `导出逻辑（${f}）`);
      hit('L3', `导出格式（${f}）`);
    } else if (/^src\/(components|App)/.test(f)) {
      hit('L2', '界面代码');
      hit('L3', '界面改动须真浏览器验证');
    } else if (/^skill\/scripts\/(cli|menu)\.ts$/.test(f)) {
      hit('L1', '入口行为');
      hit('L3', '入口行为须走行为契约');
    } else if (/^skill\/(lib|scripts)\//.test(f)) {
      hit('L1', '技能包脚本与派生产物');
    } else if (/\.md$/.test(f)) {
      hit('L1', '文档');
    } else if (/^src\//.test(f)) {
      hit('L1', '核心代码');
      hit('L2', '核心代码须类型检查');
    } else if (/^maint\/tools\//.test(f) || /^maint\/action-policy\.json$/.test(f)) {
      /* 开发侧工具：改的是「发布链」本身，跑计算器冒烟验不到它。
         这里能验的是它自己声明的行为（如 build-release 默认干跑），
         由 behavior.test.mjs 的契约覆盖，故归 L2（须过守卫）。 */
      hit('L2', `开发侧工具（${f}）`);
    } else if (/^maint\//.test(f) || /^dev\//.test(f)) {
      hit('L1', '开发侧文档');
    }
  }
  return { tiers, reasons };
}

function git(...args) {
  try {
    /* 注意：**不要 trim()**。`git status --porcelain` 的行首两格是状态位
       （如 " M"、"??"），trim 掉行首空格会让路径从第 4 位而不是第 3 位切起，
       结果每个路径都少一个字符（"maint/x" 变成 "aint/x"）。
       只去掉末尾换行。 */
    return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
      .replace(/\n+$/, '');
  } catch {
    return '';
  }
}

const args = process.argv.slice(2);
const asJson = args.includes('--json');
const baseIdx = args.findIndex((a) => a === '--base');
const base = baseIdx >= 0 ? args[baseIdx + 1] : '';

/* 基线：优先用指定值，其次最近一个 tag，都没有就用工作区与 HEAD 的差异 */
let baseRef = base;
if (!baseRef) {
  const tag = git('describe', '--tags', '--abbrev=0');
  baseRef = tag || 'HEAD';
}
/* 改动范围 = 基线→HEAD 的已提交差异 ＋ 工作区（已暂存与未暂存）的未提交差异。
   只看其中一段会漏：刚改完还没提交时，tag→HEAD 是空的，
   而「改了什么」恰恰全在工作区里——那正是最需要建议的时机。 */
const files = new Set();
if (baseRef !== 'HEAD') {
  for (const f of git('diff', '--name-only', `${baseRef}...HEAD`).split('\n')) if (f) files.add(f);
}
for (const f of git('diff', '--name-only', 'HEAD').split('\n')) if (f) files.add(f);
for (const f of git('diff', '--name-only', '--cached').split('\n')) if (f) files.add(f);
/* 未跟踪文件（新建的源文件、脚本）也要算进改动范围：
   `git diff` 只看已跟踪文件，新建的文件在它眼里等于不存在——
   而「刚写了一个新脚本」恰恰是最需要验证的改动。
   `git status --porcelain` 的格式是「XY 路径」，路径从第 4 个字符起（索引 3）。
   注意 v1 的 untracked 行是「?? 路径」，切片要按第 3 个字符算，别按 4。 */
for (const line of git('status', '--porcelain', '--untracked-files=all').split('\n')) {
  if (!line) continue;
  const p = line.slice(3).trim();
  if (p && !p.includes(' -> ')) files.add(p);
}
const changed = [...files].sort();

const { tiers, reasons } = classify(changed);
const order = ['L1', 'L2', 'L3'];
const need = order.filter((t) => tiers.has(t));

if (asJson) {
  console.log(JSON.stringify({ base: baseRef, files: changed, need, reasons: [...new Set(reasons)] }, null, 2));
  process.exit(0);
}

console.log(`改动基线：${baseRef}`);
console.log(`改动文件：${changed.length ? changed.join('、') : '（无）'}`);
if (!need.length) {
  console.log('\n建议档位：不需要跑验证（本次改动未触及代码）。');
  process.exit(0);
}

console.log(`\n命中档位：${need.join(' → ')}`);
console.log(`原因：${[...new Set(reasons)].join('；')}`);
console.log('\n各档命令与实测耗时：');
for (const t of TIERS) {
  const mark = need.includes(t.id) ? '✔' : ' ';
  console.log(`  ${mark} ${t.id} ${t.name}（${t.cost}）— ${t.covers}`);
  for (const c of t.commands) console.log(`      ${c}`);
}
console.log('\n这是建议，不是执行结果。要跑哪一档由开发者定。');
