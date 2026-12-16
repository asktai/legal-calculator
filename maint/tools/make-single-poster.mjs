/**
 * 法律计算器大全 · 朋友圈单张推广海报（1080×1080）
 *
 * 风格参照"文档合规审查助手"九宫格：深藏青底、栏目标签、超大黑体标题、
 * 金色大数字、胶囊标签、三码收尾、细线署名——报纸专栏的克制质感。
 * 文案按参考图叙事重写：痛点 → 能力 → 覆盖 → 扫码。
 *
 * 用法：node maint/tools/make-single-poster.mjs
 * 输出：output/法律计算器大全_朋友圈推广海报_墨绿网页风_v1.15.4.png
 */
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(ROOT, 'output');

function resolveChrome() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) return process.env.CHROME_PATH;
  const pf = process.env.ProgramFiles || 'C:\\Program Files';
  const pf86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
  const candidates = process.platform === 'win32'
    ? [path.join(pf86, 'Microsoft/Edge/Application/msedge.exe'), path.join(pf, 'Microsoft/Edge/Application/msedge.exe'), path.join(pf, 'Google/Chrome/Application/chrome.exe')]
    : ['/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome'];
  const found = candidates.find((p) => fs.existsSync(p));
  if (!found) throw new Error('未找到浏览器，请设 CHROME_PATH。已探测：' + candidates.join('、'));
  return found;
}

// 复用 make-grid 已生成的三个二维码
const qr = {};
for (const key of ['网页版', '技能版', '通用版']) {
  const p = path.join(OUT, `法律计算器大全_二维码_${key}.png`);
  qr[key] = 'data:image/png;base64,' + fs.readFileSync(p).toString('base64');
}

const CSS = `
*{margin:0;padding:0;box-sizing:border-box}
body{width:1080px;height:1080px;overflow:hidden;font-family:"PingFang SC","Microsoft YaHei","Hiragino Sans GB",sans-serif}
.poster{width:1080px;height:1080px;background:linear-gradient(160deg,#0f766e 0%,#115e59 55%,#134e4a 100%);color:#ffffff;position:relative;padding:48px 76px 36px;display:flex;flex-direction:column;overflow:hidden}
.poster::before{content:"";position:absolute;width:640px;height:640px;border:1px solid rgba(94,234,212,.22);border-radius:50%;top:-300px;right:-260px}
.poster::after{content:"";position:absolute;width:420px;height:420px;border:1px solid rgba(255,255,255,.12);border-radius:50%;bottom:-240px;left:-160px}
.top{display:flex;justify-content:space-between;align-items:center;position:relative;z-index:2}
.kicker{font-size:23px;letter-spacing:4px;color:#5eead4;font-weight:700}
.page{font-size:19px;letter-spacing:2px;color:#ccfbf1}
.rule{width:92px;height:4px;background:#5eead4;margin-top:26px;position:relative;z-index:2}
.title{margin-top:22px;font-size:72px;font-weight:900;line-height:1.22;letter-spacing:2px;position:relative;z-index:2}
.title em{font-style:normal;color:#ffffff}
.lead{margin-top:20px;font-size:27px;line-height:1.6;color:#d7f5ef;position:relative;z-index:2;max-width:900px}
.lead b{color:#ffffff;font-weight:700}
.nums{display:flex;align-items:flex-start;gap:0;margin-top:22px;position:relative;z-index:2}
.num{flex:1;border-right:1px solid rgba(255,255,255,.25);padding-left:6px}
.num:first-child{padding-left:0}
.num:last-child{border-right:none}
.num .v{font-size:78px;font-weight:900;color:#5eead4;line-height:1;letter-spacing:-2px}
.num .u{font-size:23px;color:#ffffff;font-weight:700;margin-top:8px}
.quote{margin-top:20px;font-size:23px;line-height:1.5;color:#d7f5ef;position:relative;z-index:2;border-left:3px solid #5eead4;padding-left:20px}
.quote b{color:#5eead4;font-weight:700}
.tags{display:flex;flex-wrap:wrap;gap:10px;margin-top:18px;position:relative;z-index:2}
.tag{font-size:20px;color:#d7f5ef;border:1px solid rgba(94,234,212,.45);border-radius:999px;padding:7px 20px;background:rgba(94,234,212,.10)}
.tag b{color:#5eead4;font-weight:700;margin-left:4px}
.spacer{flex:1;min-height:18px}
.divider{height:1px;background:rgba(255,255,255,.25);position:relative;z-index:2;margin-bottom:18px}
.qrhead{display:flex;justify-content:space-between;align-items:baseline;position:relative;z-index:2;margin-bottom:14px}
.qrhead .h{font-size:27px;font-weight:900;letter-spacing:1px}
.qrhead .s{font-size:19px;color:#ccfbf1}
.qrs{display:flex;gap:20px;position:relative;z-index:2}
.qr{flex:1;background:#fff;border-radius:18px;padding:14px 14px 12px;text-align:center}
.qr img{width:156px;height:156px;display:block;margin:0 auto}
.qr .lab{margin-top:8px;font-size:19px;font-weight:900;color:#0b3b36}
.qr .sub{margin-top:3px;font-size:14px;color:#0f766e;line-height:1.4}
.foot{display:flex;justify-content:space-between;align-items:center;position:relative;z-index:2;margin-top:14px;padding-top:12px;border-top:1px solid rgba(255,255,255,.28)}
.foot .a{font-size:21px;color:#5eead4;font-weight:700}
.foot .b{font-size:18px;color:#ccfbf1;letter-spacing:1px}
`;

