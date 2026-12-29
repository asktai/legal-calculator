/**
 * 站长共享 API 池 · 浏览器端到端冒烟（开发机用，不进任何交付包）
 *
 * 跑法：先 npm run build 产出 dist/，再 node server/pool/smoke-browser.mjs
 * 做的事：起假上游 + 池服务（子进程）+ 本地静态服务（dist，5173 端口）→ Edge 无头浏览器：
 *   1) ?pool=...&admin=pool 打开隐藏管理页 → 口令登录 → 添加服务商与 Key → 保存（Key 打码）
 *   2) 测试连通 → 一键全部关闭 → 重新开启
 *   3) 改每 IP 次数=5 → 切到问AI → 走站长共享通道提问 → 流式收到回复、余量 5→4
 * 输出截图：output/pool-admin-3.8.0.png
 */
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DIST = path.join(ROOT, 'dist');
const OUT = path.join(ROOT, 'output');
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const ADMIN_PW = 'smoke-pw-123456';
const POOL_PORT = 18787;
const WEB_PORT = 5173;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.ico': 'image/x-icon' };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const must = (cond, msg) => {
  if (!cond) throw new Error(`断言失败：${msg}`);
  results.push(msg);
};

/* 假上游 */
const upstream = http.createServer((req, res) => {
  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => {
    const url = req.url || '';
    let body = {};
    try {
      body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
    } catch {
      /* ignore */
    }
    if (!url.endsWith('/chat/completions')) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('not found');
      return;
    }
    if (body.stream === false) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: 'ok' } }] }));
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8' });
    res.write('data: {"choices":[{"delta":{"content":"站长池回复"}}]}\n\n');
    res.write('data: {"choices":[{"delta":{"content":"：第一段第二段"}}]}\n\n');
    res.write('data: [DONE]\n\n');
    res.end();
  });
});
await new Promise((r) => upstream.listen(0, '127.0.0.1', r));
const mockBase = `http://127.0.0.1:${upstream.address().port}/ok`;

