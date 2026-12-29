/**
 * 分享图画布（2026-12-24，网页版 3.7.0）——复刻目标页三种样式：
 *   1. report 深蓝报告卡：深蓝渐变底＋金线金值，竖版 1080×1440；
 *   2. paper 暖白速查卡：暖纸底＋宋体标题＋纸本内边框，竖版 1080×1440；
 *   3. long 长图清单：暖白到米灰渐变＋编号清单，长图 1080×动态（最小 1920）。
 * 另有带中心「法」字的二维码码卡（矢量绘制、H 级纠错、静区 4 模块）。
 * 所有文字均来自 shareSheetData 组装的数据，不在这里改口径。
 */
import QRCode from 'qrcode';
import type { SheetFigureData, SheetTpl } from './shareSheetData';

const SANS = '"PingFang SC","Noto Sans SC","Noto Sans CJK SC","Microsoft YaHei",system-ui,sans-serif';
const SERIF = '"Songti SC","Noto Serif SC","Noto Serif CJK SC","STSong",serif';

export const POSTER_SPECS: { id: SheetTpl; name: string; thumb: string; thumbCls: string }[] = [
  { id: 'report', name: '深蓝报告卡', thumb: '测算报告卡', thumbCls: 'report' },
  { id: 'paper', name: '暖白速查卡', thumb: '速查 · 纸本', thumbCls: 'paper' },
  { id: 'long', name: '长图清单', thumb: '测算清单', thumbCls: 'long' },
];

export function posterSpec(id: SheetTpl) {
  return POSTER_SPECS.find((p) => p.id === id) ?? POSTER_SPECS[0];
}

/* ───────────────────────── canvas 基础 ───────────────────────── */

function rr(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  g.beginPath();
  g.moveTo(x + rad, y);
  g.arcTo(x + w, y, x + w, y + h, rad);
  g.arcTo(x + w, y + h, x, y + h, rad);
  g.arcTo(x, y + h, x, y, rad);
  g.arcTo(x, y, x + w, y, rad);
  g.closePath();
}

function wrapLines(g: CanvasRenderingContext2D, text: string, maxW: number, maxLines: number): string[] {
  const lines: string[] = [];
  let cur = '';
  for (const ch of String(text ?? '')) {
    if (ch === '\n') { lines.push(cur); cur = ''; if (lines.length >= maxLines) break; continue; }
    if (g.measureText(cur + ch).width > maxW && cur) {
      lines.push(cur);
      cur = ch;
      if (lines.length >= maxLines) break;
    } else cur += ch;
  }
  if (lines.length < maxLines && cur) lines.push(cur);
  return lines;
}

function ellipsis(g: CanvasRenderingContext2D, text: string, maxW: number): string {
  const s = String(text ?? '');
  if (g.measureText(s).width <= maxW) return s;
  let t = s;
  while (t.length > 1 && g.measureText(t + '…').width > maxW) t = t.slice(0, -1);
  return t + '…';
}

function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = () => rej(new Error('图片加载失败'));
    im.src = src;
  });
}

/* ───────────────────────── 矢量二维码（带中心字标） ───────────────────────── */

let qrCache: { url: string; n: number; data: Uint8Array } | null = null;
function qrMatrix(url: string) {
  if (qrCache && qrCache.url === url) return qrCache;
  const qr = QRCode.create(url, { errorCorrectionLevel: 'H' });
  const m = qr.modules as unknown as { size: number; data: Uint8Array };
  qrCache = { url, n: m.size, data: m.data };
  return qrCache;
}

