/**
 * 入口行为契约测试（scripts/behavior.test.mjs）
 * ========================================================
 * 为什么要有这个文件：`check.ts` 里曾有一批守卫是**锁文档原话**的——
 * 「SKILL.md 里必须出现『识别不了就出菜单』这几个字」。
 * 锁原话的后果是：文档改一次措辞，守卫就误报；为了过守卫，
 * 开发者只能把文档越写越长、越写越像法律条文。入口文档因此变成负担。
 *
 * 这份测试把守卫从「文档里有没有这句话」改成「**实际跑一遍，看行为对不对**」：
 *   · 无参数        → 必须出菜单，且不得反问
 *   · 纯空白        → 出菜单
 *   · 裸问号 ? / ？ → 出菜单（不是帮助）
 *   · 菜单词四个    → 出菜单
 *   · 乱码          → 出菜单，且不得追问
 *   · 帮助词        → 出帮助（不是菜单）
 *   · 升包          → 走升级动作（不是帮助、不是菜单）
 *   · 未知 id       → 报错但仍给出菜单（让人能继续挑）
 *
 * 用法：node scripts/behavior.test.mjs
 * 退出码 0 = 全部通过；非 0 = 有行为偏离。
 *
 * 实现要点：直接 spawn 真实入口进程（cli.mjs / cli.ts），
 * 而不是 import 内部函数——因为**使用者面对的就是进程的真实输出**，
 * 测函数测不到「提示语绕了一圈」这类问题。
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { spawnSync } from 'node:child_process';

const HERE = import.meta.dirname;
const SKILL = path.resolve(HERE, '..');

/** 优先用零依赖的 .mjs 入口；没有就退回 tsx（开发侧未出包时） */
function entry() {
  const mjs = path.join(HERE, 'cli.mjs');
  if (fs.existsSync(mjs)) return { cmd: process.execPath, args: [mjs] };
  return { cmd: 'npx', args: ['tsx', path.join(HERE, 'cli.ts')] };
}

let pass = 0;
let fail = 0;
const failures = [];

function ok(name, cond, detail = '') {
  if (cond) {
    pass++;
    console.log(`  ✓ ${name}${detail ? '  ' + detail : ''}`);
  } else {
    fail++;
    failures.push(name);
    console.log(`  ✗ ${name}  ${detail}`);
  }
}

/** 跑一次 CLI，返回 { out, code } */
function run(...args) {
  const e = entry();
  const r = spawnSync(e.cmd, [...e.args, ...args], {
    cwd: SKILL,
    encoding: 'utf-8',
    timeout: 120000,
    env: { ...process.env, LC_TEST: '1' },
  });
  return { out: (r.stdout || '') + (r.stderr || ''), code: r.status ?? -1 };
}

/** 菜单的特征：出现分类标题行（如「【1 诉讼费用】」）与计算器 id */
function looksLikeMenu(out) {
  return /【\d+\s/.test(out) && /civil-fee/.test(out);
}
/** 不得出现的措辞：把球踢回给使用者的反问 */
const BAD_PROMPTS = [/你想计算什么/, /请问您想/, /需要我帮您/, /您想计算/, /请告诉我/];

console.log('【入口行为契约】\n');

/* 1. 无参数 → 菜单 */
{
  const { out } = run();
  ok('无参数 → 出菜单', looksLikeMenu(out));
  ok('无参数 → 不反问', !BAD_PROMPTS.some((r) => r.test(out)),
    BAD_PROMPTS.filter((r) => r.test(out)).map((r) => r.source).join(' '));
}

/* 2. 纯空白（空格 / 制表 / 全角空格）→ 菜单 */
{
  for (const ws of ['   ', '\t\t', '　　']) {
    const { out, code } = run(ws);
    ok(`纯空白 ${JSON.stringify(ws)} → 出菜单`, looksLikeMenu(out));
    ok(`纯空白 ${JSON.stringify(ws)} → 正常路径（退出码 0）`, code === 0, `code=${code}`);
  }
}

