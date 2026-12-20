/**
 * 朋友圈九宫格推广图生成（1080×1080 × 9 张）
 *
 * 一次性物料工具：8 张卖点图 + 第9张双二维码图（左网页版 / 右技能版）。
 * 改文案只改 CARDS；改二维码目标只改 URLS。自包含：二维码用 qrcode 库内联生成，无外部请求。
 *
 * 用法：node maint/tools/make-grid.mjs
 * 输出：output/朋友圈九宫格_*.png（9 张）+ output/法律计算器大全_二维码_{网页版,技能版}.png
 */
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import QRCode from 'qrcode';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(ROOT, 'output');

const URLS = {
  // 2026-12-21 起不再分随身版：网页版即 H5 手机入口，二维码改指主站固定链接。
  '法律计算器大全_二维码_网页版.png': 'https://legal-calculator-suite.app.workbuddy.host/?sharecode=H7T3ASDJM6',
  // 技能两版统一走下载站固定路径页（HTML 落地页，页内两个按钮指向 downloads/legal-calculator-suite.{skill,zip}）。
  // 路径与域名永久不变，发版只换站点里的文件、二维码不用重做。
  // 勿改回资料库详情页：手机浏览器下只显示「使用小程序打开」，看不到文件也下载不了。
  '法律计算器大全_二维码_技能版.png': 'https://legal-calc-skill.app.workbuddy.host/?sharecode=QMU2663FUP',
  '法律计算器大全_二维码_通用版.png': 'https://legal-calc-skill.app.workbuddy.host/?sharecode=QMU2663FUP',
};

const CARDS = [
  { k:'01', tag:'算不清的痛', title:'诉讼费到底交多少？', desc:'标的额一填，受理费、保全费、执行费立刻出数。', big:'45', unit:'个计算器覆盖 7 大类', icon:'⚖️' },
  { k:'02', tag:'口径有据', title:'每个数字都有出处', desc:'法条依据、效力状态随结果展示，市场调节价如实标注「仅作参照」。', big:'0', unit:'个拍脑袋的数字', icon:'📖' },
  { k:'03', tag:'一键测算', title:'整场诉讼的成本，一次算完', desc:'预设组合好全流程：一审、二审分组列示，两种费用占比一眼看清。', big:'1', unit:'键生成完整测算单', icon:'🧮' },
  { k:'04', tag:'工伤劳动', title:'工伤能赔多少，心中有数', desc:'伤残等级、工亡赔偿、经济补偿金 N / 2N、加班费……逐项精算。', big:'8', unit:'项劳动争议工具', icon:'🛡️' },
  { k:'05', tag:'利息违约金', title:'拖一天，多算一天', desc:'LPR 利息、迟延履行加倍利息、违约金司法调整，按最新口径计算。', big:'7', unit:'项利息与违约金工具', icon:'📈' },
  { k:'06', tag:'报告与导出', title:'算完直接出报告', desc:'结果一键加入报告中心，Word / Excel / PDF / PNG / HTML 等 7 种格式任选。', big:'7', unit:'种导出格式', icon:'📄' },
  { k:'07', tag:'两种用法', title:'随手算，也能深度用', desc:'网页版手机直接开；技能版装进 WorkBuddy，对话里一句话调用。', big:'2', unit:'种模式随心切换', icon:'🔀' },
  { k:'08', tag:'本地运行', title:'数据不出院，算得安心', desc:'技能版本地运行，案件信息不上传；网页版也不留存你的测算数据。', big:'100', unit:'% 本地计算', icon:'🔒' },
];

const CSS = `
*{margin:0;padding:0;box-sizing:border-box}
body{width:1080px;height:1080px;font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;overflow:hidden}
.slide{width:1080px;height:1080px;background:linear-gradient(160deg,#0f766e 0%,#115e59 55%,#134e4a 100%);color:#fff;position:relative;padding:80px 80px 150px;display:flex;flex-direction:column}
.slide::before{content:"";position:absolute;width:520px;height:520px;border:1px solid rgba(212,175,55,.25);border-radius:50%;top:-220px;right:-180px}
.slide::after{content:"";position:absolute;width:320px;height:320px;border:1px solid rgba(255,255,255,.12);border-radius:50%;bottom:-160px;left:-120px}
.k{position:absolute;top:66px;right:80px;font-size:22px;color:rgba(253,230,138,.75);letter-spacing:3px;font-weight:700}
.brand{font-size:22px;letter-spacing:3px;color:#5eead4;font-weight:700;position:relative;z-index:2}
.tag{display:inline-block;align-self:flex-start;margin-top:56px;background:rgba(212,175,55,.18);border:1px solid rgba(212,175,55,.6);color:#5eead4;border-radius:999px;padding:8px 22px;font-size:24px;letter-spacing:2px;position:relative;z-index:2}
.icon{position:absolute;top:250px;right:90px;font-size:150px;opacity:.16;z-index:1}
.title{margin-top:36px;font-size:76px;font-weight:900;line-height:1.28;letter-spacing:1px;position:relative;z-index:2;max-width:820px}
.desc{margin-top:30px;font-size:32px;line-height:1.65;color:#d7f5ef;max-width:790px;position:relative;z-index:2}
.spacer{flex:1;min-height:20px}
.num{display:flex;align-items:baseline;gap:22px;position:relative;z-index:2;margin-bottom:26px}
.num b{font-size:140px;font-weight:900;color:#5eead4;line-height:1}
.num span{font-size:36px;color:#fff;font-weight:700}
.foot{position:absolute;bottom:56px;left:80px;right:80px;display:flex;justify-content:space-between;font-size:20px;color:#ccfbf1;border-top:1px solid rgba(255,255,255,.18);padding-top:22px}
.share{padding:70px 70px 50px}
.sh-title{font-size:68px;font-weight:900;text-align:center;letter-spacing:2px}
.s-title-sub{font-size:26px;color:#d7f5ef;text-align:center;margin-top:18px}
.qrs{display:flex;gap:22px;margin-top:56px}
.qr{flex:1;background:#fff;border-radius:22px;padding:22px 16px;text-align:center;position:relative;z-index:2}
.qr img{width:286px;height:286px;display:block;margin:0 auto}
.qr .lab{margin-top:14px;font-size:26px;font-weight:900;color:#0b3b36}
.qr .sub{margin-top:5px;font-size:16px;color:#4a7a72;line-height:1.45}
.qr .hint{margin-top:8px;font-size:15px;color:#0d9488;font-weight:700}
.s-foot{margin-top:56px;text-align:center;font-size:19px;color:#d7f5ef;line-height:1.8;position:relative;z-index:2}
.s-foot b{color:#5eead4}
`;

