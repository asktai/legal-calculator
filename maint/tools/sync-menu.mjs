/**
 * 把菜单表注入 SKILL.md 的占位块（maint/tools/sync-menu.mjs）
 * ========================================================
 * 为什么要机器注入：菜单里是 45 个计算器的编号、名称、id、用途。
 * 手抄进 SKILL.md，迟早会和 `src/core/calculators` 注册表对不上——
 * 新增一个计算器忘了加菜单、改了一个名字忘了同步、删了一个忘了删行。
 * 这类漂移不报错，只是**菜单里少了一项 / 多了项**，使用者按菜单选却选不到，
 * 或者选了却被告知「未找到计算器」。
 *
 * 做法：菜单从注册表现取（skill/scripts/menu.ts 的 buildMenuMarkdown），
 * 写进 SKILL.md 的 `<!-- MENU:BEGIN -->` … `<!-- MENU:END -->` 之间。
 * check.ts 会重新生成一遍并与文件内容比对，对不上即 FAIL——
 * 跟横幅图的元数据守卫是同一个思路：**位图/文档里的文字 grep 不出来，
 * 只能靠机器比对**。
 *
 * 用法：
 *   node maint/tools/sync-menu.mjs          写入并打印统计
 *   node maint/tools/sync-menu.mjs --check  只校验不改写（供 CI / check.ts 复用）
 */
import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';

const HERE = import.meta.dirname;
const ROOT = path.resolve(HERE, '..', '..');
const SKILL_MD = path.join(ROOT, 'skill', 'SKILL.md');
const BEGIN = '<!-- MENU:BEGIN -->';
const END = '<!-- MENU:END -->';

/** 从注册表生成菜单 Markdown（走 tsx 跑 menu.ts 的导出，避免两处逻辑各写一遍） */
function generate() {
  // 跨平台：Windows 下 spawnSync('npx') 找不到无扩展名的 npx，改 node 直调 tsx cli.mjs
  const tsxCli = path.join(ROOT, 'node_modules', 'tsx', 'dist', 'cli.mjs');
  const cmd = fs.existsSync(tsxCli) ? 'node' : 'npx';
  const args = fs.existsSync(tsxCli)
    ? [tsxCli, path.join(ROOT, 'skill', 'scripts', 'menu.ts'), '--md']
    : ['tsx', path.join(ROOT, 'skill', 'scripts', 'menu.ts'), '--md'];
  const r = spawnSync(cmd, args, {
    cwd: ROOT,
    encoding: 'utf8',
  });
  if (r.status !== 0 || !r.stdout) {
    console.error('生成菜单失败：', r.stderr || r.stdout || '（无输出）');
    process.exit(1);
  }
  return r.stdout.trim();
}

const checkOnly = process.argv.includes('--check');
const generated = generate();

const src = fs.readFileSync(SKILL_MD, 'utf-8');
const b = src.indexOf(BEGIN);
const e = src.indexOf(END);
if (b === -1 || e === -1 || e < b) {
  console.error(`SKILL.md 缺少菜单占位块（须同时含 ${BEGIN} 与 ${END}）`);
  process.exit(1);
}

const head = src.slice(0, b + BEGIN.length);
const tail = src.slice(e);
const next = `${head}\n${generated}\n${tail}`;

if (checkOnly) {
  if (next !== src) {
    console.error('SKILL.md 的菜单块与注册表不一致——请跑：node maint/tools/sync-menu.mjs');
    process.exit(1);
  }
  console.log('SKILL.md 菜单块与注册表一致。');
  process.exit(0);
}

fs.writeFileSync(SKILL_MD, next);
const rows = (generated.match(/^\| /gm) ?? []).length;
console.log(`已写入 SKILL.md 菜单块：${rows} 行表格（含 7 行分类表头）。`);
