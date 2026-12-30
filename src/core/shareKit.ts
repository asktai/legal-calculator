/**
 * 分享工具箱（学知薇工坊分享模块）：
 *   1. 四规格分享图：方图 1:1 / 竖图 3:4 / 长图 9:16 / A4 单，同一套内容按规格重排，随当前四主题配色；
 *   2. 独立二维码卡：一码一卡，标题、二维码、域名、署名都在卡上；
 *   3. A4 单页真 PDF：canvas 画 A4 单 → JPEG → 自写单页 PDF（不依赖打印窗口）；
 *   4. 打印 A4：隐藏 iframe 载图打印；
 *   5. 分享历史：本机 localStorage，最多 12 条，可复制链接 / 删单条 / 清空。
 * 二维码一律纯白底黑码、静区 ≥4 模块（在 share.makeQrCode 里统一设置）。
 */
import { PRODUCT_NAME } from './version';

export type FigSpec = 'sq' | 'card' | 'tall' | 'a4';

export const FIG_SPECS: { id: FigSpec; name: string; file: string; w: number; h: number }[] = [
  { id: 'sq', name: '方图 1:1', file: '方图', w: 1080, h: 1080 },
  { id: 'card', name: '竖图 3:4', file: '竖图', w: 1080, h: 1440 },
  { id: 'tall', name: '长图 9:16', file: '长图', w: 1080, h: 1920 },
  { id: 'a4', name: 'A4 单', file: 'A4单', w: 1080, h: 1528 },
];

export function specOf(id: FigSpec) {
  return FIG_SPECS.find((s) => s.id === id) ?? FIG_SPECS[1];
}

/* ───────────────────────── 主题取色（直接读 CSS 变量，四主题自动跟动） ───────────────────────── */

/* 2026-12-31（v3.18.0）全站统一成纯名字：弹层、关于页、分享图都只写「绯笺 / 靛青 / 青竹 / 暮橘」 */
export const THEME_NAMES: Record<string, string> = { teal: '绯笺', violet: '靛青', crimson: '青竹', gold: '暮橘' };

/** 当前是否深色模式（html[data-mode="dark"]，由主题弹层「日（浅色）｜夜（深色）」写） */
export function curMode(): 'light' | 'dark' {
  return typeof document !== 'undefined' && document.documentElement.getAttribute('data-mode') === 'dark' ? 'dark' : 'light';
}

export function curTheme(): string {
  const t = typeof document !== 'undefined' ? document.documentElement.getAttribute('data-theme') || '' : '';
  return THEME_NAMES[t] ? t : 'teal';
}

interface Pal { bg: string; card: string; ink: string; sub: string; mute: string; line: string; accent: string; on: string; rose: string }

function palette(): Pal {
  const cs = typeof document !== 'undefined' ? getComputedStyle(document.documentElement) : null;
  const g = (k: string, fb: string) => (cs ? cs.getPropertyValue(k).trim() : '') || fb;
  return {
    bg: g('--primary-soft', '#ecfdf5'),
    card: g('--surface', '#ffffff'),
    ink: g('--text', '#101828'),
    sub: g('--text-2', '#475467'),
    mute: g('--text-3', '#98a2b3'),
    line: g('--border', '#e4e7ec'),
    accent: g('--primary', '#0f766e'),
    on: g('--on-primary', '#ffffff'),
    rose: g('--rose-ink', '#b84b60'),
  };
}

/* ───────────────────────── canvas 小工具 ───────────────────────── */

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI','PingFang SC','Microsoft YaHei',sans-serif";

function rr(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rad = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x + rad, y);
  g.arcTo(x + w, y, x + w, y + h, rad);
  g.arcTo(x + w, y + h, x, y + h, rad);
  g.arcTo(x, y + h, x, y, rad);
  g.arcTo(x, y, x + w, y, rad);
  g.closePath();
}

function tx(g: CanvasRenderingContext2D, s: string, x: number, y: number, font: string, color: string, align: CanvasTextAlign = 'left') {
  g.font = font;
  g.fillStyle = color;
  g.textAlign = align;
  g.textBaseline = 'alphabetic';
  g.fillText(s, x, y);
}

function fit(g: CanvasRenderingContext2D, s: string, maxW: number): string {
  if (g.measureText(s).width <= maxW) return s;
  let t = s;
  while (t.length > 1 && g.measureText(t + '…').width > maxW) t = t.slice(0, -1);
  return t + '…';
}

