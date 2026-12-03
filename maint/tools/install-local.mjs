#!/usr/bin/env node
/**
 * 本地安装／升级技能（maint/tools/install-local.mjs）
 * ======================================================
 * 为什么需要它：WorkBuddy 的 zip 导入是「只能新建、不能覆盖」——
 * 技能库里已存在同名技能时，再传同名包会报
 *   `17416: ready skill "X" cannot be overwritten by legacy latest`
 * 于是每次升级都得「先删旧、再传新」两步，而且删除入口还不一定好找。
 *
 * 这个脚本走文件层：把发布包解压到 `~/.codebuddy/skills/<name>/`，
 * 同名旧目录先归档（移动不删除），一步到位，不经过上传通道。
 * 技能目录本身是 WorkBuddy 的识别来源（面板与 Skill 工具都按它加载），
 * 所以手工放置与 zip 导入效果等价，只是少了那条服务端记录。
 *
 * 用法：
 *   node maint/tools/install-local.mjs              # 干跑：只打印将要做什么
 *   node maint/tools/install-local.mjs --apply      # 执行
 *   node maint/tools/install-local.mjs --zip <路径> --apply
 */

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '../..');
const REL = path.join(ROOT, 'release');
const SKILLS = path.join(os.homedir(), '.codebuddy/skills');
const argv = process.argv.slice(2);
const APPLY = argv.includes('--apply');
const zipArg = (() => {
  const i = argv.indexOf('--zip');
  return i >= 0 ? argv[i + 1] : '';
})();

const today = new Date();
const stamp = `${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}${String(today.getDate()).padStart(2, '0')}`;
const ARCHIVE = path.join(os.homedir(), `.codebuddy/skills-archive-${stamp}`);

/** 选默认包：release 下体积最大的扁平 .zip（排除 -src.zip） */
function pickDefaultZip() {
  const files = fs
    .readdirSync(REL)
    .filter((f) => f.endsWith('.zip') && !f.endsWith('-src.zip'))
    .map((f) => ({ f, p: path.join(REL, f), size: fs.statSync(path.join(REL, f)).size }))
    .sort((a, b) => b.size - a.size);
  if (!files.length) throw new Error(`release/ 下没有可用的 .zip，请先 node maint/tools/build-release.mjs`);
  return files[0].p;
}

const zipPath = zipArg ? path.resolve(zipArg) : pickDefaultZip();
if (!fs.existsSync(zipPath)) throw new Error(`找不到压缩包：${zipPath}`);

/* 读包内 frontmatter（扁平包 SKILL.md 在根；套目录包取第一层） */
const entries = execFileSync('unzip', ['-Z1', zipPath], { encoding: 'utf8' })
  .split('\n')
  .map((s) => s.trim())
  .filter(Boolean);
const mdEntry = entries.includes('SKILL.md') ? 'SKILL.md' : entries.find((e) => /^[^/]+\/SKILL\.md$/.test(e));
if (!mdEntry) throw new Error('包内找不到 SKILL.md（既不在根，也不在一层子目录）');
const md = execFileSync('unzip', ['-p', zipPath, mdEntry], { encoding: 'utf8' });
const fm = md.slice(0, md.indexOf('\n---', 3));
const name = (fm.match(/^name:\s*(.+)$/m) ?? [])[1]?.trim();
const displayName = (fm.match(/^display_name:\s*(.+)$/m) ?? [])[1]?.trim();
if (!name) throw new Error('frontmatter 缺 name');

console.log(`包：${path.basename(zipPath)}`);
console.log(`技能名（name）：${name}`);
console.log(`显示名（display_name）：${displayName || '（缺！WorkBuddy 面板会显示英文）'}`);
console.log();

/* 找同名旧副本（statSync 带 throwIfNoEntry:false，跳过断掉的软链） */
const dupes = [];
for (const d of fs.readdirSync(SKILLS)) {
  const p = path.join(SKILLS, d);
  const st = fs.statSync(p, { throwIfNoEntry: false });
  if (!st || !st.isDirectory()) continue;
  const f = path.join(p, 'SKILL.md');
  if (!fs.existsSync(f)) continue;
  const n = (fs.readFileSync(f, 'utf8').match(/^name:\s*(.+)$/m) ?? [])[1]?.trim();
  if (n === name) dupes.push(d);
}

const target = path.join(SKILLS, name);
console.log(`同名旧副本：${dupes.length ? dupes.join('、') : '（无）'}`);
console.log(`安装目标：${target}`);
if (dupes.length) console.log(`归档去向：${ARCHIVE}/`);
console.log();

if (!APPLY) {
  console.log('干跑模式。确认无误后加 --apply 执行。');
  process.exit(0);
}

/* 1) 解压到临时目录 */
const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'skill-install-'));
execFileSync('unzip', ['-q', zipPath, '-d', stage], { stdio: 'inherit' });
const srcDir = mdEntry === 'SKILL.md' ? stage : path.join(stage, path.dirname(mdEntry));
if (!fs.existsSync(path.join(srcDir, 'SKILL.md'))) throw new Error('解压后仍找不到 SKILL.md');

/* 2) 归档同名旧目录（含目标目录本身） */
fs.mkdirSync(ARCHIVE, { recursive: true });
for (const d of dupes) {
  const from = path.join(SKILLS, d);
  let to = path.join(ARCHIVE, d);
  if (fs.existsSync(to)) to = path.join(ARCHIVE, `${d}-${Date.now()}`);
  fs.renameSync(from, to);
  console.log(`已归档：${d}`);
}

/* 3) 安装 */
fs.mkdirSync(target, { recursive: true });
fs.cpSync(srcDir, target, { recursive: true });
fs.rmSync(stage, { recursive: true, force: true });

/* 4) 自检：文件数与 name 回读 */
const count = (dir) => {
  let n = 0;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    n += e.isDirectory() ? count(path.join(dir, e.name)) : 1;
  }
  return n;
};
const fmInstalled = fs.readFileSync(path.join(target, 'SKILL.md'), 'utf8');
const back = (fmInstalled.match(/^name:\s*(.+)$/m) ?? [])[1]?.trim();
const backVer = (fmInstalled.match(/^version:\s*"?([^"\n]+)"?$/m) ?? [])[1]?.trim() ?? '';
const backDisp = (fmInstalled.match(/^display_name:\s*(.+)$/m) ?? [])[1]?.trim() ?? '';
if (back !== name) throw new Error(`安装后 name 回读不一致：${back} ≠ ${name}`);
console.log();
console.log(`已安装：${target}`);
/* 版本号一并回读：装完不看版本，就分不清「装上了」还是「装了个同版本的旧包」 */
console.log(`文件数：${count(target)}　name 回读：${back}　版本：v${backVer || '?'}`);
if (backDisp) console.log(`显示名：${backDisp}`);
console.log(`提示：若技能面板未立即刷新，重启 WorkBuddy 或重新打开会话即可。`);
