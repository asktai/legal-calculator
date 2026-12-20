/** H5 统一架构轻量冒烟：主站/随身版 × 手机/桌面，验证顶栏、tab、更多浮层、主题、无溢出 */
import puppeteer from 'puppeteer-core';

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const OUT = 'E:/Downloads/SKILL技能/legal-calculator/output';
const browser = await puppeteer.launch({
  executablePath: EDGE,
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const results = [];
async function check(name, url, width, height, shot) {
  const page = await browser.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  await page.setViewport({ width, height, deviceScaleFactor: 1 });
  await page.goto(url, { waitUntil: 'networkidle2', timeout: 30000 });
  await page.waitForSelector('.app-shell', { timeout: 10000 });
  const r = await page.evaluate(() => {
    const q = (s) => document.querySelector(s);
    const qa = (s) => Array.from(document.querySelectorAll(s));
    const tabbar = q('.tabbar');
    const cs = tabbar ? getComputedStyle(tabbar) : null;
    return {
      topbar: !!q('.topbar'),
      seal: q('.seal')?.textContent,
      tabs: qa('.tabbar .tab').map((b) => b.textContent.trim()),
      tabOn: q('.tabbar .tab.on')?.textContent.trim(),
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      viewHasContent: (q('.app-view')?.textContent || '').length,
      tabbarWidth: Math.round(tabbar?.getBoundingClientRect().width || 0),
      tabbarLeft: Math.round(tabbar?.getBoundingClientRect().left || 0),
      tabbarTop: Math.round(tabbar?.getBoundingClientRect().top || 0),
      gridCols: cs?.gridTemplateColumns || '',
    };
  });
  // 默认主题首页截图
  await page.screenshot({ path: `${OUT}/${shot}` });
  // 点「更多」→ 教程
  await page.click('.tabbar .more-btn');
  const moreOpen = await page.evaluate(() => document.querySelector('.more-menu')?.classList.contains('on'));
  await page.evaluate(() => {
    const b = Array.from(document.querySelectorAll('.more-menu button')).find((x) => x.textContent.includes('教程'));
    b?.click();
  });
  await new Promise((res) => setTimeout(res, 200));
  const teach = await page.evaluate(() => ({
    floatClosed: !document.querySelector('.more-menu')?.classList.contains('on'),
    moreOn: document.querySelector('.tabbar .more-btn')?.classList.contains('on'),
    text: (document.querySelector('.app-view')?.textContent || '').includes('教程'),
  }));
  // 点「问AI」
  await page.evaluate(() => {
    const b = Array.from(document.querySelectorAll('.tabbar .tab')).find((x) => x.textContent.includes('问AI'));
    b?.click();
  });
  await new Promise((res) => setTimeout(res, 200));
  const ai = await page.evaluate(() => ({
    panel: !!document.querySelector('.ai-page'),
    on: document.querySelector('.tabbar .tab.on')?.textContent.trim(),
  }));
  // 主题切到墨竹
  await page.click('.theme-handle');
  await page.evaluate(() => {
    const b = Array.from(document.querySelectorAll('.theme-dot-row')).find((x) => x.textContent.includes('墨竹'));
    b?.click();
  });
  const theme = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
  results.push({ name, ...r, moreOpen, teach, ai, theme, errors: errs });
  await page.close();
}
await check('主站-手机', 'http://127.0.0.1:4317/', 390, 844, 'h5-main-mobile.png');
await check('主站-桌面', 'http://127.0.0.1:4317/', 1440, 900, 'h5-main-desktop.png');
await check('随身版-手机', 'http://127.0.0.1:4318/', 390, 844, 'h5-mobile-mobile.png');
await browser.close();
console.log(JSON.stringify(results, null, 2));