/** 先缩字号再截断（标题用，尽量完整显示） */
function fitFont(g: CanvasRenderingContext2D, s: string, weight: number, size: number, maxW: number, color: string, x: number, y: number, align: CanvasTextAlign = 'left') {
  let sz = size;
  const min = Math.max(18, Math.round(size * 0.62));
  g.font = `${weight} ${sz}px ${FONT}`;
  while (sz > min && g.measureText(s).width > maxW) {
    sz -= 1;
    g.font = `${weight} ${sz}px ${FONT}`;
  }
  tx(g, fit(g, s, maxW), x, y, `${weight} ${sz}px ${FONT}`, color, align);
}

function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const im = new Image();
    im.onload = () => resolve(im);
    im.onerror = () => reject(new Error('图片加载失败'));
    im.src = src;
  });
}

/* ───────────────────────── 四规格分享图 ───────────────────────── */

export interface FigureLine { label: string; value: string; emphasis?: boolean }

export interface ShareFigureData {
  banner: string;
  /** 主标题；可用 \n 手动分行 */
  title: string;
  subtitle?: string;
  totalLabel?: string;
  total?: string;
  lines?: FigureLine[];
  points?: string[];
  qr: string;
  qrTitle: string;
  qrSub?: string;
  links?: string[];
  footer: string;
  disclaimer: string;
}

interface Lay {
  W: number; H: number; pad: number; band: number;
  brand: number; bt: number; bs: number; gap: number;
  banner: number; title: number; tlh: number; sub: number; slh: number;
  totalH: number; totalL: number; totalV: number;
  row: number; rf: number; note: number;
  qrBox: number; qrSize: number; qrPad: number; qrTitle: number; qrSub: number;
  link: number; foot: number; maxRows: number; showLinks: boolean;
}

const LAY: Record<FigSpec, Lay> = {
  /* 3.16.0：二维码卡整体缩到约原来四成（用户：占位太大、喧宾夺主）——
     qrBox 300→150、qrSize 236→104，并按新尺寸缩字号与内距；四规格同比例缩。 */
  sq: {
    W: 1080, H: 1080, pad: 60, band: 14, brand: 70, bt: 36, bs: 21, gap: 24,
    banner: 24, title: 52, tlh: 62, sub: 23, slh: 30,
    totalH: 86, totalL: 21, totalV: 38, row: 38, rf: 25, note: 21,
    qrBox: 120, qrSize: 84, qrPad: 14, qrTitle: 22, qrSub: 17,
    link: 20, foot: 20, maxRows: 3, showLinks: false,
  },
  card: {
    W: 1080, H: 1440, pad: 72, band: 16, brand: 86, bt: 42, bs: 24, gap: 32,
    banner: 26, title: 64, tlh: 76, sub: 26, slh: 34,
    totalH: 100, totalL: 24, totalV: 46, row: 46, rf: 29, note: 23,
    qrBox: 150, qrSize: 104, qrPad: 18, qrTitle: 24, qrSub: 18,
    link: 21, foot: 22, maxRows: 7, showLinks: true,
  },
  tall: {
    W: 1080, H: 1920, pad: 84, band: 18, brand: 104, bt: 50, bs: 28, gap: 42,
    banner: 32, title: 82, tlh: 102, sub: 32, slh: 42,
    totalH: 128, totalL: 28, totalV: 60, row: 58, rf: 35, note: 28,
    qrBox: 190, qrSize: 132, qrPad: 22, qrTitle: 28, qrSub: 21,
    link: 26, foot: 25, maxRows: 11, showLinks: true,
  },
  a4: {
    W: 1080, H: 1528, pad: 72, band: 16, brand: 90, bt: 44, bs: 25, gap: 34,
    banner: 28, title: 68, tlh: 82, sub: 27, slh: 36,
    totalH: 108, totalL: 25, totalV: 48, row: 48, rf: 30, note: 24,
    qrBox: 160, qrSize: 110, qrPad: 20, qrTitle: 25, qrSub: 19,
    link: 22, foot: 22, maxRows: 8, showLinks: true,
  },
};

