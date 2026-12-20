/** 发布后线上验证（网页版 3.0.0 / 内核 1.18.2）：主站版本、分享范围二选一、下载包哈希、随身版下线 */
import puppeteer from 'puppeteer-core';
import crypto from 'node:crypto';
import fs from 'node:fs';

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const ROOT = 'E:/Downloads/SKILL技能/legal-calculator';
const browser = await puppeteer.launch({ executablePath: EDGE, headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const out = [];
async function page(url, width = 390, height = 844) {
  const p = await browser.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  await p.setViewport({ width, height, deviceScaleFactor: 1 });
  await p.setUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Mobile/15E148 Safari/604.1');
  await p.goto(url, { waitUntil: 'networkidle2', timeout: 45000 });
  await new Promise((r) => setTimeout(r, 800));
  return { p, errs };
}

// 1) 主站：版本号 3.0.0 / 内核 1.18.2 + H5 架构 + tab 顺序
{
  const { p, errs } = await page('https://legal-calculator-suite.app.workbuddy.host/?sharecode=H7T3ASDJM6');
  const r = await p.evaluate(() => {
    const txt = document.body.innerText;
    return {
      title: document.title,
      hasWeb300: txt.includes('3.0.0'),
      hasKernel182: txt.includes('1.18.2'),
      shell: !!document.querySelector('.app-shell'),
      tabs: Array.from(document.querySelectorAll('.tabbar .tab')).map((b) => b.textContent.trim()),
      overflow: document.documentElement.scrollWidth - window.innerWidth,
    };
  });
  // 进「关于」看分享范围 chip（二选一，无随身版）
  await p.evaluate(() => {
    const more = Array.from(document.querySelectorAll('.more-btn'))[0];
    more?.click();
  });
  await new Promise((res) => setTimeout(res, 200));
  await p.evaluate(() => {
    const b = Array.from(document.querySelectorAll('.more-menu button')).find((x) => x.textContent.includes('关于'));
    b?.click();
  });
  await new Promise((res) => setTimeout(res, 300));
  const share = await p.evaluate(() => {
    const chips = Array.from(document.querySelectorAll('.share-scope-row .share-chip')).map((b) => b.textContent.trim());
    return { chips, hasMobile: chips.some((c) => c.includes('随身版')) };
  });
  out.push({ site: '主站', ...r, shareChips: share.chips, hasMobileChip: share.hasMobile, errors: errs });
  await p.close();
}

// 2) 绕缓存参数 &v=3.0.0
{
  const { p, errs } = await page('https://legal-calculator-suite.app.workbuddy.host/?sharecode=H7T3ASDJM6&v=3.0.0');
  const r = await p.evaluate(() => ({ shell: !!document.querySelector('.app-shell'), hasWeb300: document.body.innerText.includes('3.0.0') }));
  out.push({ site: '主站绕缓存', ...r, errors: errs });
  await p.close();
}

// 3) 随身版已下线（404）
{
  const resp = await fetch('https://legal-calc-mobile.app.workbuddy.host/?sharecode=XRDPVSG335', { headers: { 'User-Agent': 'Mozilla/5.0' } });
  out.push({ site: '随身版', status: resp.status, offline: resp.status === 404 });
}

// 4) 下载站三包哈希
{
  const base = 'https://legal-calc-skill.app.workbuddy.host/';
  const files = [
    ['legal-calculator-suite.skill', 'ff6206350b895446b2a1e474dd863ceef531db0fc5bcbe36bdf871661977fe7a'],
    ['legal-calculator-suite.zip', 'ff6206350b895446b2a1e474dd863ceef531db0fc5bcbe36bdf871661977fe7a'],
    ['legal-calculator-suite-universal.zip', '1b2dcee96497ef94ccea5e74e7f28231b92a0592f2004b9d17805918d7240869'],
  ];
  for (const [name, sha] of files) {
    const resp = await fetch(`${base}downloads/${name}?sharecode=QMU2663FUP`, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0 Safari/537.36', Referer: `${base}?sharecode=QMU2663FUP` },
    });
    const remote = crypto.createHash('sha256').update(Buffer.from(await resp.arrayBuffer())).digest('hex');
    out.push({ site: '下载站', file: name, status: resp.status, bytes: remote ? resp.headers.get('content-length') : 0, match: remote === sha });
  }
}

await browser.close();
console.log(JSON.stringify(out, null, 2));
const realErrors = (errs) => (errs || []).filter((e) => !/favicon|404 \(\)/.test(e));
const fail = out.filter((x) =>
  realErrors(x.errors).length || x.hasWeb300 === false || x.hasKernel182 === false || x.shell === false ||
  x.hasMobileChip === true || x.offline === false || (x.status && x.status !== 200 && x.site === '下载站') || x.match === false
);
console.log(fail.length ? `\n结论：FAIL ${fail.length} 项` : '\n结论：全部 PASS');
process.exit(fail.length ? 1 : 0);
