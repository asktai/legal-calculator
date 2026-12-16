/**
 * 构建变体（跨平台）：不依赖 shell 的 `VAR=1 cmd` 语法。
 *
 * Windows 上 npm run 走 cmd.exe，`SINGLE=1 vite build` 会报
 * 「'SINGLE' 不是内部或外部命令」；本脚本在 Node 层设好环境变量再 spawn vite，
 * 换机器结果一致（用户级跨平台铁律：不借 shell 转义/引号）。
 *
 * 用法（package.json 调用）：
 *   node maint/tools/build-variant.mjs single
 *   node maint/tools/build-variant.mjs mobile
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const variant = process.argv[2];
if (!['single', 'mobile'].includes(variant)) {
  console.error('用法：node maint/tools/build-variant.mjs <single|mobile>');
  process.exit(2);
}

const env = { ...process.env };
if (variant === 'single') env.SINGLE = '1';
if (variant === 'mobile') env.MOBILE = '1';

const viteBin = path.join(ROOT, 'node_modules/.bin/vite' + (process.platform === 'win32' ? '.cmd' : ''));
// Windows 上 .cmd 需经 cmd.exe 执行；Node 直接 spawn 可执行文件。
// 为彻底绕开 shell，定位到 vite 的 JS 入口用 node 跑（node 跨平台一致）。
const viteJs = path.join(ROOT, 'node_modules/vite/bin/vite.js');
if (!fs.existsSync(viteJs)) {
  console.error('未找到 vite：' + viteJs);
  process.exit(2);
}

const r = spawnSync(process.execPath, [viteJs, 'build'], {
  cwd: ROOT,
  env,
  stdio: 'inherit',
});
if (r.status !== 0) {
  console.error(`vite build (${variant}) 失败，退出码 ${r.status}`);
  process.exit(r.status ?? 1);
}

// 门面页产物是 mobile.html，复制一份为 index.html 便于静态托管根路径直接打开。
if (variant === 'mobile') {
  const src = path.join(ROOT, 'dist-mobile/mobile.html');
  const dst = path.join(ROOT, 'dist-mobile/index.html');
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, dst);
    console.log('已复制 dist-mobile/mobile.html → index.html');
  } else {
    console.error('未找到 dist-mobile/mobile.html');
    process.exit(2);
  }
}