function drawFigure(g: CanvasRenderingContext2D, L: Lay, d: ShareFigureData, qrImg: HTMLImageElement) {
  const { W, H, pad } = L;
  const p = palette();
  const M = W - pad * 2;

  g.fillStyle = p.bg;
  g.fillRect(0, 0, W, H);
  g.fillStyle = p.accent;
  g.fillRect(0, 0, W, L.band);

  /* 品牌行：方形标 + 产品名 + 一句话 */
  let y = pad;
  const logo = L.brand;
  g.fillStyle = p.accent;
  rr(g, pad, y, logo, logo, Math.round(logo * 0.24));
  g.fill();
  tx(g, PRODUCT_NAME.slice(0, 1), pad + logo / 2, y + Math.round(logo * 0.68), `800 ${Math.round(logo * 0.52)}px ${FONT}`, p.on, 'center');
  const tx0 = pad + logo + Math.round(logo * 0.26);
  fitFont(g, PRODUCT_NAME, 800, L.bt, W - pad - tx0, p.ink, tx0, y + Math.round(L.bt * 1.02));
  tx(g, fit(g, '45 个计算器 · 7 大类 · 当场算准', W - pad - tx0), tx0, y + Math.round(logo * 0.92), `400 ${L.bs}px ${FONT}`, p.sub);
  y += logo + L.gap;

  /* 横幅小标 */
  if (d.banner) {
    g.fillStyle = p.accent;
    rr(g, pad, y - Math.round(L.banner * 0.78), Math.max(4, Math.round(L.banner * 0.18)), Math.round(L.banner * 0.92), 3);
    g.fill();
    tx(g, fit(g, d.banner, M - L.banner), pad + Math.round(L.banner * 0.7), y, `700 ${L.banner}px ${FONT}`, p.accent);
    y += L.banner + Math.round(L.banner * 0.55);
  }

  /* 主标题（支持 \n 分行）、副标 */
  for (const ln of d.title.split('\n')) {
    fitFont(g, ln, 800, L.title, M, p.ink, pad, y + Math.round(L.title * 0.9));
    y += L.tlh;
  }
  if (d.subtitle) {
    tx(g, fit(g, d.subtitle, M), pad, y + Math.round(L.sub * 0.95), `400 ${L.sub}px ${FONT}`, p.sub);
    y += L.slh;
  }
  y += Math.round(L.gap * 0.3);

  /* 合计块 */
  if (d.total) {
    g.fillStyle = p.card;
    rr(g, pad, y, M, L.totalH, Math.round(L.totalH * 0.22));
    g.fill();
    g.strokeStyle = p.line;
    g.lineWidth = 2;
    g.stroke();
    tx(g, fit(g, d.totalLabel || '合计', M - 280), pad + 26, y + Math.round(L.totalH * 0.42), `600 ${L.totalL}px ${FONT}`, p.sub);
    tx(g, fit(g, d.total, Math.round(M * 0.46)), W - pad - 26, y + Math.round(L.totalH * 0.68), `800 ${L.totalV}px ${FONT}`, p.accent, 'right');
    y += L.totalH + Math.round(L.gap * 0.35);
  }

  /* 推广卖点 */
  if (d.points?.length) {
    for (const pt of d.points) {
      g.fillStyle = p.accent;
      g.beginPath();
      g.arc(pad + Math.round(L.rf * 0.34), y + Math.round(L.rf * 0.5), Math.max(3, Math.round(L.rf * 0.16)), 0, Math.PI * 2);
      g.fill();
      tx(g, fit(g, pt, M - Math.round(L.rf * 1.1)), pad + Math.round(L.rf * 1.0), y + Math.round(L.rf * 0.95), `500 ${L.rf}px ${FONT}`, p.ink);
      y += L.row;
    }
  }

  /* 明细行 */
  if (d.lines?.length) {
    const rows = d.lines.slice(0, L.maxRows);
    const valW = Math.round(W * 0.44);
    for (const r of rows) {
      tx(g, fit(g, r.label, M - valW - 24), pad, y + Math.round(L.rf * 0.95), `${r.emphasis ? 700 : 400} ${L.rf}px ${FONT}`, r.emphasis ? p.rose : p.sub);
      fitFont(g, r.value, 700, L.rf, valW, r.emphasis ? p.rose : p.ink, W - pad, y + Math.round(L.rf * 0.95), 'right');
      y += L.row;
    }
    if (d.lines.length > rows.length) {
      tx(g, `共 ${d.lines.length} 项，扫码看完整明细`, pad, y + Math.round(L.note * 0.9), `500 ${L.note}px ${FONT}`, p.mute);
      y += Math.round(L.note * 1.6);
    }
  }

  /* 底部：落款与免责声明贴底，链接在二维码上方 */
  const footH = L.foot * 2 + 8;
  const fy = H - pad - footH + Math.round(L.foot * 0.9);
  tx(g, fit(g, d.footer, M), pad, fy, `400 ${L.foot}px ${FONT}`, p.mute);
  tx(g, fit(g, d.disclaimer, M), pad, fy + L.foot + 8, `400 ${L.foot}px ${FONT}`, p.mute);

  let bottom = H - pad - footH - 10;
  const links = L.showLinks && d.links?.length ? d.links.slice(0, 3) : [];
  if (links.length) {
    const lh = L.link + 8;
    bottom -= links.length * lh;
    links.forEach((ln, i) => tx(g, fit(g, ln, M), pad, bottom + i * lh + Math.round(L.link * 0.9), `400 ${L.link}px ${FONT}`, p.sub));
    bottom -= 8;
  }

  /* 二维码卡（白底黑码 + 静区由二维码图自身带）；上方余白上下分摊，避免全挤在底部 */
  const qTop = y + 14;
  const slack = bottom - qTop - L.qrBox;
  const qy = slack > 0 ? qTop + Math.round(slack * 0.45) : bottom - L.qrBox;
  g.fillStyle = p.card;
  rr(g, pad, qy, M, L.qrBox, Math.round(L.qrBox * 0.09));
  g.fill();
  g.strokeStyle = p.line;
  g.lineWidth = 2;
  g.stroke();
  g.fillStyle = '#ffffff';
  const qx = pad + L.qrPad;
  const qy2 = qy + Math.round((L.qrBox - L.qrSize) / 2);
  g.fillRect(qx, qy2, L.qrSize, L.qrSize);
  g.drawImage(qrImg, qx, qy2, L.qrSize, L.qrSize);
  const textX = qx + L.qrSize + Math.round(L.qrSize * 0.11);
  const textW = W - pad - 24 - textX;
  const cy = qy + L.qrBox / 2;
  tx(g, fit(g, d.qrTitle, textW), textX, cy - Math.round(L.qrSize * 0.03), `700 ${L.qrTitle}px ${FONT}`, p.ink);
  if (d.qrSub) tx(g, fit(g, d.qrSub, textW), textX, cy + Math.round(L.qrSub * 1.2), `400 ${L.qrSub}px ${FONT}`, p.sub);
}