/** 在白底圆角块里画二维码：四模块静区、圆点模块、中心圆形字标 */
export function drawQr(g: CanvasRenderingContext2D, x: number, y: number, size: number, url: string, color = '#0f2740', glyph = '法', radius = 0) {
  /* 内部要切居中/中线来画字标，保存并恢复画布状态，调用方后续的 fillText 布局不受影响 */
  g.save();
  if (radius > 0) {
    rr(g, x, y, size, size, radius);
    g.fillStyle = '#ffffff';
    g.fill();
  } else {
    g.fillStyle = '#ffffff';
    g.fillRect(x, y, size, size);
  }
  const { n, data } = qrMatrix(url);
  const quiet = 4;
  const cell = size / (n + quiet * 2);
  const ox = x + quiet * cell;
  const oy = y + quiet * cell;
  const gs = Math.max(1, cell * 0.9);
  const gr = gs * 0.22;
  g.fillStyle = color;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (!data[r * n + c]) continue;
      rr(g, ox + c * cell + (cell - gs) / 2, oy + r * cell + (cell - gs) / 2, gs, gs, gr);
      g.fill();
    }
  }
  if (glyph) {
    const cx = x + size / 2;
    const cy = y + size / 2;
    const hr = size * 0.115;
    g.beginPath();
    g.arc(cx, cy, hr, 0, Math.PI * 2);
    g.fillStyle = '#ffffff';
    g.fill();
    g.beginPath();
    g.arc(cx, cy, hr * 0.8, 0, Math.PI * 2);
    g.fillStyle = color;
    g.fill();
    g.fillStyle = '#ffffff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const multi = String(glyph).length > 1;
    g.font = `800 ${Math.round(hr * (multi ? 0.9 : 1.05))}px ${SANS}`;
    g.fillText(String(glyph), cx, cy + hr * 0.04);
  }
  g.restore();
}

/** 二维码码卡 PNG（弹层放大、保存用）：白底＋圆角＋二维码＋名称＋链接 */
export async function composeQrSheetPng(d: { url: string; name: string; desc?: string; glyph: string; color?: string; size?: number }): Promise<string> {
  const W = 760;
  const H = 900;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d');
  if (!g) throw new Error('浏览器不支持画布');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, W, H);
  const qrSize = 480;
  const qx = (W - qrSize) / 2;
  const qy = 96;
  drawQr(g, qx, qy, qrSize, d.url, d.color || '#0f2740', d.glyph || '法');
  g.fillStyle = '#0f2740';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `700 40px ${SANS}`;
  g.fillText(ellipsis(g, d.name, W - 120), W / 2, 648);
  g.fillStyle = '#728196';
  g.font = `400 22px ${SANS}`;
  const desc = d.desc || '微信扫一扫 · 或截图后从相册识别';
  g.fillText(ellipsis(g, desc, W - 120), W / 2, 700);
  g.font = `400 20px ${SANS}`;
  const urlLines = wrapLines(g, d.url, W - 140, 2);
  urlLines.forEach((l, i) => g.fillText(l, W / 2, 756 + i * 30));
  return cv.toDataURL('image/png');
}

/* ───────────────────────── 样式一：深蓝报告卡 ───────────────────────── */

