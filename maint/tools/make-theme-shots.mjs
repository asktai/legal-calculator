/**
 * 生成四主题真机截图（九宫格拼图第 08 格要用）
 *
 * 前置：先起 dist 本地服务（默认 8906 端口），或自行传入 URL。
 * 用法：node maint/tools/make-theme-shots.mjs [url]
 * 输出：output/_theme_{teal,violet,crimson,gold}_trim.png（600×371）
 *
 * 注意：_theme_* 是中间产物，被清理后需重跑本脚本，否则 make-3x3.mjs 会报 ENOENT。
 */
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(ROOT, 'output');
const URL = process.argv[2] || 'http://127.0.0.1:8906/';

function resolveChrome() {
  const pf = process.env.ProgramFiles || 'C:\\Program Files';
  const pf86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
  const c = process.platform === 'win32'
    ? [path.join(pf86, 'Microsoft/Edge/Application/msedge.exe'), path.join(pf, 'Microsoft/Edge/Application/msedge.exe'), path.join(pf, 'Google/Chrome/Application/chrome.exe')]
    : ['/usr/bin/chromium', '/usr/bin/google-chrome'];
  const f = c.find((p) => fs.existsSync(p));
  if (!f) throw new Error('未找到浏览器，已探测：' + c.join('、'));
  return f;
}

const browser = await puppeteer.launch({
  executablePath: resolveChrome(),
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
await page.setViewport({ width: 760, height: 760, deviceScaleFactor: 2 });
await page.goto(URL, { waitUntil: 'networkidle2', timeout: 30000 });

for (const t of ['teal', 'violet', 'crimson', 'gold']) {
  await page.evaluate((th) => {
    if (th === 'teal') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', th);
    localStorage.setItem('lc-theme', th);
  }, t);
  await new Promise((r) => setTimeout(r, 400));
  await page.screenshot({ path: path.join(OUT, `_theme_${t}.png`) });
  console.log('截图', t);
}
await browser.close();

// 裁上部 62%（导航 + 英雄区），缩到宽 600
for (const t of ['teal', 'violet', 'crimson', 'gold']) {
  const src = path.join(OUT, `_theme_${t}.png`).replace(/\\/g, '/');
  const dst = path.join(OUT, `_theme_${t}_trim.png`).replace(/\\/g, '/');
  execFileSync('python', ['-c', `
from PIL import Image
im = Image.open(r'${src}')
w, h = im.size
im = im.crop((0, 0, w, int(h * 0.62)))
im = im.resize((600, int(600 * im.height / im.width)), Image.LANCZOS)
im.save(r'${dst}')
`], { stdio: 'inherit' });
  fs.unlinkSync(path.join(OUT, `_theme_${t}.png`));
  console.log('裁剪', t);
}
console.log('完成：四张 _theme_*_trim.png');