async function figureCanvas(spec: FigSpec, d: ShareFigureData): Promise<HTMLCanvasElement> {
  const L = LAY[spec];
  const qrImg = await loadImg(d.qr);
  const cv = document.createElement('canvas');
  cv.width = L.W;
  cv.height = L.H;
  const g = cv.getContext('2d');
  if (!g) throw new Error('浏览器不支持画布');
  drawFigure(g, L, d, qrImg);
  return cv;
}

export async function composeFigure(spec: FigSpec, d: ShareFigureData): Promise<string> {
  return (await figureCanvas(spec, d)).toDataURL('image/png');
}

/* ───────────────────────── 独立二维码卡 ───────────────────────── */

export interface QrCardData {
  heading: string;
  sub?: string;
  /** 链接原文（卡上只显示域名） */
  url: string;
  qr: string;
  footer: string;
  disclaimer: string;
}

export async function composeQrCard(d: QrCardData): Promise<string> {
  const W = 1080, H = 1350;
  const p = palette();
  const qrImg = await loadImg(d.qr);
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d');
  if (!g) throw new Error('浏览器不支持画布');
  g.fillStyle = p.bg;
  g.fillRect(0, 0, W, H);
  g.fillStyle = p.accent;
  g.fillRect(0, 0, W, 16);

  g.fillStyle = p.accent;
  rr(g, 492, 84, 96, 96, 24);
  g.fill();
  tx(g, PRODUCT_NAME.slice(0, 1), 540, 150, `800 50px ${FONT}`, p.on, 'center');
  tx(g, PRODUCT_NAME, 540, 258, `800 50px ${FONT}`, p.ink, 'center');
  tx(g, '45 个计算器 · 7 大类 · 当场算准', 540, 302, `400 24px ${FONT}`, p.sub, 'center');

  fitFont(g, d.heading, 800, 52, 936, p.ink, 540, 392, 'center');
  if (d.sub) tx(g, fit(g, d.sub, 936), 540, 444, `400 26px ${FONT}`, p.sub, 'center');

  g.fillStyle = p.card;
  rr(g, 120, 486, 840, 660, 36);
  g.fill();
  g.strokeStyle = p.line;
  g.lineWidth = 2;
  g.stroke();
  g.fillStyle = '#ffffff';
  g.fillRect(260, 510, 560, 560);
  g.drawImage(qrImg, 260, 510, 560, 560);
  let host = d.url;
  try { host = new URL(d.url).host; } catch { /* 保持原样 */ }
  tx(g, fit(g, host, 760), 540, 1118, `600 24px ${FONT}`, p.accent, 'center');

  const fy = 1250;
  tx(g, fit(g, d.footer, 936), 540, fy, `400 24px ${FONT}`, p.mute, 'center');
  tx(g, fit(g, d.disclaimer, 936), 540, fy + 34, `400 24px ${FONT}`, p.mute, 'center');
  return cv.toDataURL('image/png');
}