const html = `<div class="poster">
  <div class="top"><span class="kicker">诉讼成本 · 逐项精算</span><span class="page">法律计算器大全</span></div>
  <div class="rule"></div>
  <div class="title">打官司之前<br>先把钱算明白</div>
  <div class="lead">标的额一变，<b>诉讼费、保全费、工伤赔偿</b>全跟着变。<br>45 个计算器逐项精算，每个数字都标法条依据。</div>
  <div class="nums">
    <div class="num"><div class="v">45</div><div class="u">个计算器</div></div>
    <div class="num"><div class="v">7</div><div class="u">大类全覆盖</div></div>
    <div class="num"><div class="v">7</div><div class="u">种结果导出</div></div>
  </div>
  <div class="quote">市场调节价如实标「仅作参照」，<b>不拿估算冒充定价</b>。</div>
  <div class="tags">
    <span class="tag">诉讼费</span><span class="tag">保全费</span><span class="tag">工伤赔偿</span>
    <span class="tag">LPR 利息</span><span class="tag">违约金</span><span class="tag">劳动争议</span>
    <span class="tag">时效期限</span><span class="tag">…</span>
  </div>
  <div class="spacer"></div>
  <div class="divider"></div>
  <div class="qrhead"><span class="h">三种用法，扫码即开</span><span class="s">本地运行 · 案件数据不上传</span></div>
  <div class="qrs">
    <div class="qr"><img src="${qr['网页版']}"><div class="lab">网页版</div><div class="sub">手机随手算 · 可分享测算单</div></div>
    <div class="qr"><img src="${qr['技能版']}"><div class="lab">技能版 .skill</div><div class="sub">WorkBuddy 一键导入</div></div>
    <div class="qr"><img src="${qr['通用版']}"><div class="lab">通用版 zip</div><div class="sub">任意工具解包</div></div>
  </div>
  <div class="foot"><span class="a">爱写程序的律师 · 出品</span><span class="b">v1.15.4 · 结果仅供参考</span></div>
</div>`;

const browser = await puppeteer.launch({ executablePath: resolveChrome(), headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
const page = await browser.newPage();
await page.setViewport({ width: 1080, height: 1080, deviceScaleFactor: 1 });
await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>${CSS}</style></head><body>${html}</body></html>`, { waitUntil: 'load' });
const out = path.join(OUT, '法律计算器大全_朋友圈推广海报_墨绿网页风_v1.15.4.png');
await page.screenshot({ path: out });
await browser.close();
console.log('生成', out);
