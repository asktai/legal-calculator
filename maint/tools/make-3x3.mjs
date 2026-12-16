/**
 * 法律计算器大全 · 3×3 九宫格拼图（单张大图，十字深浅交替棋盘布局）
 *
 * 版式参照"文档合规审查助手"九宫格：深底/浅底交替，中心格放二维码。
 * 配色用本技能网页风：深紫渐变 + 浅金/白字；浅底用浅紫白 + 深紫字。
 * 文案按参考图叙事重写：封面→痛点→数字→报告→【中:二维码】→隐私→用法→边界→收尾。
 *
 * 用法：node maint/tools/make-3x3.mjs
 * 输出：output/法律计算器大全_九宫格海报_四主题墨绿_v1.15.4.png（2400×2400）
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

const qr = {};
for (const key of ['网页版', '技能版', '通用版']) {
  const p = path.join(OUT, `法律计算器大全_二维码_${key}.png`);
  qr[key] = 'data:image/png;base64,' + fs.readFileSync(p).toString('base64');
}
// 四主题真机截图（物料展示用，取自产品真实界面）
const th = {};
for (const k of ['teal', 'violet', 'crimson', 'gold']) {
  th[k] = 'data:image/png;base64,' + fs.readFileSync(path.join(OUT, `_theme_${k}_trim.png`)).toString('base64');
}
// 中心格用整张单图海报
const centerPoster = 'data:image/png;base64,' + fs.readFileSync(path.join(OUT, '法律计算器大全_朋友圈推广海报_墨绿网页风_v1.15.4.png')).toString('base64');

const CSS = `
*{margin:0;padding:0;box-sizing:border-box}
body{width:2400px;height:2400px;overflow:hidden;font-family:"PingFang SC","Microsoft YaHei","Hiragino Sans GB",sans-serif;background:#062b28}
.grid{width:2400px;height:2400px;display:grid;grid-template-columns:repeat(3,800px);grid-template-rows:repeat(3,800px)}
.cell{width:800px;height:800px;position:relative;overflow:hidden;padding:58px 58px 48px;display:flex;flex-direction:column}
.dark{background:linear-gradient(160deg,#0f766e 0%,#115e59 55%,#134e4a 100%);color:#ffffff}
.light{background:linear-gradient(160deg,#ffffff 0%,#f7fdfb 60%,#ecfdf5 100%);color:#0b3b36}
.dark::before{content:"";position:absolute;width:420px;height:420px;border:1px solid rgba(94,234,212,.22);border-radius:50%;top:-200px;right:-160px}
.dark::after{content:"";position:absolute;width:280px;height:280px;border:1px solid rgba(255,255,255,.10);border-radius:50%;bottom:-160px;left:-100px}
.light::before{content:"";position:absolute;width:360px;height:360px;border:1px solid rgba(15,118,110,.12);border-radius:50%;top:-170px;right:-140px}
.kicker{font-size:16px;letter-spacing:3px;font-weight:700;position:relative;z-index:2}
.dark .kicker{color:#5eead4}
.light .kicker{color:#0f766e}
.pg{position:absolute;top:56px;right:58px;font-size:13px;letter-spacing:2px;z-index:2;opacity:.7}
.rule{width:64px;height:3px;margin-top:18px;position:relative;z-index:2}
.dark .rule{background:#5eead4}
.light .rule{background:#0f766e}
.title{font-size:52px;font-weight:900;line-height:1.24;letter-spacing:1px;margin-top:22px;position:relative;z-index:2}
.sub{margin-top:16px;font-size:18px;line-height:1.6;position:relative;z-index:2}
.dark .sub{color:#ede9fe}
.light .sub{color:#3f6b64}
.sub b{font-weight:700}
.dark .sub b{color:#5eead4}
.light .sub b{color:#0f766e}
.spacer{flex:1;min-height:8px}
.big{font-size:88px;font-weight:900;line-height:1;letter-spacing:-2px;position:relative;z-index:2}
.dark .big{color:#5eead4}
.light .big{color:#0f766e}
.bigrow{display:flex;gap:0;margin-top:24px;position:relative;z-index:2}
.bigrow>div{flex:1;text-align:center;border-right:1px solid rgba(128,128,128,.3)}
.bigrow>div:last-child{border-right:none}
.bigrow .v{font-size:70px;font-weight:900;line-height:1}
.dark .bigrow .v{color:#5eead4}
.light .bigrow .v{color:#0f766e}
.bigrow .u{font-size:16px;margin-top:10px;opacity:.85}
.cards{margin-top:22px;position:relative;z-index:2;display:flex;flex-direction:column;gap:12px}
.card{background:rgba(255,255,255,.92);border-radius:10px;padding:14px 18px;border-left:5px solid #0d9488}
.light .card{background:#fff;border-color:#0d9488;box-shadow:0 2px 10px rgba(15,118,110,.07)}
.card .ct{font-size:20px;font-weight:800;color:#0b3b36}
.card .cd{font-size:14px;color:#6b7280;margin-top:5px;line-height:1.45}
.punch{margin-top:22px;font-size:22px;font-weight:900;line-height:1.45;position:relative;z-index:2}
.dark .punch{color:#5eead4}
.light .punch{color:#0f766e}
.steps{margin-top:20px;position:relative;z-index:2;display:flex;flex-direction:column;gap:14px}
.step{display:flex;gap:14px;align-items:flex-start}
.step .n{font-size:19px;font-weight:900;min-width:30px}
.dark .step .n{color:#5eead4}
.light .step .n{color:#0f766e}
.step .t{font-size:18px;font-weight:800;line-height:1.35}
.step .d{font-size:14px;line-height:1.5;margin-top:3px;opacity:.8}
.bullets{margin-top:22px;position:relative;z-index:2;display:flex;flex-direction:column;gap:18px}
.bullet .t{font-size:20px;font-weight:800;line-height:1.35}
.bullet .t::before{content:"• ";font-weight:900}
.dark .bullet .t::before{color:#5eead4}
.light .bullet .t::before{color:#0f766e}
.bullet .d{font-size:14px;line-height:1.5;margin-top:5px;opacity:.8}
.tags{display:flex;flex-wrap:wrap;gap:9px;margin-top:18px;position:relative;z-index:2}
.tag{font-size:14px;border-radius:999px;padding:6px 15px;white-space:nowrap}
.dark .tag{border:1px solid rgba(94,234,212,.45);color:#5eead4;background:rgba(94,234,212,.10)}
.light .tag{border:1px solid rgba(15,118,110,.30);color:#0f766e;background:rgba(15,118,110,.06)}
.two{display:flex;gap:16px;margin-top:22px;position:relative;z-index:2;flex:1}
.two>div{flex:1;border-radius:12px;padding:20px 18px}
.dark .two>div{background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.15)}
.light .two>div{background:#fff;border:1px solid rgba(15,118,110,.15);box-shadow:0 2px 10px rgba(15,118,110,.06)}
.two .h{font-size:21px;font-weight:900;line-height:1.3}
.dark .two .h{color:#5eead4}
.light .two .h{color:#0f766e}
.two .l{margin-top:12px;font-size:14px;line-height:1.65;opacity:.85}
.two .l span{display:block;margin-top:6px}
.qrhead{font-size:20px;font-weight:900;line-height:1.4;position:relative;z-index:2}
.qrsub{font-size:14px;line-height:1.5;margin-top:8px;position:relative;z-index:2;opacity:.8}
.qrs{display:flex;gap:12px;margin-top:18px;position:relative;z-index:2}
.qr{flex:1;background:#fff;border-radius:12px;padding:14px 10px 12px;text-align:center}
.qr img{width:150px;height:150px;display:block;margin:0 auto}
.qr .lab{font-size:15px;font-weight:900;color:#0b3b36;margin-top:8px;line-height:1.2}
.qr .sub{font-size:11px;color:#0f766e;margin-top:4px;line-height:1.35}
.sign{margin-top:auto;position:relative;z-index:2;padding-top:16px;border-top:1px solid rgba(128,128,128,.35);display:flex;justify-content:space-between;align-items:center;font-size:13px;opacity:.9}
.dark .sign b{color:#5eead4}
.light .sign b{color:#0f766e}
.themes{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:18px;position:relative;z-index:2;flex:1;align-content:start}
.th{border-radius:10px;overflow:hidden;background:#fff;border:1px solid rgba(15,118,110,.18);box-shadow:0 2px 10px rgba(15,118,110,.08)}
.th img{width:100%;display:block;height:170px;object-fit:cover;object-position:top}
.th .tl{font-size:12px;font-weight:800;color:#0b3b36;padding:6px 8px;display:flex;align-items:center;gap:6px}
.dot{width:11px;height:11px;border-radius:50%;flex-shrink:0;display:inline-block}
.d-teal{background:#0f766e}.d-violet{background:#5b3df5}.d-crimson{background:#b42318}.d-gold{background:#b8934f}
.quote{margin-top:20px;font-size:15px;line-height:1.55;padding:14px 16px;border-radius:10px;position:relative;z-index:2;font-weight:700}
.dark .quote{background:rgba(94,234,212,.14);color:#5eead4}
.light .quote{background:rgba(15,118,110,.09);color:#0f766e}
`;

const cell = (i, body) => {
  const row = Math.floor(i / 3), col = i % 3;
  const tone = (row + col) % 2 === 0 ? 'dark' : 'light';
  return `<div class="cell ${tone}"><span class="pg">${String(i + 1).padStart(2, '0')} / 09</span>${body}</div>`;
};

const kicker = (t) => `<div class="kicker">${t}</div><div class="rule"></div>`;

const cells = [
  // 01 封面（深）
  cell(0, `${kicker('诉讼成本 · 逐项精算')}
    <div class="title">打官司之前<br>先把钱算明白</div>
    <div class="sub">45 个计算器逐项精算，<b>每个数字都标法条依据</b>。<br>不用登录，本地运行，几秒出整张测算单。</div>
    <div class="spacer"></div>
    <div class="tags"><span class="tag">免登录</span><span class="tag">纯本地</span><span class="tag">7 种导出</span></div>
    <div class="sign"><b>法律计算器大全</b><span>v1.15.4</span></div>`),

  // 02 痛点（浅）
  cell(1, `${kicker('为什么必须先算')}
    <div class="title">出事的，<br>总是这几笔</div>
    <div class="cards">
      <div class="card"><div class="ct">诉讼费交多少</div><div class="cd">标的额一变，受理费跟着变，预算跟着翻。</div></div>
      <div class="card"><div class="ct">保全费怎么算</div><div class="cd">按标的额分段累进，超了一档就不是那个数。</div></div>
      <div class="card"><div class="ct">工伤能赔几万</div><div class="cd">伤残等级、本人工资、社平工资，少一项就错。</div></div>
    </div>
    <div class="punch">这些不是小事，<br>是没人一次算清楚。</div>
    <div class="sign"><b>算不清的痛</b><span>01 / 计费</span></div>`),

  // 03 数字（深）
  cell(2, `${kicker('引擎覆盖什么')}
    <div class="title">45 项，<br>一条一条过</div>
    <div class="bigrow">
      <div><div class="v">45</div><div class="u">个计算器</div></div>
      <div><div class="v">7</div><div class="u">大类覆盖</div></div>
      <div><div class="v">7</div><div class="u">种导出格式</div></div>
    </div>
    <div class="sub" style="margin-top:22px">诉讼费 · 工伤赔偿 · LPR 利息 · 违约金<br>劳动争议 · 时效期限 · 法务成本</div>
    <div class="spacer"></div>
    <div class="tags"><span class="tag">逐项有法条</span><span class="tag">效力状态标注</span><span class="tag">市场调节价注明</span></div>
    <div class="sign"><b>每个数字都有出处</b><span>02 / 覆盖</span></div>`),

  // 04 报告（浅）
  cell(3, `${kicker('算完能拿走什么')}
    <div class="title">是一份能<br>交出去的测算单</div>
    <div class="steps">
      <div class="step"><div class="n">01</div><div><div class="t">定位到每项费用</div><div class="d">受理费、保全费、执行费，一审二审分组列示。</div></div></div>
      <div class="step"><div class="n">02</div><div><div class="t">说清怎么算的</div><div class="d">法条依据与效力状态随结果展示，不黑箱。</div></div></div>
      <div class="step"><div class="n">03</div><div><div class="t">两种占比都给</div><div class="d">占总费用、占标的额，成本大头一眼看清。</div></div></div>
      <div class="step"><div class="n">04</div><div><div class="t">能导出、能打印</div><div class="d">Word / Excel / PDF / PNG / HTML 等 7 种格式。</div></div></div>
    </div>
    <div class="sign"><b>报告中心一键归集</b><span>03 / 报告</span></div>`),

  // 05 中心格：用整张紫色单图海报铺满（用户指定）
  `<div class="cell dark"><img src="${centerPoster}" style="position:absolute;inset:0;width:800px;height:800px;z-index:5"></div>`,

  // 06 隐私（浅）
  cell(5, `${kicker('这是很重要的一条')}
    <div class="title">数据不出<br>你的浏览器</div>
    <div class="bullets">
      <div class="bullet"><div class="t">不登录也能用</div><div class="d">打开网页直接算，没有注册，没有账号。</div></div>
      <div class="bullet"><div class="t">正文不上传</div><div class="d">全部在本地计算，浏览器不留存你的测算数据。</div></div>
      <div class="bullet"><div class="t">技能版本地运行</div><div class="d">装进 WorkBuddy 也是本地算，案子信息不出院。</div></div>
    </div>
    <div class="spacer"></div>
    <div class="quote">涉密的件、客户的件，算得安心才是前提。</div>
    <div class="sign"><b>本地计算 · 不上传</b><span>04 / 隐私</span></div>`),

  // 07 两种用法（深）
  cell(6, `${kicker('随手算，也能深度用')}
    <div class="title">两种用法</div>
    <div class="two">
      <div><div class="h">网页版</div><div class="l"><span>手机扫开就用</span><span>标的额一填，费用立出</span><span>测算单发给对方</span><span>不登录、不留存</span></div></div>
      <div><div class="h">装进 WorkBuddy</div><div class="l"><span>对话里一句话调用</span><span>45 个计算器随取随用</span><span>结果一键加入报告</span><span>7 种格式导出</span></div></div>
    </div>
    <div class="sign"><b>挑顺手的那个</b><span>05 / 用法</span></div>`),

  // 08 四主题（浅）—— 新品卖点：一套产品四种皮肤
  cell(7, `${kicker('这次新增：一套四种皮肤')}
    <div class="title" style="font-size:48px">四套主题，随手换</div>
    <div class="sub">右侧边缘「主题」把手点开，四种配色任选，<b>选择记在本机</b>。</div>
    <div class="themes">
      <div class="th"><img src="${th.teal}"><div class="tl"><i class="dot d-teal"></i>墨绿 · 默认</div></div>
      <div class="th"><img src="${th.violet}"><div class="tl"><i class="dot d-violet"></i>紫</div></div>
      <div class="th"><img src="${th.crimson}"><div class="tl"><i class="dot d-crimson"></i>红</div></div>
      <div class="th"><img src="${th.gold}"><div class="tl"><i class="dot d-gold"></i>灰金 · 夜间</div></div>
    </div>
    <div class="sign"><b>四套配色 · 本地记忆 · 默认墨绿</b><span>06 / 主题</span></div>`),

  // 09 收尾（深）
  cell(8, `${kicker('最后再说一遍')}
    <div class="title">打官司的钱，<br>先算再动</div>
    <div class="sub">45 个计算器、7 大类、逐项有出处。<br>网页版随手算，技能版对话调用。</div>
    <div class="spacer"></div>
    <div class="big">45<span style="font-size:20px;font-weight:700;letter-spacing:0"> 个计算器 · 7 大类 · 7 种导出</span></div>
    <div class="sub" style="margin-top:16px">中心格三个码：<br>网页版 · 技能版 .skill · 通用版 zip</div>
    <div class="sign"><b>爱写程序的律师 · 出品</b><span>v1.15.4</span></div>`),
];

const html = `<div class="grid">${cells.join('')}</div>`;
const browser = await puppeteer.launch({ executablePath: resolveChrome(), headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
const page = await browser.newPage();
await page.setViewport({ width: 2400, height: 2400, deviceScaleFactor: 1 });
await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>${CSS}</style></head><body>${html}</body></html>`, { waitUntil: 'load' });
const out = path.join(OUT, '法律计算器大全_九宫格海报_四主题墨绿_v1.15.4.png');
await page.screenshot({ path: out });
await browser.close();
console.log('生成', out);
