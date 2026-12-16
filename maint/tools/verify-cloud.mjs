/** 本地验证随身版云配置：拦截页面发出的 .cloud 请求，确认 host 是随身版 endpoint。 */
import puppeteer from 'puppeteer-core';

const exe = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const browser = await puppeteer.launch({ executablePath: exe, headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
const cloudReqs = [];
const allReqs = [];
const errors = [];
page.on('request', (r) => {
  const u = r.url();
  if (u.includes('/.cloud/')) cloudReqs.push(u);
  if (!u.startsWith('http://127.0.0.1:8899') && !u.startsWith('data:') && !u.startsWith('blob:')) allReqs.push(u);
});
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console:' + m.text()); });

await page.goto('http://127.0.0.1:8899/', { waitUntil: 'networkidle2', timeout: 30000 });
await new Promise((r) => setTimeout(r, 1500));
// 点击登录按钮，触发 signInWithOAuth -> SDK 请求 endpoint 的 auth 接口
try {
  await page.click('.auth-btn-primary', { timeout: 5000 });
  await new Promise((r) => setTimeout(r, 2500));
} catch (e) {
  console.log('登录按钮未找到或不可点:', String(e).slice(0, 120));
}

console.log('=== 外部请求 ===');
for (const u of allReqs) console.log(' ', u.slice(0,180));
console.log('=== 云请求路径 ===');
for (const u of cloudReqs) {
  const p = new URL(u).pathname;
  console.log(' ', p);
}
console.log('=== 云请求 host 统计 ===');
const hosts = {};
for (const u of cloudReqs) {
  const h = new URL(u).host;
  hosts[h] = (hosts[h] || 0) + 1;
}
console.log(JSON.stringify(hosts));
console.log('=== 页面错误 ===');
for (const e of errors) console.log(' ', e.slice(0, 200));
console.log('=== 标题 ===', await page.title());
await browser.close();