async function drawReportCard(d: SheetFigureData): Promise<string> {
  const W = 1080;
  const H = 1440;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d');
  if (!g) throw new Error('浏览器不支持画布');
  const bg = g.createLinearGradient(W, 0, 0, H);
  bg.addColorStop(0, '#14395d');
  bg.addColorStop(1, '#0c2238');
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);

  const pad = 84;
  let y = 92;
  g.textBaseline = 'alphabetic';
  g.textAlign = 'left';

  /* 抬头标签 */
  g.fillStyle = '#e3c07b';
  g.font = `700 26px ${SANS}`;
  g.fillText('法律计算器大全 · 测算报告', pad, y);
  g.fillStyle = 'rgba(227,192,123,.5)';
  g.fillRect(pad, y + 22, W - pad * 2, 2);
  y += 96;

  /* 主标题 */
  g.fillStyle = '#ffffff';
  g.font = `700 62px ${SANS}`;
  const titleLines = wrapLines(g, d.title, W - pad * 2, 2);
  for (const l of titleLines) { g.fillText(l, pad, y); y += 76; }
  y += 8;
  g.fillStyle = 'rgba(214,228,242,.82)';
  g.font = `400 28px ${SANS}`;
  for (const l of wrapLines(g, d.sub, W - pad * 2, 2)) { g.fillText(l, pad, y); y += 42; }
  y += 34;

  /* 明细行 */
  const rows = d.rows.slice(0, 6);
  g.font = `400 30px ${SANS}`;
  for (const r of rows) {
    g.fillStyle = 'rgba(226,236,246,.9)';
    g.fillText(ellipsis(g, r.label, W * 0.56), pad, y);
    g.fillStyle = '#e3c07b';
    g.font = `700 32px ${SANS}`;
    g.textAlign = 'right';
    g.fillText(ellipsis(g, r.value, W * 0.36), W - pad, y);
    g.textAlign = 'left';
    g.font = `400 30px ${SANS}`;
    y += 26;
    g.fillStyle = 'rgba(227,192,123,.18)';
    g.fillRect(pad, y, W - pad * 2, 1);
    y += 50;
  }
  if (d.rows.length > rows.length) {
    g.fillStyle = 'rgba(214,228,242,.6)';
    g.font = `400 24px ${SANS}`;
    g.fillText(`…… 其余 ${d.rows.length - rows.length} 项见导出文件`, pad, y - 6);
    y += 24;
  }

  /* 汇总条：内容再多也不得越过底部二维码区 */
  const boxH = 124;
  const qrSize = 196;
  const footY = H - 100 - qrSize;
  y = Math.min(y + 6, footY - 30 - boxH);
  rr(g, pad, y, W - pad * 2, boxH, 22);
  g.fillStyle = 'rgba(227,192,123,.14)';
  g.fill();
  g.strokeStyle = 'rgba(227,192,123,.45)';
  g.lineWidth = 2;
  g.stroke();
  g.fillStyle = '#e3c07b';
  g.font = `700 26px ${SANS}`;
  g.fillText(d.totalLabel, pad + 34, y + 52);
  g.fillStyle = '#ffffff';
  g.font = `700 38px ${SANS}`;
  g.fillText(ellipsis(g, d.total, W - pad * 2 - 68), pad + 34, y + 98);

  /* 底部二维码区：固定贴底，避免随内容多少上下漂移压住文字 */
  const qx = pad;
  const qy = footY;
  rr(g, qx, qy, qrSize, qrSize, 22);
  g.fillStyle = '#ffffff';
  g.fill();
  drawQr(g, qx, qy, qrSize, d.url, '#0f2740', d.glyph);
  const tx = qx + qrSize + 32;
  g.fillStyle = '#e3c07b';
  g.font = `700 30px ${SANS}`;
  g.fillText('微信扫一扫 · 打开就能用', tx, qy + 62);
  g.fillStyle = 'rgba(214,228,242,.78)';
  g.font = `400 24px ${SANS}`;
  g.fillText(ellipsis(g, d.url, W - pad - tx), tx, qy + 108);
  g.fillStyle = 'rgba(214,228,242,.55)';
  g.font = `400 22px ${SANS}`;
  g.fillText(ellipsis(g, d.disclaimer, W - pad - tx), tx, qy + 152);

  return cv.toDataURL('image/png');
}

/* ───────────────────────── 样式二：暖白速查卡 ───────────────────────── */

