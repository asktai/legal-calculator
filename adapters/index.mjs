/**
 * 构建侧适配层：内部一套通用源（skill/）＋ adapters/<平台>/，出包时合成对外交付。
 *
 * 设计口径（2026-12-24 用户定）：
 *   - 只做构建侧适配，不做分发侧适配目录（单包内不放 platforms/），
 *     避免与「name 安装前静态校验、单入口、只允许一个目录」环境冲突。
 *   - 平台差异只落在各 adapter 的 spec.mjs：包形态（layout）、frontmatter 生成与校验。
 *   - 对外交付形态不变：主包 .skill＋.zip（WorkBuddy 原生目录包）＋-通用版.zip（通用扁平包）。
 *   - 等出现 3 个以上真实宿主差异再扩充适配层。
 *
 * 本目录属开发侧，不进任何交付包（-src.zip 白名单也不收）。
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';

/** 递归复制目录——不用 fs.cpSync（Windows + Node 22 上递归复制会 127 退出） */
export function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const ent of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, ent.name);
    const d = path.join(dst, ent.name);
    if (ent.isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
}

/** 按目录名加载所有 adapters/<平台>/spec.mjs，顺序固定 */
export async function loadAdapters(root) {
  const dir = path.join(root, 'adapters');
  const ids = fs.readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && fs.existsSync(path.join(dir, d.name, 'spec.mjs')))
    .map((d) => d.name)
    .sort();
  const map = new Map();
  for (const id of ids) {
    const mod = await import(pathToFileURL(path.join(dir, id, 'spec.mjs')).href);
    if (mod.default?.id !== id) throw new Error(`adapters/${id}/spec.mjs 的默认导出 id 与目录名不一致`);
    map.set(id, mod.default);
  }
  return map;
}

/** 把通用源 skill/ 合成到暂存目录，仅替换该平台差异化的 SKILL.md frontmatter */
export function composePackage(adapter, srcDir, stageDir, ctx) {
  fs.rmSync(stageDir, { recursive: true, force: true });
  copyDir(srcDir, stageDir);
  const raw = fs.readFileSync(path.join(srcDir, 'SKILL.md'), 'utf8');
  const md = adapter.frontmatterOf(raw, ctx);
  fs.writeFileSync(path.join(stageDir, 'SKILL.md'), md, 'utf8');
  return md;
}

/** 校验已打包产物：结构入口 + 平台 frontmatter */
export function verifyPackage(adapter, zipPath, ctx) {
  const entries = execFileSync('unzip', ['-Z1', zipPath], { encoding: 'utf8' })
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
  const entry = adapter.layout === 'flat' ? 'SKILL.md' : `${ctx.slug}/SKILL.md`;
  if (!entries.includes(entry)) {
    const tops = [...new Set(entries.map((p) => p.split('/')[0]))];
    throw new Error(`${adapter.id} 包缺 ${entry}（实际顶层：${tops.slice(0, 4).join(', ')}）`);
  }
  const md = execFileSync('unzip', ['-p', zipPath, entry], { encoding: 'utf8' });
  return { ...adapter.verify(md, ctx), entries, entry };
}
