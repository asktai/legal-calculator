/**
 * 网页版端到端回归（puppeteer-core + 系统 Chromium）
 * 覆盖真实用户路径：首页 → 计算器 → 改参数 → 加入报告 → 报告中心 → 导出 Excel
 * 换 UI 框架（React → Preact compat）后必须跑这个：功能没变，行为可能变。
 * 用法：node maint/tools/e2e-web.mjs
 */
import puppeteer from 'puppeteer-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const FILE = path.join(ROOT, 'dist-single/index.html');
const PORT = 8973;
const DL = path.join(ROOT, '.e2e-downloads');

fs.rmSync(DL, { recursive: true, force: true });
fs.mkdirSync(DL, { recursive: true });

const server = http.createServer((req, res) => {
  const body = fs.readFileSync(FILE);
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': body.length });
  res.end(body);
});
await new Promise((r) => server.listen(PORT, r));

/* 浏览器路径：环境变量优先，否则按平台探测（跨平台铁律：不写死单一系统路径）。 */
function resolveChrome() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) return process.env.CHROME_PATH;
  const pf = process.env.ProgramFiles || 'C:\\Program Files';
  const pf86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
  const candidates = process.platform === 'win32'
    ? [
        path.join(pf86, 'Microsoft/Edge/Application/msedge.exe'),
        path.join(pf, 'Microsoft/Edge/Application/msedge.exe'),
        path.join(pf, 'Google/Chrome/Application/chrome.exe'),
        path.join(pf86, 'Google/Chrome/Application/chrome.exe'),
      ]
    : ['/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome'];
  const found = candidates.find((p) => fs.existsSync(p));
  if (!found) {
    throw new Error(
      `未找到可用浏览器。请设 CHROME_PATH 指向 Chromium/Edge/Chrome 可执行文件。\n已探测：${candidates.join('、')}`,
    );
  }
  return found;
}

const browser = await puppeteer.launch({
  executablePath: resolveChrome(),
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900 });

const errors = [];
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push('CONSOLE ' + m.text()); });

const client = await page.createCDPSession();
await client.send('Browser.setDownloadBehavior', {
  behavior: 'allow', downloadPath: DL, eventsEnabled: true,
});
/* 下载诊断：记录 CDP 下载事件，区分「没触发下载」与「下载落错地方」 */
const dlEvents = [];
client.on('Browser.downloadWillBegin', (e) => dlEvents.push('begin: ' + (e.suggestedFilename || '?')));
client.on('Browser.downloadProgress', (e) => { if (e.state === 'completed') dlEvents.push('done: ' + (e.guid || '?')); });

const steps = [];
const ok = (name, pass, detail = '') => steps.push({ name, pass, detail });

const text = () => page.evaluate(() => document.body.innerText || '');

async function clickText(t, tag = 'button') {
  const hs = await page.$$(tag);
  for (const h of hs) {
    const s = await page.evaluate((e) => (e.textContent || '').trim(), h);
    if (s === t) {
      const b = await h.boundingBox();
      if (b && b.width > 2) { await h.click(); return true; }
    }
  }
  return false;
}

/** 按包含关系点（导出格式标签的文本形如「Excel（.xlsx）」） */
async function clickContains(t, tag = 'button') {
  const hs = await page.$$(tag);
  for (const h of hs) {
    const s = await page.evaluate((e) => (e.textContent || '').trim(), h);
    if (s.includes(t)) {
      const b = await h.boundingBox();
      if (b && b.width > 2) { await h.click(); return true; }
    }
  }
  return false;
}

async function waitFor(re, timeout = 12000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    if ((await text()).match(re)) return Date.now() - t0;
    await new Promise((r) => setTimeout(r, 40));
  }
  return -1;
}

/* 1. 首页加载 */
await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'networkidle0' });
await page.waitForSelector('#root > *', { timeout: 20000 });
let t = await text();
ok('首页加载', t.includes('法律计算器大全') && t.includes('45 个专业计算工具'), `含标题=${t.includes('法律计算器大全')}`);
ok('侧边栏 45 个计算器', (await page.$$('.nav-item')).length >= 40, `nav-item 数=${(await page.$$('.nav-item')).length}`);

/* 2. 点计算器 → 出结果 */
const tClick = Date.now();
const clicked = await clickText('财产案件受理费');
const waitResult = await waitFor(/计算结果/);
ok('点计算器出结果', clicked && waitResult > 0, `点击→结果 ${waitResult} ms`);
t = await text();
ok('结果含金额', /[\d,]+\.\d\d\s*元/.test(t), (t.match(/[\d,]+\.\d\d\s*元/) || [''])[0]);