async function drawPaperCard(d: SheetFigureData): Promise<string> {
  const W = 1080;
  const H = 1440;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d');
  if (!g) throw new Error('浏览器不支持画布');
  g.fillStyle = '#f6f1e4';
  g.fillRect(0, 0, W, H);
  /* 纸本双线内框 */
  g.strokeStyle = '#d9c9a4';
  g.lineWidth = 3;
  rr(g, 46, 46, W - 92, H - 92, 26);
  g.stroke();
  g.strokeStyle = 'rgba(217,201,164,.55)';
  g.lineWidth = 1.5;
  rr(g, 62, 62, W - 124, H - 124, 20);
  g.stroke();

  const pad = 110;
  let y = 156;
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  g.fillStyle = '#8a6a2e';
  g.font = `700 26px ${SERIF}`;
  g.fillText('速查 · 纸本', pad, y);
  y += 70;
  g.fillStyle = '#3a2c16';
  g.font = `700 58px ${SERIF}`;
  for (const l of wrapLines(g, d.title, W - pad * 2, 2)) { g.fillText(l, pad, y); y += 72; }
  y += 10;
  g.fillStyle = '#6b604c';
  g.font = `400 27px ${SANS}`;
  for (const l of wrapLines(g, d.sub, W - pad * 2, 2)) { g.fillText(l, pad, y); y += 42; }
  y += 26;
  g.fillStyle = '#d9c9a4';
  g.fillRect(pad, y, W - pad * 2, 2);
  y += 82;

  /* 主数字区 */
  g.fillStyle = '#8a6a2e';
  g.font = `700 24px ${SANS}`;
  g.fillText(d.totalLabel, pad, y);
  y += 56;
  g.fillStyle = '#2f2413';
  g.font = `700 46px ${SERIF}`;
  for (const l of wrapLines(g, d.total, W - pad * 2, 2)) { g.fillText(l, pad, y); y += 60; }
  y += 42;

  /* 明细：按底部落款＋二维码区倒推最多能画几行，避免多行时压进底栏 */
  const qrSize = 184;
  const qy = H - 110 - qrSize;
  const rowStep = 70;
  const fitRows = Math.max(1, Math.floor((qy - 30 - y - 22) / rowStep) + 1);
  const rows = d.rows.slice(0, Math.min(7, fitRows));
  g.font = `400 28px ${SANS}`;
  for (const r of rows) {
    g.fillStyle = '#6b604c';
    g.fillText(ellipsis(g, r.label, W * 0.54), pad, y);
    g.fillStyle = '#3a2c16';
    g.font = `700 30px ${SANS}`;
    g.textAlign = 'right';
    g.fillText(ellipsis(g, r.value, W * 0.38), W - pad, y);
    g.textAlign = 'left';
    g.font = `400 28px ${SANS}`;
    y += 22;
    g.fillStyle = 'rgba(217,201,164,.6)';
    g.fillRect(pad, y, W - pad * 2, 1);
    y += 48;
  }

  if (d.rows.length > rows.length) {
    g.fillStyle = '#8b7f68';
    g.font = `400 21px ${SANS}`;
    g.fillText(`…… 其余 ${d.rows.length - rows.length} 项见导出文件`, pad, y + 2);
  }

  /* 底部：左侧落款，右侧二维码 */
  drawQr(g, W - pad - qrSize, qy, qrSize, d.url, '#0f2740', d.glyph);
  g.fillStyle = '#8a6a2e';
  g.font = `700 28px ${SERIF}`;
  g.fillText(d.name, pad, qy + 44);
  g.fillStyle = '#6b604c';
  g.font = `400 22px ${SANS}`;
  g.fillText('微信扫一扫 · 打开就能用', pad, qy + 86);
  g.fillStyle = '#8b7f68';
  g.font = `400 19px ${SANS}`;
  g.fillText(ellipsis(g, d.url, W - pad * 2 - qrSize - 30), pad, qy + 122);
  g.fillText(ellipsis(g, d.disclaimer, W - pad * 2 - qrSize - 30), pad, qy + 154);

  return cv.toDataURL('image/png');
}

/* ───────────────────────── 样式三：长图清单 ───────────────────────── */

