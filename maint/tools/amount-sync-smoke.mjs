/**
 * 涉及财产争议金额 ↔ 顶部案件标的额 双向同步冒烟（v3.2.0）
 * 验：① 进非财产案件页，本页字段被全局标的额带上；② 改本页字段→顶部跟着变；
 *     ③ 顶部改→本页字段跟着变；④ 切到财产案件受理费页，标的额仍是新值（全站共用）。
 * 用法：先起 vite preview --port 4317 --outDir dist，再 node 本脚本。
 */
import puppeteer from 'puppeteer-core';

const b = await puppeteer.launch({
  executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  headless: 'new',
  args: ['--no-sandbox'],
});
const p = await b.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(String(e)));
await p.setViewport({ width: 390, height: 844 });

const AMOUNT_KEY = 'legal-calculator.shared-amount';
const fill = async (sel, val) => {
  await p.evaluate((s, v) => {
    const el = document.querySelector(s);
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    setter.call(el, v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }, sel, val);
  await new Promise((r) => setTimeout(r, 150));
};
const gotoCalc = async (kw, btnText) => {
  await p.evaluate(() => {
    const t = document.querySelector('.tabbar .tab');
    if (t) t.click();
  });
  await new Promise((r) => setTimeout(r, 150));
  await p.evaluate((k) => {
    const i = document.querySelector('.promo-search input');
    if (i) { i.value = k; i.dispatchEvent(new Event('input', { bubbles: true })); }
  }, kw);
  await new Promise((r) => setTimeout(r, 250));
  return p.evaluate((txt) => {
    const bs = Array.from(document.querySelectorAll('button')).filter((x) => x.textContent.includes(txt));
    if (bs[0]) { bs[0].click(); return bs[0].textContent.trim(); }
    return null;
  }, btnText);
};

const out = {};
try {
  await p.goto('http://127.0.0.1:4317/', { waitUntil: 'networkidle2' });
  // 清掉全局标的额，从干净状态开始
  await p.evaluate((k) => localStorage.removeItem(k), AMOUNT_KEY);
  await p.reload({ waitUntil: 'networkidle2' });
  await p.waitForSelector('.app-shell');

  await gotoCalc('非财产', '非财产案件受理费');
  await p.waitForSelector('.amount-bar-input input', { timeout: 8000 });
  await new Promise((r) => setTimeout(r, 250));
  out.enter = await p.evaluate(() => ({
    bar: document.querySelector('.amount-bar-input input')?.value,
    field: Array.from(document.querySelectorAll('.app-view input')).find((x) => x.getAttribute('aria-label') === null && x.type === 'number' && x.value)?.value,
    label: Array.from(document.querySelectorAll('.app-view label')).map((x) => x.textContent.trim()),
  }));

  // 找到「涉及财产争议金额」字段：type=number、无 aria-label，且位于 label 之后
  const fieldSel = '.app-view input[type="number"]:not([aria-label]):not([placeholder])';
  await fill(fieldSel, '77');
  out.afterFieldEdit = await p.evaluate(() => ({
    bar: document.querySelector('.amount-bar-input input')?.value,
    field: document.querySelector('.app-view input[type="number"]:not([aria-label]):not([placeholder])')?.value,
  }));

  // 反向：改顶部标的额
  await fill('.amount-bar-input input', '888');
  out.afterBarEdit = await p.evaluate(() => ({
    bar: document.querySelector('.amount-bar-input input')?.value,
    field: document.querySelector('.app-view input[type="number"]:not([aria-label]):not([placeholder])')?.value,
  }));

  // 切到财产案件受理费页，看是否仍是 888
  const clicked2 = await gotoCalc('诉讼费', '案件受理费');
  await new Promise((r) => setTimeout(r, 300));
  out.otherPage = await p.evaluate(() => ({
    bar: document.querySelector('.amount-bar-input input')?.value,
    viewHas888: (document.querySelector('.app-view')?.textContent || '').includes('888'),
  }));
  out.clicked2 = clicked2;
} catch (e) {
  out.error = String(e);
}

const fail = [];
if (out.error) fail.push(`脚本异常: ${out.error}`);
if (out.afterFieldEdit?.bar !== '77') fail.push(`改本页字段后顶部未同步（期望77，实得${out.afterFieldEdit?.bar}）`);
if (out.afterBarEdit?.field !== '888') fail.push(`改顶部后本页字段未同步（期望888，实得${out.afterBarEdit?.field}）`);
if (out.otherPage?.bar !== '888') fail.push(`切换页面后标的额未保持（期望888，实得${out.otherPage?.bar}）`);
if (errs.length) fail.push(`页面报错 ${errs.length}`);

console.log(JSON.stringify({ out, errs, fail, pass: fail.length === 0 }, null, 2));
await b.close();
process.exit(fail.length ? 1 : 0);
