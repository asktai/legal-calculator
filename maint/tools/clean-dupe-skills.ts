#!/usr/bin/env node
/**
 * 清理同名技能（maint/tools/clean-dupe-skills.ts）
 * ================================================
 * 为什么需要：平台返回 `17416: ready skill "X" cannot be overwritten by legacy latest`，
 * 意味着技能库里已有同名技能、zip 上传不许覆盖。于是「升级」只剩两条路：
 * 先删旧的再传新的，或者永远换新名字（会堆一堆记录）。
 *
 * 本脚本负责前一条路里"删旧的"：把 `~/.codebuddy/skills/` 下**同名**的多份副本，
 * 只留一份，其余移到归档目录（不是删除，可回滚）。
 *
 * 留谁：优先留与开发侧 `skill/` **逐字节一致**的那份（说明是最新的真源）；
 *       都不一致时留 mtime 最新的。理由：同名副本通常是历次导入的残留，
 *       真源一致的那份才是当前版本。
 *
 * 用法：
 *   npx tsx maint/tools/clean-dupe-skills.ts           # 干跑，只列计划
 *   npx tsx maint/tools/clean-dupe-skills.ts --apply   # 真移
 *   npx tsx maint/tools/clean-dupe-skills.ts --apply --dir /path/to/skills
 *
 * 归档位置：`<skills 的同级>/skills-archive-YYYYMMDD/`，不在 skills/ 内，
 * 不会被当成技能加载。随时 `mv` 回去即可回滚。
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const argv = process.argv.slice(2);
const APPLY = argv.includes('--apply');
const dirArg = argv.indexOf('--dir');
const HOME = process.env.HOME ?? '/root';
const SKILLS = dirArg >= 0 ? path.resolve(argv[dirArg + 1]) : path.join(HOME, '.codebuddy/skills');
const REPO_SKILL = path.resolve(import.meta.dirname, '../../skill');
const STAMP = new Date().toISOString().slice(0, 10).replace(/-/g, '');
const ARCHIVE = path.join(path.dirname(SKILLS), `skills-archive-${STAMP}`);

const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const readName = (f) => {
  const m = fs.readFileSync(f, 'utf8').match(/^name:\s*(.+)$/m);
  return m ? m[1].trim().replace(/^["']|["']$/g, '') : null;
};

if (!fs.existsSync(SKILLS)) {
  console.error(`找不到技能目录：${SKILLS}`);
  process.exit(1);
}

/* 真源 SKILL.md 的哈希：用来判断"哪份是最新的" */
const sourceHash = fs.existsSync(path.join(REPO_SKILL, 'SKILL.md'))
  ? sha(path.join(REPO_SKILL, 'SKILL.md'))
  : null;

/* 扫描一级子目录（平台可能用 UUID 作目录名，所以只认 SKILL.md，不认目录名） */
const groups = new Map();
for (const entry of fs.readdirSync(SKILLS, { withFileTypes: true })) {
  if (!entry.isDirectory()) continue;
  const md = path.join(SKILLS, entry.name, 'SKILL.md');
  if (!fs.existsSync(md)) continue;
  const name = readName(md);
  if (!name) continue;
  if (!groups.has(name)) groups.set(name, []);
  groups.get(name).push({
    dir: entry.name,
    md,
    mtime: fs.statSync(md).mtimeMs,
    isSource: sourceHash !== null && sha(md) === sourceHash,
  });
}

const dupes = [...groups.entries()].filter(([, list]) => list.length > 1);
console.log(`技能目录：${SKILLS}`);
console.log(`共 ${groups.size} 个技能名，其中 ${dupes.length} 个存在同名副本。\n`);
if (dupes.length === 0) {
  console.log('没有需要清理的同名技能。');
  process.exit(0);
}

const plan = [];
for (const [name, list] of dupes) {
  list.sort((a, b) => (b.isSource ? 1 : 0) - (a.isSource ? 1 : 0) || b.mtime - a.mtime);
  const [keep, ...rest] = list;
  plan.push({ name, keep, rest });
  console.log(`「${name}」共 ${list.length} 份`);
  console.log(`  保留  ${keep.dir}${keep.isSource ? '  （与 skill/ 一致）' : '  （mtime 最新）'}`);
  for (const r of rest) console.log(`  移出  ${r.dir}`);
  console.log('');
}

if (!APPLY) {
  const n = plan.reduce((s, p) => s + p.rest.length, 0);
  console.log(`干跑结束：将移出 ${n} 份到 ${ARCHIVE}`);
  console.log('确认无误后加 --apply 执行。');
  process.exit(0);
}

fs.mkdirSync(ARCHIVE, { recursive: true });
let moved = 0;
for (const { rest } of plan) {
  for (const r of rest) {
    let dest = path.join(ARCHIVE, r.dir);
    if (fs.existsSync(dest)) dest = `${dest}-${Date.now()}`;
    fs.renameSync(path.join(SKILLS, r.dir), dest);
    moved += 1;
  }
}
console.log(`已移出 ${moved} 份 → ${ARCHIVE}`);
console.log('回滚：把归档目录里的子目录 mv 回技能目录即可。');
console.log('注意：这只清掉本机落盘副本；云端「个人技能库」里的同名记录需在客户端解除/删除。');
