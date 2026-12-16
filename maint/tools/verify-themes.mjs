/**
 * 真浏览器验证四主题：切换把手四色标、data-theme、localStorage、刷新保持、灰金无白块。
 * 用法：先起本地静态服务（见脚本内 PORT），再 node maint/tools/verify-themes.mjs
 */
import puppeteer from 'puppeteer-core';

const PORT = 8901;
const URL = `http://127.0.0.1:${PORT}/`;
const PF = 'C:/Program Files (x86)';
const exe = PF + '/Microsoft/Edge/Application/msedge.exe';

const browser = await puppeteer.launch({
  executablePath: exe,
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 900 });
const errs = [];
page.on('pageerror', (e) => errs.push(String(e)));
await page.goto(URL, { waitUntil: 'networkidle2', timeout: 30000 });

const getState = () =>
  page.evaluate(() => ({
    theme: document.documentElement.getAttribute('data-theme') || 'teal',
    stored: (() => { try { return localStorage.getItem('lc-theme'); } catch { return null; } })(),
    heroBg: getComputedStyle(document.querySelector('.hero')).backgroundImage,
    bodyBg: getComputedStyle(document.body).backgroundColor,
    primary: getComputedStyle(document.documentElement).getPropertyValue('--primary').trim(),
  }));

// 打开把手
await page.click('.theme-handle');
await new Promise((r) => setTimeout(r, 200));
const dots = await page.$$('.theme-dot-row');
console.log('色标数量:', dots.length);
if (dots.length !== 4) throw new Error('色标不是 4 个');

const results = [];
const names = ['teal', 'violet', 'crimson', 'gold'];
for (let i = 0; i < 4; i++) {
  // 每次先开把手（选完会关闭）
  if (i > 0) { await page.click('.theme-handle'); await new Promise((r) => setTimeout(r, 150)); }
  const cur = await page.$$('.theme-dot-row');
  await cur[i].click();
  await new Promise((r) => setTimeout(r, 250));
  const st = await getState();
  results.push({ expect: names[i], ...st });
  console.log(`[${names[i]}] theme=${st.theme} stored=${st.stored} primary=${st.primary} bodyBg=${st.bodyBg}`);
  console.log(`      heroBg=${st.heroBg.slice(0, 90)}`);
}

// 断言四套切换正确
for (const r of results) {
  if (r.theme !== r.expect) throw new Error(`主题未切换: 期望 ${r.expect} 实得 ${r.theme}`);
  if (r.stored !== r.expect) throw new Error(`localStorage 未写入: ${r.expect}`);
}
// primary 四套应各不相同
const primaries = results.map((r) => r.primary);
if (new Set(primaries).size !== 4) throw new Error('四套 primary 未各不相同: ' + primaries.join(','));
// 灰金夜间 body 应为深灰，不是白
const gold = results[3];
if (gold.bodyBg.includes('255, 255, 255')) throw new Error('灰金夜间 body 仍是白色');

// 刷新保持（当前 gold）
await page.reload({ waitUntil: 'networkidle2' });
const afterReload = await getState();
console.log('刷新后:', afterReload.theme, afterReload.stored);
if (afterReload.theme !== 'gold') throw new Error('刷新后主题未保持 gold');

// 灰金夜间专项：不应有白色背景块（统计可见元素里 background 为纯白的）
const whiteBlocks = await page.evaluate(() => {
  let n = 0;
  document.querySelectorAll('body *').forEach((el) => {
    const bg = getComputedStyle(el).backgroundColor;
    if (bg === 'rgb(255, 255, 255)' && el.getBoundingClientRect().width > 20) n++;
  });
  return n;
});
console.log('灰金夜间纯白背景块数量:', whiteBlocks);
if (whiteBlocks > 0) throw new Error('灰金夜间仍有 ' + whiteBlocks + ' 个白色背景块');

console.log('页面错误:', errs.length ? errs.join(' | ') : '无');
await browser.close();
console.log('✅ 四主题验证全部通过');