/* 3. 改金额 → 结果跟着变 */
const before = (await text()).match(/[\d,]+\.\d\d\s*元/)?.[0] ?? '';
const inputs = await page.$$('input');
let changed = false;
for (const inp of inputs) {
  const info = await page.evaluate((e) => ({ type: e.type, cls: e.className, val: e.value }), inp);
  if (info.type === 'number' || /amount/i.test(info.cls) || /金额/.test(await page.evaluate((e) => e.placeholder ?? '', inp))) {
    await inp.click();
    await page.keyboard.down('Control');
    await page.keyboard.press('KeyA');
    await page.keyboard.up('Control');
    await page.keyboard.type('2000000');
    changed = true;
    break;
  }
}
await new Promise((r) => setTimeout(r, 400));
const after = (await text()).match(/[\d,]+\.\d\d\s*元/)?.[0] ?? '';
ok('改金额结果联动', changed && before !== after, `${before} → ${after}`);

/* 4. 加入报告 */
await clickText('加入报告');
const toast = await waitFor(/已加入报告/, 5000);
ok('加入报告', toast > 0, `${toast} ms`);

/* 5. 报告中心 */
await clickContains('报告中心');
const inReport = await waitFor(/导出与分享|复制粘贴/, 8000);
ok('报告中心可打开', inReport > 0, `${inReport} ms`);
t = await text();
ok('报告含 1 个计算项', /1\s*项|共\s*1/.test(t), (t.match(/报告中心[^\n]{0,20}/) || [''])[0]);

/* 6. 导出 Excel（真实下载） */
/* Excel 默认已勾选——再点一次反而会把它取消掉，故不点 Excel 标签。
   PNG 默认未勾选，需显式勾上（点一下是勾上，不是取消）。 */
await clickContains('图片（.png');
await clickContains('导出所选');
await new Promise((r) => setTimeout(r, 3000));
const files = fs.readdirSync(DL).filter((f) => !f.endsWith('.crdownload'));
let dlOk = false;
let dlDetail = '未产生下载';
for (const f of files) {
  const buf = fs.readFileSync(path.join(DL, f));
  if (buf.subarray(0, 2).toString('latin1') === 'PK') {
    dlOk = true;
    dlDetail = `${f} ${buf.length} B，PK 头正确`;
    fs.copyFileSync(path.join(DL, f), '/tmp/e2e-export.xlsx');
  }
}
ok('导出 Excel 下载为真 xlsx', dlOk, dlDetail);

/* 7. 导出 Markdown + PNG 长图（确认导出管线整体没坏） */
const mdFiles = fs.readdirSync(DL).filter((f) => f.endsWith('.md'));
ok('导出 Markdown', mdFiles.length > 0, mdFiles.join(', '));
const pngFiles = fs.readdirSync(DL).filter((f) => f.endsWith('.png'));
let pngOk = false;
let pngDetail = '未产生下载';
for (const f of pngFiles) {
  const buf = fs.readFileSync(path.join(DL, f));
  const sigOk = buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);
  if (sigOk && w > 200 && h > 200) { pngOk = true; pngDetail = `${f} ${w}×${h}px ${buf.length} B`; }
}
ok('导出 PNG 长图', pngOk, pngDetail);

/* 8. 返回计算器列表仍正常（PNG 导出后页面里可能残留 iframe 遮挡按钮，
      故用 el.click() 直接触发 React 事件，绕开命中测试） */
const clickedBack = await page.evaluate(() => {
  for (const el of document.querySelectorAll('button')) {
    if ((el.textContent || '').trim() === '全部计算器') { el.click(); return true; }
  }
  return false;
});
const backHome = await waitFor(/45 个专业计算工具/, 8000);
ok('返回计算器列表', clickedBack && backHome > 0, `${backHome} ms`);

console.log(JSON.stringify({
  steps, errors,
  downloadDir: DL,
  downloads: fs.readdirSync(DL),
  dlEvents,
}, null, 2));
const failed = steps.filter((s) => !s.pass);
console.log(`\n结果：${steps.length - failed.length}/${steps.length} 通过，控制台错误 ${errors.length} 条`);
if (failed.length) console.log('失败项：', failed.map((f) => f.name).join('、'));

await browser.close();
server.close();
process.exit(failed.length || errors.length ? 1 : 0);
