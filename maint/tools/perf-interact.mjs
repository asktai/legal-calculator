/**
 * 交互延迟细测（puppeteer-core + 系统 Chromium）
 * 走真实用户路径：点侧边栏计算器 → 等结果出现 → 记录各段耗时
 * 用法：node maint/tools/perf-interact.mjs
 */
import puppeteer from 'puppeteer-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const FILE = path.join(ROOT, 'dist-single/index.html');
const PORT = 8972;

const server = http.createServer((req, res) => {
  const body = fs.readFileSync(FILE);
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': body.length });
  res.end(body);
});
await new Promise((r) => server.listen(PORT, r));

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/chromium',
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900 });
const errors = [];
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'networkidle0' });
await page.waitForSelector('#root > *');

/** 按可见文本点按钮 */
async function clickByText(tag, text) {
  const handles = await page.$$(tag);
  for (const h of handles) {
    const t = await page.evaluate((e) => e.textContent?.trim() ?? '', h);
    if (t === text) {
      const box = await h.boundingBox();
      if (box && box.width > 2) { await h.click(); return true; }
    }
  }
  return false;
}

/** 在页面内轮询某段文本出现，返回耗时 */
async function waitText(re, timeout = 15000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    const ok = await page.evaluate((src) => {
      const re = new RegExp(src);
      return re.test(document.body.innerText || '');
    }, re.source);
    if (ok) return Date.now() - t0;
    await new Promise((r) => setTimeout(r, 16));
  }
  return -1;
}

const runs = [];
for (const name of ['财产案件受理费', '律师服务费', '财产保全费', '劳动争议']) {
  const t0 = Date.now();
  const clicked = await clickByText('button', name);
  if (!clicked) { runs.push({ name, note: '未找到按钮' }); continue; }
  const shown = await waitText(/计算结果|受理费|律师费|保全费/);
  runs.push({ name, clickToResult: shown === -1 ? -1 : shown, total: Date.now() - t0 });
  await new Promise((r) => setTimeout(r, 300));
}

// 改一个参数，测参数→结果的反应速度
const inp = await page.$('input[type=number], input.amount-input, .amount-input input, input');
if (inp) {
  const t0 = Date.now();
  await inp.click({ clickCount: 3 });
  await inp.type('2000000');
  const reacted = await waitText(/2,?000,?000|2000000/, 8000);
  runs.push({ name: '改金额→结果', clickToResult: reacted, total: Date.now() - t0 });
}

console.log(JSON.stringify({ runs, errors }, null, 2));
await browser.close();
server.close();
