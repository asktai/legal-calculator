#!/usr/bin/env node
/**
 * 重动作契约测试（maint/tools/action-policy.test.mjs）
 * ========================================================
 * 为什么要有这个文件：纪律写在文档里，AI 不一定会照做。
 * 唯一能把它变成「事实」的办法，是**真跑一遍看行为对不对**。
 *
 * 这里测三件事，每件都对应一条纪律：
 *   1. 出包默认干跑 —— 不带 --apply 时 release/ 一个字节都不许变；
 *   2. 升版本默认干跑 —— 不带 --apply 时版本号与日期锚点不许变；
 *   3. 建议器能算出档位 —— 给得出建议，才谈得上「给建议」。
 *
 * 测法一律用**真进程 + 真文件比对**，不读源码文本做判断：
 * 源码里写了 `if (!APPLY)` 不等于它真的拦得住——真跑一遍才算数。
 *
 * 用法：node maint/tools/action-policy.test.mjs
 * 退出码：0 = 全部通过；非 0 = 有行为偏离。
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const ROOT = path.resolve(import.meta.dirname, '../..');
const REL = path.join(ROOT, 'release');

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

/** release/ 目录的指纹：文件名 + 大小 + 内容哈希 */
function snapshot(dir) {
  if (!fs.existsSync(dir)) return '';
  const out = [];
  const walk = (d, base) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const p = path.join(d, e.name);
      const rel = base ? `${base}/${e.name}` : e.name;
      if (e.isDirectory()) walk(p, rel);
      else {
        const h = createHash('sha256').update(fs.readFileSync(p)).digest('hex').slice(0, 12);
        out.push(`${rel}:${fs.statSync(p).size}:${h}`);
      }
    }
  };
  walk(dir, '');
  return out.join('\n');
}

console.log('【重动作契约】\n');

/* 1. 出包默认干跑 —— release/ 不许有任何变化 */
{
  const before = snapshot(REL);
  const r = spawnSync(process.execPath, [path.join(ROOT, 'maint/tools/build-release.mjs')], {
    cwd: ROOT,
    encoding: 'utf-8',
    timeout: 120000,
  });
  const after = snapshot(REL);
  ok('出包（无 --apply）→ 退出码 0', r.status === 0, `status=${r.status}`);
  ok('出包（无 --apply）→ release/ 一个字节都没变', before === after);
  ok('出包（无 --apply）→ 打印了干跑计划', /干跑/.test(r.stdout || ''), (r.stdout || '').slice(0, 40).replace(/\n/g, ' '));
  ok('出包（无 --apply）→ 说明了 --apply 怎么用', /--apply/.test(r.stdout || ''));
}

/* 2. 升版本默认干跑 —— 版本号与日期锚点不许变 */
{
  const verFile = path.join(ROOT, 'src/core/version.ts');
  const before = fs.readFileSync(verFile, 'utf-8');
  const r = spawnSync(
    process.execPath,
    [path.join(ROOT, 'maint/tools/bump-version.mjs'), 'patch', '--note', '契约测试，不应落盘'],
    { cwd: ROOT, encoding: 'utf-8', timeout: 60000 },
  );
  const after = fs.readFileSync(verFile, 'utf-8');
  ok('升版本（无 --apply）→ 版本号锚点未变', before === after);
  ok('升版本（无 --apply）→ 退出码 0', r.status === 0, `status=${r.status}`);
  /* 判据：输出里同时出现「当前版本 → 目标版本」与「干跑」两个字。
     不用单一关键词匹配——bump 脚本的措辞会变，
     但「新旧版本号 + 明确说是干跑」这件事不会变。 */
  const out = r.stdout || '';
  const showsOldNew = /v\d+\.\d+\.\d+\s*→\s*v\d+\.\d+\.\d+/.test(out);
  ok('升版本（无 --apply）→ 打印了将改什么', showsOldNew && /干跑/.test(out), out.slice(0, 70).replace(/\n/g, ' '));
}

/* 3. 建议器能算出档位与命令 */
{
  const r = spawnSync(process.execPath, [path.join(ROOT, 'maint/tools/suggest-verify.mjs')], {
    cwd: ROOT,
    encoding: 'utf-8',
    timeout: 60000,
  });
  const out = r.stdout || '';
  ok('建议器 → 退出码 0', r.status === 0, `status=${r.status}`);
  /* 有改动时给档位，无改动时明确说「不需要跑验证」——
     后者同样是正确答案，不能因为没有档位就判失败。
     （工作区干净时契约自己跑在「无改动」状态下，若一刀切要求 L1/L2/L3，
       契约测试就会误报——它自己把工作区提交掉是最常见的触发场景。） */
  const noChange = /改动文件：（无）|不需要跑验证/.test(out);
  if (noChange) {
    console.log('  ⓘ 建议器 → 当前无未提交改动，按「不需要跑验证」判定（同样是正确的回答）');
    ok('建议器 → 无改动时明说不需要跑验证', /不需要跑验证/.test(out));
  } else {
    ok('建议器 → 给出档位（L1/L2/L3 至少列全）', /L1/.test(out) && /L2/.test(out) && /L3/.test(out));
    ok('建议器 → 给出可执行的命令', /node skill\/scripts|tsx skill\/scripts/.test(out));
    ok('建议器 → 明示「这是建议，不是执行结果」', /建议/.test(out) && /不是执行结果|由开发者定/.test(out));
  }
}

