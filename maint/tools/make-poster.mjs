/**
 * 朋友圈海报生成（紫金竖版 1080×1920）
 *
 * 一次性物料工具：把「法律计算器大全」的卖点 + 指向网页版（H5 自适应）的二维码
 * 渲染成竖版 PNG，可直接发朋友圈 / 存相册转发。
 *
 * 设计口径（就地写全）：
 * - 配色沿用手机门面页紫金（#4c1d95→#6d28d9→#8b5cf6 / 金 #d4af37），品牌统一；
 * - 二维码读 output/法律计算器大全_二维码_手机门面页.png，base64 内联，截图无外部请求；
 * - 浏览器路径跨平台探测（同 e2e-web.mjs），换机器不写死单一路径；
 * - 文案为通俗种草调性，场景痛点切入；改文案只改下面 HTML，重跑即可。
 *
 * 用法：node maint/tools/make-poster.mjs
 * 输出：output/法律计算器大全_朋友圈海报_v3.0.0.png
 */
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const QR_FILE = path.join(ROOT, 'output/法律计算器大全_二维码_手机门面页.png');
const OUT = path.join(ROOT, 'output/法律计算器大全_朋友圈海报_v3.0.0.png');

function resolveChrome() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) return process.env.CHROME_PATH;
  const pf = process.env.ProgramFiles || 'C:\\Program Files';
  const pf86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
  const candidates = process.platform === 'win32'
    ? [
        path.join(pf86, 'Microsoft/Edge/Application/msedge.exe'),
        path.join(pf, 'Microsoft/Edge/Application/msedge.exe'),
        path.join(pf, 'Google/Chrome/Application/chrome.exe'),
        path.join(pf86, 'Google/Chrome/Application/chrome.exe'),
      ]
    : ['/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome'];
  const found = candidates.find((p) => fs.existsSync(p));
  if (!found) throw new Error(`未找到浏览器，请设 CHROME_PATH。已探测：${candidates.join('、')}`);
  return found;
}

const qrDataUrl = 'data:image/png;base64,' + fs.readFileSync(QR_FILE).toString('base64');

