/**
 * 网页版性能实测（puppeteer-core + 系统 Chromium）
 * 用法：node maint/tools/perf-measure.mjs [url]
 */
import puppeteer from 'puppeteer-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const FILE = path.join(ROOT, 'dist-single/index.html');
const PORT = 8971;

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
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));

const t0 = Date.now();
await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'domcontentloaded' });
const tDCL = Date.now() - t0;

const t1 = Date.now();
await page.waitForSelector('#root > *', { timeout: 30000 });
const tFirstPaint = Date.now() - t1;

await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const tPaint = Date.now() - t0;

const t2 = Date.now();
await page.waitForNetworkIdle({ timeout: 30000 }).catch(() => {});
const tIdle = Date.now() - t0;

// 首屏关键内容是否已可见
const visible = await page.evaluate(() => {
  const t = document.body.innerText || '';
  return {
    len: t.length,
    hasTitle: t.includes('法律计算器大全'),
    hasSidebar: !!document.querySelector('aside, nav, [class*=sidebar]'),
    calcCount: (document.querySelectorAll('button, [role=button], li').length),
    head: t.slice(0, 120).replace(/\s+/g, ' '),
  };
});

// 内存与节点数
const mem = await page.evaluate(() => ({
  nodes: document.getElementsByTagName('*').length,
  heap: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null,
}));

// 交互延迟：点第一个计算器并等结果
const t3 = Date.now();
const clickable = await page.$$('button');
let interact = 'n/a';
for (const el of clickable) {
  try {
    const box = await el.boundingBox();
    if (!box || box.width < 4 || box.height < 4) continue;
    await el.click();
    await new Promise((r) => setTimeout(r, 800));
    interact = `${Date.now() - t3} ms`;
    break;
  } catch { /* 跳过不可点元素 */ }
}

const metrics = await page.evaluate(() => {
  const nav = performance.getEntriesByType('navigation')[0] || {};
  const paints = {};
  for (const p of performance.getEntriesByType('paint')) paints[p.name] = Math.round(p.startTime);
  return {
    domContentLoaded: Math.round(nav.domContentLoadedEventEnd || 0),
    loadEvent: Math.round(nav.loadEventEnd || 0),
    responseEnd: Math.round(nav.responseEnd || 0),
    transferSize: nav.transferSize,
    paints,
    resources: performance.getEntriesByType('resource').map((r) => ({
      name: r.name.split('/').pop(), dur: Math.round(r.duration), size: r.encodedBodySize,
    })),
  };
});

console.log(JSON.stringify({
  timings: { domContentLoaded: tDCL, firstContentfulPaintish: tFirstPaint, paintReady: tPaint, networkIdle: tIdle },
  metrics,
  visible,
  mem,
  interact,
  errors,
}, null, 2));

await browser.close();
server.close();
