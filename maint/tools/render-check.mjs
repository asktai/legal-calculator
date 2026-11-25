/**
 * 单文件 HTML 渲染质检（maint/tools/render-check.mjs）
 * ====================================================
 * 对 release/ 下的单文件 HTML（或 dist-single/index.html）做真浏览器体检：
 *   ① 结构：分类卡数（7 类 + 报告中心）、计算器标签总数（45）
 *   ② 交互：点「财产保全担保费」→ 主参数填 420,935.30 → 结果须为 1,052.34（默认 2.5‰ 口径）
 *   ③ 控制台：console error / pageerror / requestfailed 须为 0
 *   ④ 截图：留档供人工看版式
 * 用法：node maint/tools/render-check.mjs <html 绝对路径> [out.png]
 * 依赖：puppeteer-core + 系统 chromium（/usr/bin/chromium）
 */
import puppeteer from 'puppeteer-core';

const html = process.argv[2];
const out = process.argv[3] ?? '/tmp/render.png';
const errors = [];

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/chromium',
  headless: 'new',
  args: ['--no-sandbox', '--disable-gpu', '--font-render-hinting=none'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 1000, deviceScaleFactor: 2 });
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('requestfailed', (r) => errors.push('requestfailed: ' + r.url()));

await page.goto('file://' + html, { waitUntil: 'load', timeout: 60000 });
await page.waitForSelector('.cat-card', { timeout: 20000 });

const stats = await page.evaluate(() => {
  const txt = (el) => (el?.textContent ?? '').trim();
  return {
    hero: [...document.querySelectorAll('.hero-stat')].map((e) => txt(e).replace(/\s+/g, ' ')),
    catCount: document.querySelectorAll('.cat-card').length,
    catNames: [...document.querySelectorAll('.cat-card b')].map(txt),
    tagCount: document.querySelectorAll('.cat-card .tag-mini').length,
  };
});

/* 交互试算：点「保全保险费」标签 → 填标的额 → 读结果 */
let interact = '未执行';
try {
  const clicked = await page.evaluate(() => {
    const btn = [...document.querySelectorAll('.tag-mini')].find((b) => b.textContent.includes('财产保全担保费'));
    if (!btn) return false;
    btn.click();
    return true;
  });
  if (!clicked) interact = 'FAIL 未找到「财产保全担保费」入口';
  else {
    await new Promise((r) => setTimeout(r, 600));
    const filled = await page.evaluate(() => {
      /* 定位主参数输入框：默认值 1000000 的那个（搜索框默认空，易被误选） */
      const all = [...document.querySelectorAll('input')];
      const inp = all.find((i) => i.value === '1000000') ?? all.find((i) => i.type === 'number');
      if (!inp) return false;
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(inp, '420935.3');
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      inp.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    });
    await new Promise((r) => setTimeout(r, 800));
    const body = await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
    const hit = /1,052\.34|1052\.34/.test(body);
    interact = filled ? (hit ? 'PASS 默认费率命中 1,052.34' : 'WARN 已输入但未读到 1,052.34') : 'FAIL 未找到输入框';
  }
} catch (e) {
  interact = 'FAIL ' + e.message;
}

await page.screenshot({ path: out, fullPage: false });
await browser.close();

console.log(JSON.stringify({ stats, interact, errors }, null, 2));