const html = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><style>
  *{box-sizing:border-box;margin:0;padding:0}
  body{width:1080px;height:1920px;overflow:hidden;font-family:"Microsoft YaHei","PingFang SC",-apple-system,sans-serif;background:#faf8f4;color:#2b2440}
  .poster{width:1080px;height:1920px;display:flex;flex-direction:column;position:relative}

  .hero{height:720px;background:linear-gradient(160deg,#4c1d95 0%,#6d28d9 55%,#8b5cf6 100%);color:#fff;padding:90px 76px 0;position:relative;overflow:hidden}
  .hero::after{content:"";position:absolute;width:520px;height:520px;border-radius:50%;border:2px solid rgba(255,255,255,.08);top:-180px;right:-160px}
  .brand{display:flex;align-items:center;gap:26px}
  .glyph{width:96px;height:96px;flex-shrink:0;display:grid;place-items:center;font-size:52px;background:rgba(255,255,255,.14);border:1px solid rgba(255,255,255,.3);border-radius:24px}
  .brand h1{font-size:60px;font-weight:900;letter-spacing:2px;line-height:1.1}
  .brand .sub{margin-top:10px;font-size:26px;color:#e9d5ff;letter-spacing:3px}
  .tagline{margin-top:64px;font-size:46px;font-weight:800;line-height:1.45;color:#fff;text-shadow:0 3px 12px rgba(0,0,0,.15)}
  .tagline em{font-style:normal;color:#fde68a}
  .hero-desc{margin-top:30px;font-size:30px;line-height:1.7;color:#f3e8ff}

  .body{flex:1;background:#faf8f4;padding:56px 76px 0;display:flex;flex-direction:column}
  .sec-title{font-size:30px;font-weight:800;color:#6d28d9;letter-spacing:2px;display:flex;align-items:center;gap:14px}
  .sec-title::before{content:"";width:8px;height:34px;background:linear-gradient(#8b5cf6,#b8860b);border-radius:4px}
  .pains{margin-top:30px;display:flex;flex-direction:column;gap:18px}
  .pain{background:#fff;border:1px solid #ece7f3;border-radius:20px;padding:24px 28px;display:flex;align-items:center;gap:22px;box-shadow:0 6px 18px rgba(76,29,149,.05)}
  .pain .n{width:52px;height:52px;flex-shrink:0;display:grid;place-items:center;border-radius:14px;background:#f3e8ff;color:#6d28d9;font-size:28px;font-weight:900}
  .pain .q{font-size:29px;font-weight:700;color:#2b2440;line-height:1.4}
  .pain .a{margin-top:6px;font-size:23px;color:#6b6480}

  .stats{margin-top:38px;display:flex;gap:16px}
  .stat{flex:1;background:linear-gradient(160deg,#4c1d95,#7c3aed);border-radius:20px;padding:26px 10px;text-align:center;color:#fff}
  .stat b{display:block;font-size:52px;font-weight:900;color:#fde68a;line-height:1}
  .stat span{display:block;margin-top:12px;font-size:22px;color:#ede9fe}

  .qr-card{margin-top:auto;margin-bottom:24px;background:#fff;border:2px solid #7c3aed;border-radius:26px;padding:32px 36px;display:flex;align-items:center;gap:34px;box-shadow:0 10px 30px rgba(76,29,149,.12)}
  .qr-card img{width:220px;height:220px;flex-shrink:0}
  .qr-info .big{font-size:38px;font-weight:900;color:#4c1d95}
  .qr-info .desc{margin-top:12px;font-size:24px;color:#6b6480;line-height:1.5}
  .qr-info .code{margin-top:16px;display:inline-block;background:#f3e8ff;color:#6d28d9;font-size:22px;font-weight:700;padding:10px 18px;border-radius:12px;letter-spacing:1px}

  .foot{height:150px;background:#4c1d95;color:#e9d5ff;padding:36px 76px;font-size:22px;line-height:1.6}
  .foot .disc{opacity:.85}
  .foot .v{margin-top:10px;color:#fde68a;font-size:20px;letter-spacing:1px}
</style></head><body>
<div class="poster">
  <div class="hero">
    <div class="brand">
      <div class="glyph">⚖️</div>
      <div><h1>法律计算器大全</h1><div class="sub">45 项法律计算 · 手机打开即用</div></div>
    </div>
    <div class="tagline">打官司要花多少钱？<br>填几个数，<em>当场算准</em>。</div>
    <div class="hero-desc">诉讼费 · 利息违约金 · 劳动争议 · 工伤赔偿 · 时效期限……<br>以前翻法条算半天，现在手机点几下就出结果。</div>
  </div>

  <div class="body">
    <div class="sec-title">这些钱，到底怎么算？</div>
    <div class="pains">
      <div class="pain"><div class="n">1</div><div><div class="q">起诉要交多少诉讼费？</div><div class="a">输入标的额，按法定标准自动算，不用查表。</div></div></div>
      <div class="pain"><div class="n">2</div><div><div class="q">对方欠钱，利息和违约金算多少？</div><div class="a">LPR、逾期加倍、司法调整，一键出数。</div></div></div>
      <div class="pain"><div class="n">3</div><div><div class="q">被辞退能拿多少赔偿？</div><div class="a">N / N+1 / 2N、加班费、年休假，逐项算清。</div></div></div>
      <div class="pain"><div class="n">4</div><div><div class="q">工伤能赔多少？</div><div class="a">伤残等级对应赔偿、工亡补助，一目了然。</div></div></div>
    </div>

    <div class="stats">
      <div class="stat"><b>45</b><span>项计算器</span></div>
      <div class="stat"><b>7</b><span>大类场景</span></div>
      <div class="stat"><b>0</b><span>安装 / 免注册</span></div>
    </div>

    <div class="qr-card">
      <img src="${qrDataUrl}" alt="扫码打开">
      <div class="qr-info">
        <div class="big">扫码即用 👉</div>
        <div class="desc">H5 自适应，扫码直接打开<br>收藏到手机，随时算。</div>
        <div class="code">sharecode=H7T3ASDJM6</div>
      </div>
    </div>
  </div>

  <div class="foot">
    <div class="disc">测算结果仅供参考，不构成法律意见。具体金额以法院 / 仲裁机构认定为准。</div>
    <div class="v">法律计算器大全 · V1.15.2 · 作者 胡皓</div>
  </div>
</div>
</body></html>`;

const tmpHtml = path.join(ROOT, 'output/.poster-tmp.html');
fs.writeFileSync(tmpHtml, html, 'utf8');

const browser = await puppeteer.launch({
  executablePath: resolveChrome(),
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
});
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1080, height: 1920, deviceScaleFactor: 1 });
  await page.goto('file:///' + tmpHtml.replace(/\\/g, '/'), { waitUntil: 'load' });
  await page.screenshot({ path: OUT, fullPage: false });
  console.log('海报已生成：' + OUT);
} finally {
  await browser.close();
  fs.rmSync(tmpHtml, { force: true });
}
