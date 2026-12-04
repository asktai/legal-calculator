/**
 * 单文件网页版体积归因（maint/tools/analyze-bundle.mjs）
 * ===================================================================
 * 用途：回答「这 863 KB 到底花在哪」。
 *
 * 单文件网页版没有分包机会，每一字节都压在首屏上，所以砍之前必须先知道
 * 是谁在占。做法：临时开 sourcemap 构建一次，再按源文件统计贡献，
 * 最后把「外部依赖」与「本项目源码」分开列。
 *
 * 用法：node maint/tools/analyze-bundle.mjs [--top 15]
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(ROOT, 'dist-sm');
const CFG = path.join(ROOT, 'vite.analyze.config.ts');

const topN = Number(process.argv.includes('--top')
  ? process.argv[process.argv.indexOf('--top') + 1]
  : 15);

fs.writeFileSync(
  CFG,
  `import { defineConfig } from 'vite';
import base from './vite.config';
// 直接复用主配置的 plugins 与 alias——否则量到的不是真正在用的那份产物
// （2026-12-04 踩过：临时配置漏了 preact alias，量出来仍是 React 版的体积）
export default defineConfig({
  ...base,
  build: { outDir: 'dist-sm', emptyOutDir: true, sourcemap: true, chunkSizeWarningLimit: 5000 },
});
`,
);

console.log('构建带 sourcemap 的版本…');
execFileSync('npx', ['vite', 'build', '--config', CFG], {
  cwd: ROOT,
  stdio: 'inherit',
  env: { ...process.env, SINGLE: '1' },   // 与出包同一口径：单文件内联后才量得准
});

function findMap(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      const hit = findMap(p);
      if (hit) return hit;
    } else if (e.name.endsWith('.js.map')) {
      return p;
    }
  }
  return null;
}
const mapFile = findMap(OUT);
if (!mapFile) {
  console.error('未找到 .js.map');
  process.exit(1);
}
const map = JSON.parse(fs.readFileSync(mapFile, 'utf8'));

const groups = new Map();
const detail = [];
for (const [i, src] of map.sources.entries()) {
  const content = map.sourcesContent?.[i];
  if (content == null) continue;
  const isDep = src.includes('node_modules');
  const key = isDep ? '外部依赖' : '本项目源码';
  groups.set(key, (groups.get(key) ?? 0) + content.length);
  detail.push({ len: content.length, src, dep: isDep });
}

const htmlPath = path.join(OUT, 'index.html');
const html = fs.existsSync(htmlPath)
  ? fs.readFileSync(htmlPath, 'utf8')
  : fs.readdirSync(path.join(OUT, 'assets')).map((f) => fs.readFileSync(path.join(OUT, 'assets', f), 'utf8')).join('');
const gzLen = (await import('node:zlib')).gzipSync(Buffer.from(html), { level: 9 }).length;

console.log(`\n单文件 HTML ${html.length.toLocaleString()} B   gzip ${gzLen.toLocaleString()} B`);
console.log('\n=== 来源聚合（源字符数，仅看结构）===');
for (const [k, v] of [...groups].sort((a, b) => b[1] - a[1])) {
  console.log(`${String(v).padStart(10)}  ${k}`);
}
console.log(`\n=== 最大的 ${topN} 个源文件 ===`);
for (const d of detail.sort((a, b) => b.len - a.len).slice(0, topN)) {
  console.log(`${String(d.len).padStart(8)}  ${d.dep ? '[依赖]' : '       '} ${d.src}`);
}

fs.rmSync(CFG, { force: true });
fs.rmSync(OUT, { recursive: true, force: true });