/* ───────────────────────── PDF（自写单页 A4，内嵌 JPEG） ───────────────────────── */

function b64bytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function buildA4Pdf(jpegB64: string): Blob {
  const bytes = b64bytes(jpegB64);
  const parts: Uint8Array[] = [];
  const offs: number[] = [];
  let len = 0;
  const enc = new TextEncoder();
  const put = (x: string | Uint8Array) => {
    const b = typeof x === 'string' ? enc.encode(x) : x;
    parts.push(b);
    len += b.length;
  };
  const obj = (i: number, head: string, stream?: Uint8Array) => {
    offs[i] = len;
    put(`${i} 0 obj\n${head}\n`);
    if (stream) {
      put('stream\n');
      put(stream);
      put('\nendstream\n');
    }
    put('endobj\n');
  };
  put('%PDF-1.4\n');
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  obj(3, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>');
  obj(4, `<< /Type /XObject /Subtype /Image /Width 1080 /Height 1528 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${bytes.length} >>`, bytes);
  const cs = 'q 595.28 0 0 841.89 0 0 cm /Im0 Do Q';
  obj(5, `<< /Length ${cs.length} >>`, enc.encode(cs));
  const xref = len;
  put(`xref\n0 6\n0000000000 65535 f \n`);
  for (let i = 1; i <= 5; i++) put(`${String(offs[i]).padStart(10, '0')} 00000 n \n`);
  put(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts as BlobPart[], { type: 'application/pdf' });
}

/** A4 单页 PDF（不论当前选哪个规格，PDF 都按 A4 单出） */
export async function composeFigurePdf(d: ShareFigureData): Promise<Blob> {
  const cv = await figureCanvas('a4', d);
  const jpg = cv.toDataURL('image/jpeg', 0.92);
  return buildA4Pdf(jpg.slice(jpg.indexOf(',') + 1));
}

/** A4 图打印：隐藏 iframe 载图，@page A4；打印窗口里可选「另存为 PDF」 */
export function printA4Image(dataUrl: string) {
  const f = document.createElement('iframe');
  f.setAttribute('aria-hidden', 'true');
  f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;opacity:0;';
  document.body.appendChild(f);
  const doc = f.contentDocument;
  if (!doc) {
    f.remove();
    throw new Error('打印窗口不可用');
  }
  doc.open();
  doc.write(`<!doctype html><html><head><style>@page{size:A4;margin:0}html,body{margin:0;padding:0}img{display:block;width:210mm;height:297mm}</style></head><body><img src="${dataUrl}" alt=""></body></html>`);
  doc.close();
  const go = () => {
    try {
      f.contentWindow?.focus();
      f.contentWindow?.print();
    } catch { /* 打印被拦时忽略 */ }
    window.setTimeout(() => f.remove(), 60000);
  };
  const im = doc.images && doc.images[0];
  if (im && !im.complete) im.onload = () => window.setTimeout(go, 50);
  else window.setTimeout(go, 80);
}

/* ───────────────────────── 分享历史（本机，最多 12 条） ───────────────────────── */

const HIST_KEY = 'legal-calculator.share-history';
export const SHARE_HIST_MAX = 12;

export interface ShareHistItem {
  t: number;
  label: string;
  detail?: string;
  theme: string;
  url: string;
}

export function loadShareHist(): ShareHistItem[] {
  try {
    const a = JSON.parse(localStorage.getItem(HIST_KEY) || '[]');
    return Array.isArray(a) ? a : [];
  } catch {
    return [];
  }
}

function saveShareHist(a: ShareHistItem[]) {
  try {
    localStorage.setItem(HIST_KEY, JSON.stringify(a));
  } catch {
    /* 隐私模式写不了，忽略 */
  }
}

export function pushShareHist(label: string, detail: string, url: string): void {
  const a = loadShareHist();
  a.unshift({ t: Date.now(), label, detail, theme: (THEME_NAMES[curTheme()] || '') + (curMode() === 'dark' ? '·夜' : ''), url });
  if (a.length > SHARE_HIST_MAX) a.length = SHARE_HIST_MAX;
  saveShareHist(a);
}

export function removeShareHist(i: number): void {
  const a = loadShareHist();
  a.splice(i, 1);
  saveShareHist(a);
}

export function clearShareHist(): void {
  saveShareHist([]);
}

export function histTime(t: number): string {
  const d = new Date(t);
  const p = (n: number) => (n < 10 ? '0' : '') + n;
  return `${d.getMonth() + 1}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** 下载文件名安全化 */
export function safeShareName(s: string): string {
  return s.replace(/[\\/:*?"<>|]/g, '').trim() || '分享';
}