async function drawLongCard(d: SheetFigureData): Promise<string> {
  const W = 1080;
  const rows = d.rows.slice(0, 12);
  const more = Math.max(0, d.rows.length - rows.length);
  const rowH = 86;
  const H = Math.max(1920, 700 + rows.length * rowH + (more ? 60 : 0) + 400);
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d');
  if (!g) throw new Error('浏览器不支持画布');
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#fffdf8');
  bg.addColorStop(1, '#ece4d2');
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  g.strokeStyle = '#d9d0be';
  g.lineWidth = 3;
  g.strokeRect(1.5, 1.5, W - 3, H - 3);

  const pad = 86;
  let y = 126;
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  g.fillStyle = '#8a6a2e';
  g.font = `700 26px ${SANS}`;
  g.fillText('测算清单 · 一页看完', pad, y);
  y += 78;
  g.fillStyle = '#233648';
  g.font = `700 56px ${SANS}`;
  for (const l of wrapLines(g, d.title, W - pad * 2, 2)) { g.fillText(l, pad, y); y += 70; }
  y += 8;
  g.fillStyle = '#5f7186';
  g.font = `400 27px ${SANS}`;
  for (const l of wrapLines(g, d.sub, W - pad * 2, 2)) { g.fillText(l, pad, y); y += 42; }
  y += 26;
  g.fillStyle = '#d9d0be';
  g.fillRect(pad, y, W - pad * 2, 2);
  y += 74;

  /* 编号清单 */
  rows.forEach((r, i) => {
    const num = String(i + 1).padStart(2, '0');
    rr(g, pad, y - 44, 48, 48, 14);
    g.fillStyle = 'rgba(179,138,61,.14)';
    g.fill();
    g.fillStyle = '#8a6426';
    g.font = `800 22px ${SANS}`;
    g.textAlign = 'center';
    g.fillText(num, pad + 24, y - 11);
    g.textAlign = 'left';
    g.fillStyle = '#33485f';
    g.font = `700 31px ${SANS}`;
    g.fillText(ellipsis(g, r.label, W * 0.52), pad + 72, y - 10);
    g.fillStyle = '#233648';
    g.font = `700 31px ${SANS}`;
    g.textAlign = 'right';
    g.fillText(ellipsis(g, r.value, W * 0.34), W - pad, y - 10);
    g.textAlign = 'left';
    y += 26;
    g.fillStyle = 'rgba(217,208,190,.7)';
    g.fillRect(pad, y, W - pad * 2, 1);
    y += rowH - 26;
  });
  if (more) {
    g.fillStyle = '#8b7f68';
    g.font = `400 24px ${SANS}`;
    g.fillText(`…… 其余 ${more} 项见导出文件`, pad, y + 4);
    y += 56;
  }

  /* 汇总块 */
  y += 14;
  rr(g, pad, y, W - pad * 2, 108, 22);
  g.fillStyle = '#fffdf8';
  g.fill();
  g.strokeStyle = '#d9c9a4';
  g.lineWidth = 2;
  g.stroke();
  g.fillStyle = '#8a6a2e';
  g.font = `700 24px ${SANS}`;
  g.fillText(d.totalLabel, pad + 34, y + 44);
  g.fillStyle = '#233648';
  g.font = `700 34px ${SANS}`;
  g.fillText(ellipsis(g, d.total, W - pad * 2 - 68), pad + 34, y + 86);
  y += 150;

  /* 底部二维码 */
  const qrSize = 200;
  const qy = Math.min(y, H - 120 - qrSize);
  drawQr(g, pad, qy, qrSize, d.url, '#0f2740', d.glyph);
  const tx = pad + qrSize + 32;
  g.fillStyle = '#233648';
  g.font = `700 30px ${SANS}`;
  g.fillText('微信扫一扫 · 打开就能算', tx, qy + 64);
  g.fillStyle = '#5f7186';
  g.font = `400 23px ${SANS}`;
  g.fillText(ellipsis(g, d.name, W - pad - tx), tx, qy + 108);
  g.fillStyle = '#8b7f68';
  g.font = `400 21px ${SANS}`;
  g.fillText(ellipsis(g, d.url, W - pad - tx), tx, qy + 146);
  g.fillText(ellipsis(g, d.disclaimer, W - pad - tx), tx, qy + 182);

  return cv.toDataURL('image/png');
}

/** 生成三种分享图之一：返回 PNG dataURL */
export async function composeSheetPoster(tpl: SheetTpl, d: SheetFigureData): Promise<string> {
  if (tpl === 'paper') return drawPaperCard(d);
  if (tpl === 'long') return drawLongCard(d);
  return drawReportCard(d);
}

/** 把分享图当图片加载（供预览弹层用，验证可解码） */
export async function loadPosterPreview(dataUrl: string) {
  return loadImg(dataUrl);
}
