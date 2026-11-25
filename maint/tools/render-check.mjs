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

/* 窄屏回归：≤1000px 单列时结果面板被排到表单之后，必须有就地结果条跟着输入更新。
 * 这是用户实际报过的坑（「输入标的额后没有任何同步反映」），列为固定检查项。 */
let narrow = '未执行';
try {
  const p2 = await browser.newPage();
  await p2.setViewport({ width: 850, height: 900, deviceScaleFactor: 1 });
  const errs2 = [];
  p2.on('pageerror', (e) => errs2.push(e.message));
  await p2.goto('file://' + html, { waitUntil: 'load' });
  /* 主金额跨计算器复用（localStorage）会污染本用例的初值，先清干净再重载 */
  await p2.evaluate(() => { try { localStorage.clear(); } catch { /* 隐私模式忽略 */ } });
  await p2.reload({ waitUntil: 'load' });
  await p2.waitForSelector('.cat-card');
  await p2.evaluate(() => {
    [...document.querySelectorAll('.tag-mini')].find((b) => b.textContent.includes('单案件法务成本'))?.click();
  });
  await p2.waitForSelector('.inline-result', { timeout: 10000 });
  const shown = await p2.evaluate(() => {
    const el = document.querySelector('.inline-result');
    return { display: getComputedStyle(el).display, text: el.innerText.replace(/\s+/g, ' ') };
  });
  await p2.evaluate(() => {
    /* 按字段标签定位「争议标的额」，不依赖默认值（主金额会被跨计算器复用而改变初值） */
    const field = [...document.querySelectorAll('.field')].find((f) => f.textContent.includes('争议标的额'));
    const inp = field?.querySelector('input');
    if (!inp) return;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(inp, '500000');
    inp.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await new Promise((r) => setTimeout(r, 600));
  const after = await p2.evaluate(() => document.querySelector('.inline-result')?.innerText.replace(/\s+/g, ' ') ?? '');
  const stickyTop = await p2.evaluate(async () => {
    document.querySelector('.main').scrollTop = 900;
    await new Promise((r) => setTimeout(r, 200));
    return Math.round(document.querySelector('.inline-result').getBoundingClientRect().top);
  });
  const ok = shown.display !== 'none' && /182,800\.00/.test(after) && stickyTop >= 0 && stickyTop < 200;
  narrow = ok
    ? `PASS 就地结果条 ${shown.display} / 更新为 182,800.00 / 吸顶 top=${stickyTop}`
    : `FAIL display=${shown.display} after="${after}" top=${stickyTop}`;
  if (errs2.length) narrow += ' | errors: ' + errs2.join('; ');
  await p2.screenshot({ path: out.replace(/\.png$/, '-narrow.png') });
  await p2.close();
} catch (e) {
  narrow = 'FAIL ' + e.message;
}

await browser.close();

console.log(JSON.stringify({ stats, interact, narrow, errors }, null, 2));
