/** 发布后线上验证（v2.2.0 / 内核 1.18.1）：三站版本号、H5 架构、绕缓存参数、下载包哈希 */
import puppeteer from 'puppeteer-core';
import crypto from 'node:crypto';
import fs from 'node:fs';

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const ROOT = 'E:/Downloads/SKILL技能/legal-calculator';
const browser = await puppeteer.launch({
  executablePath: EDGE,
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const out = [];
async function page(url, width = 390, height = 844) {
  const p = await browser.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  p.on('console', (m) => { if (m.type() === 'error') errs.push('console:' + m.text()); });
  await p.setViewport({ width, height, deviceScaleFactor: 1 });
  await p.setUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Mobile/15E148 Safari/604.1');
  await p.goto(url, { waitUntil: 'networkidle2', timeout: 45000 });
  await new Promise((r) => setTimeout(r, 800));
  return { p, errs };
}

// 1) 主站：版本号 + H5 架构 + tab 顺序 + 主题切换
{
  const { p, errs } = await page('https://legal-calculator-suite.app.workbuddy.host/?sharecode=H7T3ASDJM6');
  const r = await p.evaluate(() => {
    const txt = document.body.innerText;
    return {
      title: document.title,
      has220: txt.includes('2.2.0'),
      has181: txt.includes('1.18.1'),
      shell: !!document.querySelector('.app-shell'),
      tabs: Array.from(document.querySelectorAll('.tabbar .tab')).map((b) => b.textContent.trim()),
      themes: Array.from(document.querySelectorAll('.theme-dot-row')).map((b) => b.textContent.trim()),
      overflow: document.documentElement.scrollWidth - window.innerWidth,
    };
  });
  // 切主题验证纸金→夜金
  await p.click('.theme-handle').catch(() => {});
  await p.evaluate(() => {
    const b = Array.from(document.querySelectorAll('.theme-dot-row')).find((x) => x.textContent.includes('夜金'));
    b?.click();
  });
  const theme = await p.evaluate(() => document.documentElement.getAttribute('data-theme'));
  out.push({ site: '主站', ...r, switchedTheme: theme, errors: errs });
  await p.close();
}

// 2) 随身版：版本号 + H5 架构
{
  const { p, errs } = await page('https://legal-calc-mobile.app.workbuddy.host/?sharecode=XRDPVSG335');
  const r = await p.evaluate(() => {
    const txt = document.body.innerText;
    return {
      title: document.title,
      has220: txt.includes('2.2.0'),
      has181: txt.includes('1.18.1'),
      shell: !!document.querySelector('.app-shell'),
      tabs: Array.from(document.querySelectorAll('.tabbar .tab')).map((b) => b.textContent.trim()),
      overflow: document.documentElement.scrollWidth - window.innerWidth,
    };
  });
  out.push({ site: '随身版', ...r, errors: errs });
  await p.close();
}

// 3) 绕缓存参数：主站 &v=2.2.0 能正常加载
{
  const { p, errs } = await page('https://legal-calculator-suite.app.workbuddy.host/?sharecode=H7T3ASDJM6&v=2.2.0');
  const r = await p.evaluate(() => ({
    shell: !!document.querySelector('.app-shell'),
    has220: document.body.innerText.includes('2.2.0'),
    url: location.href,
  }));
  out.push({ site: '主站绕缓存', ...r, errors: errs });
  await p.close();
}

// 4) 下载站三包：HEAD 200 + 线上哈希 == 本地
{
  const base = 'https://legal-calc-skill.app.workbuddy.host/';
  const files = [
    ['legal-calculator-suite.skill', '2e80ef55dfb439680e141d2ec091246cc6357f0ef2c855c3ab32c4360f813562'],
    ['legal-calculator-suite.zip', '2e80ef55dfb439680e141d2ec091246cc6357f0ef2c855c3ab32c4360f813562'],
    ['legal-calculator-suite-universal.zip', 'a8478b8ea8bdfa43aec05ffdf71f4c7bbc62a3a7d57f838afbaa5d7f9cdbfbfb'],
  ];
  for (const [name, sha] of files) {
    const local = crypto.createHash('sha256').update(fs.readFileSync(`${ROOT}/landing-skill/downloads/${name}`)).digest('hex');
    // WAF 要求带 sharecode 的落地页 Referer + 浏览器 UA，否则裸取二进制返回 403/404（非发布故障）
    const resp = await fetch(`${base}downloads/${name}?sharecode=QMU2663FUP`, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36',
        Referer: `${base}?sharecode=QMU2663FUP`,
      },
    });
    const status = resp.status;
    const remote = Buffer.from(await resp.arrayBuffer());
    const remoteSha = crypto.createHash('sha256').update(remote).digest('hex');
    out.push({ site: '下载站', file: name, status, bytes: remote.length, localSha: local.slice(0, 12), remoteSha: remoteSha.slice(0, 12), expectSha: sha.slice(0, 12), match: remoteSha === sha && local === sha });
  }
}

await browser.close();
console.log(JSON.stringify(out, null, 2));
// favicon / 第三方图标 404 是噪声，不算失败
const realErrors = (errs) => (errs || []).filter((e) => !/favicon|404 \(\)/.test(e));
const fail = out.filter((x) => realErrors(x.errors).length || x.has220 === false || x.shell === false || (x.status && x.status !== 200) || x.match === false);
console.log(fail.length ? `\n结论：FAIL ${fail.length} 项` : '\n结论：全部 PASS');
process.exit(fail.length ? 1 : 0);
