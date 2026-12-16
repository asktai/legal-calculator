import puppeteer from 'puppeteer-core';

const URL_ONLINE = 'https://legal-calc-mobile.app.workbuddy.host/?sharecode=XRDPVSG335';
const exe = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const browser = await puppeteer.launch({
  executablePath: exe,
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36');

const extReqs = [];
const errs = [];
page.on('request', (r) => {
  const u = r.url();
  if (u.includes('oauth') || u.includes('.cloud/') || u.includes('genie-baas')) extReqs.push(u);
});
page.on('pageerror', (e) => errs.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errs.push('console:' + m.text()); });

await page.goto(URL_ONLINE, { waitUntil: 'networkidle2', timeout: 45000 });
await new Promise((r) => setTimeout(r, 1200));
console.log('=== 加载后 ===');
console.log('标题:', await page.title());
const hasLoginBtn = await page.$('.auth-btn-primary') !== null;
console.log('有登录按钮:', hasLoginBtn);

if (hasLoginBtn) {
  const before = page.url();
  try {
    await Promise.all([
      page.click('.auth-btn-primary'),
      new Promise((r) => setTimeout(r, 3500)),
    ]);
  } catch (e) {
    console.log('点击异常:', String(e).slice(0, 120));
  }
  const after = page.url();
  console.log('=== 点登录后 ===');
  console.log('URL 变化:', before === after ? '未跳转' : '已跳转');
  console.log('当前 URL:', after.slice(0, 200));
  let body = '';
  try { body = await page.evaluate(() => document.body.innerText.slice(0, 400)); } catch (e) {}
  console.log('页面文本片段:', body.replace(/\n/g, ' | ').slice(0, 300));
  const rejected = body.includes('当前地址暂不支持') || body.includes('不支持此登录');
  console.log('是否被拒(暂不支持登录):', rejected);
}

console.log('=== 云/OAuth 请求 ===');
extReqs.forEach((u) => console.log(' ', u.slice(0, 220)));
console.log('=== 页面错误 ===');
errs.forEach((e) => console.log(' ', e.slice(0, 160)));
await browser.close();