/* 静态服务（dist → 127.0.0.1:5173，与默认 CORS 白名单里的本地调试来源一致） */
const web = http.createServer((req, res) => {
  try {
    const u = new URL(req.url || '/', 'http://x');
    let rel = decodeURIComponent(u.pathname);
    if (rel === '/' || !path.extname(rel)) rel = '/index.html';
    const file = path.join(DIST, rel);
    if (!file.startsWith(DIST) || !fs.existsSync(file)) {
      res.writeHead(404);
      res.end('not found');
      return;
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream' });
    res.end(fs.readFileSync(file));
  } catch {
    res.writeHead(500);
    res.end('err');
  }
});
await new Promise((r) => web.listen(WEB_PORT, '127.0.0.1', r));

/* 池服务（子进程，真跑 server.mjs） */
const dataFile = path.join(os.tmpdir(), `pool-smoke-${Date.now()}.json`);
const child = spawn(process.execPath, ['server/pool/server.mjs', `--port=${POOL_PORT}`, '--host=127.0.0.1', `--data=${dataFile}`], {
  cwd: ROOT,
  env: { ...process.env, POOL_ADMIN_PASSWORD: ADMIN_PW },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let poolLog = '';
child.stdout.on('data', (d) => (poolLog += String(d)));
child.stderr.on('data', (d) => (poolLog += String(d)));
for (let i = 0; i < 50; i++) {
  try {
    const r = await fetch(`http://127.0.0.1:${POOL_PORT}/pool/status`);
    if (r.ok) break;
  } catch {
    /* 等启动 */
  }
  await sleep(120);
}

const errors = [];
let browser;
try {
  browser = await puppeteer.launch({ executablePath: EDGE, headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const page = await browser.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.setViewport({ width: 1100, height: 900, deviceScaleFactor: 1 });

  /* 1) 隐藏管理页：登录 */
  await page.goto(`http://127.0.0.1:${WEB_PORT}/?pool=http://127.0.0.1:${POOL_PORT}&admin=pool`, { waitUntil: 'networkidle2', timeout: 30000 });
  await page.waitForSelector('.pa-login', { timeout: 10000 });
  const loginTitle = await page.$eval('.pa-title', (e) => e.textContent || '');
  must(loginTitle.includes('管理台'), '隐藏管理页：?admin=pool 进入，先见口令登录');
  await page.type('.pa-login input[type="password"]', ADMIN_PW);
  await page.click('.pa-login .btn-primary');
  await page.waitForSelector('.pa-status', { timeout: 10000 });
  const statusText1 = await page.$eval('.pa-status', (e) => e.textContent || '');
  must(/共享 API 池：开启中/.test(statusText1), '口令登录成功，总开关显示「开启中」');

  /* 2) 添加服务商 + Key → 保存 */
  await page.evaluate(() => {
    const b = Array.from(document.querySelectorAll('.pa-add')).find((x) => (x.textContent || '').includes('添加服务商'));
    b?.click();
  });
  await page.waitForSelector('.pa-prov', { timeout: 5000 });
  await page.type('.pa-prov-name', '冒烟厂商');
  const rowInputs = await page.$$('.pa-prov-row input');
  await rowInputs[0].type(mockBase);
  await rowInputs[1].type('smoke-model');
  await page.type('.pa-key-in', 'sk-smoke-123456');
  await page.evaluate(() => {
    const b = Array.from(document.querySelectorAll('.pa-savebar button')).find((x) => (x.textContent || '').includes('保存修改'));
    b?.click();
  });
  await page.waitForFunction(() => (document.querySelector('.pa-key-hint')?.textContent || '').includes('••'), { timeout: 8000 });
  const saved = await page.evaluate(() => ({
    hint: document.querySelector('.pa-key-hint')?.textContent || '',
    keyVal: document.querySelector('.pa-key-in')?.value || '',
    body: document.body.textContent || '',
  }));
  must(saved.hint.includes('sk-') && saved.hint.includes('3456'), `保存后 Key 只显示打码（${saved.hint.trim()}）`);
  must(saved.keyVal === '', '保存后输入框不再回显完整 Key');
  must(!saved.body.includes('sk-smoke-123456'), '页面任何位置都不出现完整 Key');
  await page.screenshot({ path: path.join(OUT, 'pool-admin-3.8.0.png') });
  await page.evaluate(() => {
    const v = document.querySelector('.app-view');
    if (v) v.scrollTop = v.scrollHeight;
  });
  await sleep(200);
  await page.screenshot({ path: path.join(OUT, 'pool-admin-3.8.0-bottom.png') });
  await page.evaluate(() => {
    const v = document.querySelector('.app-view');
    if (v) v.scrollTop = 0;
  });

  /* 3) 测试连通 */
  await page.evaluate(() => {
    const b = Array.from(document.querySelectorAll('.pa-prov-head button')).find((x) => (x.textContent || '').includes('测试连通'));
    b?.click();
  });
  await page.waitForSelector('.pa-test.ok', { timeout: 15000 });
  must(true, '测试连通：返回可用');

  /* 4) 一键全部关闭 → 重新开启 */
  await page.evaluate(() => {
    const b = Array.from(document.querySelectorAll('.pa-status button')).find((x) => (x.textContent || '').includes('一键全部关闭'));
    b?.click();
  });
  await page.waitForFunction(() => (document.querySelector('.pa-status')?.textContent || '').includes('已关闭'), { timeout: 8000 });
  await page.evaluate(() => {
    const b = Array.from(document.querySelectorAll('.pa-status button')).find((x) => (x.textContent || '').includes('重新开启'));
    b?.click();
  });
  await page.waitForFunction(() => (document.querySelector('.pa-status')?.textContent || '').includes('开启中'), { timeout: 8000 });
  must(true, '一键全部关闭立即生效；重新开启恢复');

  /* 5) 改每 IP 每日上限 = 5 并保存 */
  await page.evaluate(() => {
    const inp = document.querySelector('.pa-num');
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    setter?.call(inp, '5');
    inp.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.evaluate(() => {
    const b = Array.from(document.querySelectorAll('.pa-savebar button')).find((x) => (x.textContent || '').includes('保存修改'));
    b?.click();
  });
  await sleep(700);

  /* 6) 切到问AI：走站长共享通道，流式收回复，余量 5 → 4 */
  await page.evaluate(() => {
    const b = Array.from(document.querySelectorAll('.tabbar .tab')).find((x) => (x.textContent || '').includes('问AI'));
    b?.click();
  });
  await page.waitForSelector('.ai-foot', { timeout: 8000 });
  await page.waitForFunction(() => (document.querySelector('.ai-quota')?.textContent || '').includes('站长共享通道'), { timeout: 8000 });
  const before = await page.$eval('.ai-quota', (e) => (e.textContent || '').trim());
  must(before.includes('今日还可问 5 次'), `问AI 页脚显示站长共享通道余量（${before}）`);
  await page.screenshot({ path: path.join(OUT, 'pool-admin-3.8.0-ai.png') });
  await page.evaluate(() => {
    const b = document.querySelector('.ai-sample');
    b?.click();
  });
  await page.waitForFunction(() => (document.querySelector('.ai-msg-a')?.textContent || '').includes('站长池回复：第一段第二段'), { timeout: 15000 });
  await page.waitForFunction(() => (document.querySelector('.ai-quota')?.textContent || '').includes('还可问 4 次'), { timeout: 8000 });
  must(true, '问AI 走站长共享通道流式回复成功，余量 5 → 4');

  must(errors.length === 0, `浏览器零脚本错误（${errors.length}）`);
} catch (e) {
  console.error('✗ 冒烟失败：', e && e.message ? e.message : e);
  if (errors.length) console.error('页面错误：', errors);
  console.error('池服务日志：\n' + poolLog.trim());
  process.exitCode = 1;
} finally {
  try {
    if (browser) await browser.close();
  } catch {
    /* ignore */
  }
  child.kill();
  web.close();
  upstream.close();
  try {
    fs.unlinkSync(dataFile);
  } catch {
    /* ignore */
  }
  await sleep(80);
  if (!process.exitCode) {
    console.log(`\n冒烟全部通过（${results.length} 项）：`);
    for (const r of results) console.log('  ✓ ' + r);
  }
}