/* 3. 裸问号 → 菜单（不是帮助） */
{
  /* 「不是帮助」的判据：帮助走的是 printHelp()，那份输出里有「快速帮助」标题
     与参数表；菜单正文里虽然也会提到 --help=full（那是「再往下挖」的一段），
     但不会打印帮助正文。所以判据用「快速帮助」标题，不判 --help 字样。

     注意：裸问号与「未知 id」都会出菜单，光看输出分不出走的哪条分支。
     所以这里额外用「退出码」区分——裸问号是**正常路径**（退出码 0），
     未知 id 是**错误路径**（退出码非 0）。
     否则「把裸问号分支删掉、让它掉进未知 id 兜底」这种改动就测不出来。 */
  for (const q of ['?', '？', ' ? ']) {
    const { out, code } = run(q);
    ok(`裸问号 ${JSON.stringify(q)} → 出菜单`, looksLikeMenu(out));
    ok(`裸问号 ${JSON.stringify(q)} → 不是帮助`, !/快速帮助/.test(out));
    ok(`裸问号 ${JSON.stringify(q)} → 正常路径（退出码 0，非错误兜底）`, code === 0, `code=${code}`);
  }
}

/* 4. 菜单触发词 → 菜单 */
{
  for (const w of ['菜单', 'menu', '交互', 'interaction', 'MENU', ' Menu ']) {
    const { out, code } = run(w);
    ok(`菜单词 ${JSON.stringify(w)} → 出菜单`, looksLikeMenu(out));
    ok(`菜单词 ${JSON.stringify(w)} → 正常路径（退出码 0）`, code === 0, `code=${code}`);
  }
}

/* 5. 乱码 / 无意义输入 → 菜单，且不追问 */
{
  for (const junk of ['???!!!', 'asdkjhaskdjh', '🎉🎉🎉', '---===', '你好']) {
    const { out, code } = run(junk);
    ok(`乱码 ${JSON.stringify(junk)} → 出菜单`, looksLikeMenu(out));
    ok(`乱码 ${JSON.stringify(junk)} → 不追问`, !BAD_PROMPTS.some((r) => r.test(out)));
    /* 乱码走的是「无法识别 → 出菜单」这条正常路径，不该报「未找到计算器」 */
    ok(`乱码 ${JSON.stringify(junk)} → 不报未知计算器`, !/未找到计算器/.test(out));
    ok(`乱码 ${JSON.stringify(junk)} → 正常路径（退出码 0）`, code === 0, `code=${code}`);
  }
}

/* 6. 帮助词 → 出帮助，不是菜单 */
{
  for (const h of ['帮助', 'help', '说明']) {
    const { out } = run(h);
    ok(`帮助词 ${JSON.stringify(h)} → 出帮助`, /参数|--help|快速帮助/.test(out));
    ok(`帮助词 ${JSON.stringify(h)} → 不是菜单`, !looksLikeMenu(out));
  }
}

/* 7. 升包 → 走升级动作（不是帮助、不是菜单） */
{
  const { out } = run('升包');
  const isUpgrade = /更新源|已是最新|版本|--check|登记/.test(out);
  ok('升包 → 走升级动作', isUpgrade && !looksLikeMenu(out));
  ok('升包 → 不是帮助', !/参数细节|--help=full/.test(out));
}

/* 8. 未知 id → 分两种情形处理
      a) 与真 id 足够接近（像是写错了名字）→ 报错 + 退出码 1 + 菜单
      b) 与任何 id 都不像（就是乱码）→ 只出菜单 + 退出码 0，不说「未找到」
    两种情形的差别是刻意的：a 是「名字错了」，要说清楚；b 是「不是 id」，
    说「未找到计算器『xyz』」反而像在指责用户。 */
{
  /* a) 像 id 但不存在：civil-fee 拼错一位 */
  const { out, code } = run('civil-fee2');
  ok('错拼 id → 非零退出码', code !== 0, `code=${code}`);
  ok('错拼 id → 报未找到', /未找到计算器/.test(out));
  ok('错拼 id → 仍给菜单', looksLikeMenu(out));
}
/* 8b) 与任何 id 都不像的输入 → 只出菜单，不报错 */
{
  const { out, code } = run('no-such-calculator-xyz');
  ok('完全不像 id → 不报未找到', !/未找到计算器/.test(out));
  ok('完全不像 id → 出菜单', looksLikeMenu(out));
  ok('完全不像 id → 退出码 0', code === 0, `code=${code}`);
}

/* 9. 正常计算仍然工作（守卫不能把功能改坏） */
{
  const { out, code } = run('civil-fee', '--amount=1000000');
  ok('正常计算 → 退出码 0', code === 0, `code=${code}`);
  ok('正常计算 → 出受理费', /13,800/.test(out), out.slice(0, 60).replace(/\n/g, ' '));
}

console.log(`\n结果：通过 ${pass}，失败 ${fail}`);
if (fail) {
  console.log(`失败项：${failures.join('、')}`);
  process.exit(1);
}