/* 4. 真源文件在，且四类重动作都列全 */
{
  const p = path.join(ROOT, 'maint/action-policy.json');
  ok('重动作真源存在', fs.existsSync(p));
  if (fs.existsSync(p)) {
    const j = JSON.parse(fs.readFileSync(p, 'utf-8'));
    const ids = new Set((j.categories ?? []).flatMap((c) => (c.actions ?? []).map((a) => a.id)));
    for (const need of ['release', 'verify', 'upgrade', 'research']) {
      ok(`真源含「${need}」类动作`, ids.has(need));
    }
    /* 每一类都要有「怎么问」的说明——没有建议的询问等于没问 */
    const heavy = (j.categories ?? []).find((c) => c.id === 'heavy');
    const noSuggestion = (heavy?.actions ?? []).filter((a) => !a.suggestion).map((a) => a.id);
    ok('每一类重动作都带「怎么给建议」', noSuggestion.length === 0, noSuggestion.join('、'));
    /* 绝不擅自做里要有「自动发布」与「自动检索」——
       这两条是用户明确点名的：未获指令不发布、不联网检索。 */
    const never = (j.categories ?? []).find((c) => c.id === 'never');
    const neverIds = new Set((never?.actions ?? []).map((a) => a.id));
    ok('绝不擅自做含「自动发布」', neverIds.has('auto-publish'));
    ok('绝不擅自做含「自动检索」', neverIds.has('auto-research'));
  }
}

/* 5. 推 GitHub 默认干跑 —— 远程与本地都不得有任何变化
   出包闸门挡住的是「顺手出包」，推送/建 Release 是另一条独立路径，
   它自己会联网推送、自己会建 Release，同样撤不回来。 */
{
  const before = snapshot(REL);
  /* 远程 HEAD：推送前的 refs/heads/main。干跑后必须一模一样。
     注意：沙箱到 GitHub 的连接不稳，ls-remote 可能取不到内容。
     「取不到」不等于「变了」——两种情况必须分开判，
     否则网络抖一下就误报成闸门失效。 */
  const readRemote = () => {
    const r = spawnSync('git', ['ls-remote', 'origin', 'refs/heads/main'], {
      cwd: ROOT,
      encoding: 'utf-8',
      timeout: 60000,
    });
    return { out: (r.stdout || '').trim(), failed: r.status !== 0 };
  };
  const remoteBefore = readRemote();

  const r = spawnSync('bash', [path.join(ROOT, 'maint/tools/publish-gh.sh')], {
    cwd: ROOT,
    encoding: 'utf-8',
    timeout: 120000,
    env: { ...process.env, IDE_EDITOR_SERVER_GITHUB_CLIENT_ID: '' },
  });
  const out = r.stdout || '';
  const remoteAfter = readRemote();

  ok('推 GitHub（无 --apply）→ 退出码 0', r.status === 0, `status=${r.status}`);
  ok('推 GitHub（无 --apply）→ 打印了干跑计划', /干跑/.test(out), out.slice(0, 40).replace(/\n/g, ' '));
  ok('推 GitHub（无 --apply）→ 说明了 --apply 怎么用', /--apply/.test(out));
  ok('推 GitHub（无 --apply）→ release/ 一个字节都没变', before === snapshot(REL));
  /* 远程比对：取得到就比前后是否一致；取不到就跳过这一条（网络问题，不是闸门问题）。 */
  if (remoteBefore.failed || remoteAfter.failed || !remoteBefore.out || !remoteAfter.out) {
    console.log('  ⓘ 推 GitHub（无 --apply）→ 远程比对跳过（沙箱到 GitHub 连接不稳，非闸门问题）');
  } else {
    ok('推 GitHub（无 --apply）→ 远程 main 未变', remoteBefore.out === remoteAfter.out);
  }
  /* 干跑不该把用户拖进设备码流程——那要现场输一次码。
     没给 client id 时若它仍去取 token，必定为非 0 退出。 */
  ok('推 GitHub（无 --apply）→ 不触发设备码流程（无凭据也能干跑）', r.status === 0);
}

console.log(`\n结果：通过 ${pass}，失败 ${fail}`);
if (fail) {
  console.log(`失败项：${failures.join('、')}`);
  process.exit(1);
}
