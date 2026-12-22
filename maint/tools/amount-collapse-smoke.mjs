/**
 * 案件标的额卡片折叠功能冒烟（v3.1.0）
 * 验：默认展开 → 点收起 → 快捷金额/说明隐藏且卡片变矮 → 刷新仍收起（localStorage）→ 点展开恢复。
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

const KEY = 'legal-calculator.amount-bar.collapsed';
const snap = () =>
  p.evaluate(() => {
    const bar = document.querySelector('.amount-bar');
    const presets = document.querySelector('.amount-bar-presets');
    const note = document.querySelector('.amount-bar-note');
    const toggle = document.querySelector('.amount-bar-toggle');
    return {
      exists: !!bar,
      collapsed: !!bar?.classList.contains('collapsed'),
      height: bar ? Math.round(bar.getBoundingClientRect().height) : 0,
      presetsVisible: presets ? getComputedStyle(presets).display !== 'none' : null,
      noteVisible: note ? getComputedStyle(note).display !== 'none' : null,
      toggleText: toggle?.textContent.trim(),
      ariaExpanded: toggle?.getAttribute('aria-expanded'),
    };
  });

const out = {};
try {
  await p.goto('http://127.0.0.1:4317/', { waitUntil: 'networkidle2' });
  await p.evaluate((k) => localStorage.removeItem(k), KEY);
  await p.reload({ waitUntil: 'networkidle2' });
  await p.waitForSelector('.amount-bar', { timeout: 10000 });
  out.initial = await snap();

  await p.click('.amount-bar-toggle');
  await new Promise((r) => setTimeout(r, 150));
  out.afterCollapse = await snap();
  out.storedCollapsed = await p.evaluate((k) => localStorage.getItem(k), KEY);

  await p.reload({ waitUntil: 'networkidle2' });
  await p.waitForSelector('.amount-bar', { timeout: 10000 });
  out.afterReload = await snap();

  await p.click('.amount-bar-toggle');
  await new Promise((r) => setTimeout(r, 150));
  out.afterExpand = await snap();
  out.storedExpanded = await p.evaluate((k) => localStorage.getItem(k), KEY);

  await p.screenshot({ path: 'output/amount-bar-expanded.png' });
  await p.click('.amount-bar-toggle');
  await new Promise((r) => setTimeout(r, 150));
  await p.screenshot({ path: 'output/amount-bar-collapsed.png' });
} catch (e) {
  out.error = String(e);
}

const fail = [];
if (!out.initial?.exists) fail.push('卡片未渲染');
if (out.initial?.collapsed) fail.push('默认不是展开');
if (out.afterCollapse?.collapsed !== true) fail.push('点收起未折叠');
if (out.afterCollapse?.presetsVisible !== false) fail.push('收起后快捷金额仍显示');
if (out.afterCollapse?.noteVisible !== false) fail.push('收起后说明仍显示');
if (out.afterCollapse?.height >= out.initial?.height) fail.push('收起后卡片没变矮');
if (out.storedCollapsed !== '1') fail.push('收起状态未写入localStorage');
if (out.afterReload?.collapsed !== true) fail.push('刷新后未记住收起');
if (out.afterExpand?.collapsed !== false) fail.push('点展开未恢复');
if (out.storedExpanded !== '0') fail.push('展开状态未写入localStorage');
if (errs.length) fail.push(`页面报错 ${errs.length}`);

console.log(JSON.stringify({ out, errs, fail, pass: fail.length === 0 }, null, 2));
await b.close();
process.exit(fail.length ? 1 : 0);