function resolveChrome() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) return process.env.CHROME_PATH;
  const pf = process.env.ProgramFiles || 'C://Program Files';
  const pf86 = process.env['ProgramFiles(x86)'] || 'C://Program Files (x86)';
  const candidates = process.platform === 'win32'
    ? [path.join(pf86,'Microsoft/Edge/Application/msedge.exe'), path.join(pf,'Microsoft/Edge/Application/msedge.exe'), path.join(pf,'Google/Chrome/Application/chrome.exe')]
    : ['/usr/bin/chromium','/usr/bin/chromium-browser','/usr/bin/google-chrome'];
  const found = candidates.find((p) => fs.existsSync(p));
  if (!found) throw new Error(`未找到浏览器，请设 CHROME_PATH。已探测：${candidates.join('、')}`);
  return found;
}

// 1. 二维码（内联 data URL，无外部请求）
const qrData = {};
for (const [file, url] of Object.entries(URLS)) {
  const dataUrl = await QRCode.toDataURL(url, {
    errorCorrectionLevel: 'H', margin: 2, width: 636,
    color: { dark: '#0f766e', light: '#ffffff' },
  });
  fs.writeFileSync(path.join(OUT, file), Buffer.from(dataUrl.split(',')[1], 'base64'));
  qrData[file] = dataUrl;
  console.log('二维码', file);
}

// 2. 九宫格渲染
const browser = await puppeteer.launch({ executablePath: resolveChrome(), headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'] });
const page = await browser.newPage();
await page.setViewport({ width: 1080, height: 1080, deviceScaleFactor: 1 });

async function shoot(html, name) {
  await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>${CSS}</style></head><body>${html}</body></html>`, { waitUntil: 'load' });
  await page.screenshot({ path: path.join(OUT, name) });
  console.log('生成', name);
}

for (const c of CARDS) {
  await shoot(`<div class="slide">
    <div class="k">${c.k} / 09</div><div class="brand">法律计算器大全</div>
    <div class="icon">${c.icon}</div><div class="tag">${c.tag}</div>
    <div class="title">${c.title}</div><div class="desc">${c.desc}</div>
    <div class="spacer"></div><div class="num"><b>${c.big}</b><span>${c.unit}</span></div>
    <div class="foot"><span>爱写程序的律师 · 出品</span><span>v3.0.0</span></div>
  </div>`, `朋友圈九宫格_${c.k}_${c.tag}.png`);
}

await shoot(`<div class="slide share">
  <div class="sh-title">三种用法，扫码即开</div>
  <div class="s-title-sub">左网页版随手算 · 中右进同一个下载页，页里选 .skill 或 zip</div>
  <div class="qrs">
    <div class="qr"><img src="${qrData['法律计算器大全_二维码_网页版.png']}"><div class="lab">网页版</div><div class="sub">手机直接打开<br>随手算 · 可分享测算单</div><div class="hint">← 左</div></div>
    <div class="qr"><img src="${qrData['法律计算器大全_二维码_技能版.png']}"><div class="lab">一键导入 .skill</div><div class="sub">扫开选第一个按钮<br>WorkBuddy 直接导入</div><div class="hint">中</div></div>
    <div class="qr"><img src="${qrData['法律计算器大全_二维码_通用版.png']}"><div class="lab">通用版 zip</div><div class="sub">扫开选第二个按钮<br>任意工具可解包</div><div class="hint">右 →</div></div>
  </div>
  <div class="s-foot">网页版：<b>legal-calculator-suite.app.workbuddy.host</b>（H5 手机直接开）<br>技能包：扫码进下载页，微信里先点右上角 <b>··· → 在浏览器打开</b></div>
</div>`, '朋友圈九宫格_09_扫码.png');

await browser.close();
console.log('完成：二维码 3 张 + 九宫格 9 张');
