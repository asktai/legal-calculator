/**
 * 分享测算单：载荷编解码、分享文案、通用结果卡出图。
 *
 * 设计边界：
 * 1. 链接可还原——载荷里只放「输入」（模板 id + 字段 / 计算器 id + 参数），
 *    不放结果。结果一律由原有 core 重算，避免分享出去的数字与当前规则脱节。
 * 2. 不新增任何费率口径，金额全部来自既有计算器。
 * 3. 载荷放 URL 查询参数 s，不覆盖平台注入的 sharecode；读完后即从地址栏清掉，
 *    免得刷新反复还原、或把旧载荷再编进新链接。
 */
import QRCode from 'qrcode';
import type { CalcOption, CalcValues } from './types';
import type { QuickFields } from './quickCalc';
import { money } from './format';
import { PRODUCT_NAME, VERSION, WEB_VERSION } from './version';

/* ───────────────────────── 载荷 ───────────────────────── */

/** 多方案比对载荷：各方案只带输入，结果照旧由 core 现算 */
export type ShareCompare = { shared: CalcValues; options: CalcOption[] };

export type SharePayload =
  | { v: 1; kind: 'quick'; templateId: string; fields: QuickFields }
  | { v: 1; kind: 'calc'; calcId: string; values: CalcValues; compare?: ShareCompare };

const PARAM = 's';

const b64 = (s: string): string => btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const ub64 = (s: string): string => s.replace(/-/g, '+').replace(/_/g, '/');

function encodePayload(p: SharePayload): string {
  return b64(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(p))));
}

/** 解析载荷 JSON；旧链接没有 compare 字段也照常通过 */
function parsePayload(json: string): SharePayload | null {
  try {
    const p = JSON.parse(json) as SharePayload & { compare?: unknown };
    if (!p || p.v !== 1) return null;
    if (p.kind === 'quick') {
      return typeof p.templateId === 'string' && p.fields && Number(p.fields.amount) > 0 ? p : null;
    }
    if (p.kind === 'calc') {
      if (typeof p.calcId !== 'string' || !p.values || typeof p.values !== 'object') return null;
      const c = p.compare as ShareCompare | undefined;
      const ok = !!c && typeof c.shared === 'object' && !!c.shared && Array.isArray(c.options)
        && c.options.length > 1 && c.options.every((o) => !!o && typeof o.name === 'string' && !!o.values);
      return ok
        ? { v: 1, kind: 'calc', calcId: p.calcId, values: p.values, compare: { shared: c!.shared, options: c!.options } }
        : { v: 1, kind: 'calc', calcId: p.calcId, values: p.values };
    }
    return null;
  } catch {
    return null;
  }
}

const unb64 = (s: string): Uint8Array => Uint8Array.from(atob(ub64(s)), (c) => c.charCodeAt(0));

function decodePayload(s: string): SharePayload | null {
  try {
    return parsePayload(new TextDecoder().decode(unb64(s)));
  } catch {
    return null;
  }
}

/** 载荷大（尤其多方案）时用 deflate-raw 压缩，前缀 z. 区分；压不短就用明文 */
async function packPayload(p: SharePayload): Promise<string> {
  const plain = encodePayload(p);
  try {
    const buf = await new Response(
      new Blob([JSON.stringify(p)]).stream().pipeThrough(new CompressionStream('deflate-raw')),
    ).arrayBuffer();
    const z = 'z.' + b64(String.fromCharCode(...new Uint8Array(buf)));
    return z.length < plain.length ? z : plain;
  } catch {
    return plain;
  }
}

async function unpackPayload(s: string): Promise<SharePayload | null> {
  if (!s.startsWith('z.')) return decodePayload(s);
  try {
    const json = await new Response(
      new Blob([unb64(s.slice(2)).buffer as ArrayBuffer]).stream().pipeThrough(new DecompressionStream('deflate-raw')),
    ).text();
    return parsePayload(json);
  } catch {
    return null;
  }
}

function urlWithPayload(raw: string): string {
  const u = new URL(window.location.href);
  u.searchParams.set(PARAM, raw);
  return u.toString();
}

/** 生成带数据的可还原链接（明文同步版）；ShareBar 随后会换成压缩版 */
export function buildShareUrl(p: SharePayload): string {
  return urlWithPayload(encodePayload(p));
}

/** 压缩版链接：能压短就压，旧链接（明文）照样能读 */
export async function buildShareUrlCompact(p: SharePayload): Promise<string> {
  return urlWithPayload(await packPayload(p));
}

/** 启动快照：入口渲染前 await initSharePayload() 读完载荷（压缩的要异步解压），读完即清地址栏参数 */
let bootSnapshot: { read: boolean; payload: SharePayload | null } = { read: false, payload: null };

export async function initSharePayload(): Promise<void> {
  if (bootSnapshot.read) return;
  bootSnapshot.read = true;
  const s = new URLSearchParams(window.location.search).get(PARAM);
  if (!s) return;
  bootSnapshot.payload = s.startsWith('z.') ? await unpackPayload(s) : decodePayload(s);
  const u = new URL(window.location.href);
  u.searchParams.delete(PARAM);
  window.history.replaceState(null, '', u.toString());
}

/** 取启动时读好的载荷（initSharePayload 已调用） */
export function takeSharePayload(): SharePayload | null {
  return bootSnapshot.payload;
}

/** 还原链接里的案件标的额：一键测算取 fields.amount，计算器取 isCaseAmount 字段；没有则沿用本机值 */
export function bootAmount(p: SharePayload | null, fallback: number | null, findAmount: (calcId: string) => string | null): number | null {
  if (!p) return fallback;
  if (p.kind === 'quick') return Number(p.fields.amount) > 0 ? Number(p.fields.amount) : fallback;
  const key = findAmount(p.calcId);
  if (!key) return fallback;
  const n = Number(p.values[key]);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/* ───────────────────────── 视图模型 ───────────────────────── */

/** 分享出去的「一张单」统一长这样；一键测算和普通计算器都往这里装 */
export interface ShareView {
  title: string;
  /** 项目主题（如「XX 与 XX 买卖合同纠纷」），做抬头；一键测算与计算器共用 */
  subject?: string;
  subtitle?: string;
  /** 基本信息（原告 / 管辖地 / 日期等） */
  meta?: { label: string; value: string }[];
  /**
   * 明细行。pct 是已经排好版的占比文案（如「占总 32.4% · 占标的 6.1%」），
   * 由调用方按口径算好传进来——分享层不碰任何金额口径，只负责排版呈现。
   */
  lines: { label: string; value: string; emphasis?: boolean; pct?: string }[];
  totalLabel?: string;
  total?: string;
  /** 合计行的占比文案 */
  totalPct?: string;
  note?: string;
}

/** 纯文本：直接可粘进微信 / 备忘录，链接放最后；带口径版本、日期与免责声明 */
export function buildShareText(view: ShareView, url: string): string {
  const out: string[] = [`【${view.title}】`];
  // 项目主题是这份单子的识别信息，紧随抬头单列一行；没有则不留空行
  if (view.subject?.trim()) out.push(`项目主题：${view.subject.trim()}`);
  if (view.subtitle) out.push(view.subtitle);
  if (view.meta?.length) out.push('', ...view.meta.filter((m) => m.value && m.value !== '—').map((m) => `${m.label}：${m.value}`));
  const anyPct = view.lines.some((l) => !!l.pct) || !!view.totalPct;
  out.push('', anyPct ? '费用明细（占总费用 / 占标的额）：' : '测算明细：');
  for (const l of view.lines) {
    const pct = l.pct ? `　${l.pct}` : '';
    out.push(`· ${l.label}：${l.value}${pct}`);
  }
  if (view.total) out.push(`★ ${view.totalLabel ?? '合计'}：${view.total}${view.totalPct ? `　${view.totalPct}` : ''}`);
  if (view.note) out.push('', view.note);
  const signer = getShareSigner();
  out.push('', `测算链接：${url}`, '', `—— ${PRODUCT_NAME} · ${shareStamp()}${signer ? ` · 分享人：${signer}` : ''}`, SHARE_DISCLAIMER);
  return out.join('\n');
}

/* ───────────────────────── 法律要素与署名（分享落款） ───────────────────────── */

export const SHARE_DISCLAIMER = '本测算依据现行规定自动生成，仅供参考，不构成法律意见；具体以司法机关认定及最新规定为准。';

const SIGNER_KEY = 'legal-calculator.share-signer';

/** 署名（律所 / 团队 / 经办人）：只存本机，不进分享链接 */
export function getShareSigner(): string {
  try { return localStorage.getItem(SIGNER_KEY)?.trim() ?? ''; } catch { return ''; }
}
export function setShareSigner(v: string): void {
  try { v.trim() ? localStorage.setItem(SIGNER_KEY, v.trim()) : localStorage.removeItem(SIGNER_KEY); } catch { /* 隐私模式静默降级 */ }
}

/** 口径版本 + 生成日期：对外标明测算时点，避免旧口径被当成现行结论引用 */
export function shareStamp(): string {
  return `网页版 V${WEB_VERSION} · 技能内核 V${VERSION} · 测算日期 ${new Date().toLocaleDateString('zh-CN')}`;
}

/* ───────────────────────── 通用结果卡（普通计算器出图） ───────────────────────── */

const esc = (s: unknown): string => String(s ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const st = (o: Record<string, string | number>): string =>
  Object.entries(o).map(([k, v]) => `${k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase())}:${v}`).join(';');

const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif";
const C = {
  text: '#241b3a', text2: '#5c5470', text3: '#8b8499',
  primary: '#5b3df5', soft: '#f2efff', rose: '#a8345b', roseSoft: '#fff1f4',
  border: '#e9e6f0', head: '#faf9fd', white: '#ffffff',
};

/**
 * 通用结果卡 HTML：内联样式，根节点必须是 report-root（composePng 按此取高度）。
 * 一键测算另有更正式的 A4 测算单，本卡只服务普通计算器的单结果。
 */
export function resultCardHtml(view: ShareView): string {
  const metaHtml = (view.meta ?? []).filter((m) => m.value && m.value !== '—').map((m) => `
    <div style="${st({ display: 'flex', gap: '10px', padding: '7px 0', borderBottom: `1px solid ${C.border}`, fontSize: '12px' })}">
      <span style="${st({ color: C.text3, minWidth: '84px' })}">${esc(m.label)}</span>
      <b style="${st({ color: C.text, fontWeight: 600, flex: 1, wordBreak: 'break-word' })}">${esc(m.value)}</b>
    </div>`).join('');

  /* 占比列按需出现：普通计算器没有「占总费用」口径，传了 pct 才显示，避免整列「—」占地方 */
  const hasPct = view.lines.some((l) => !!l.pct) || !!view.totalPct;
  const pctTh = hasPct
    ? `<th style="${st({ textAlign: 'right', padding: '0 10px 8px', fontSize: '10.5px', color: C.text3, borderBottom: `2px solid ${C.primary}` })}">占总费用 / 占标的</th>`
    : '';
  const lineHtml = view.lines.map((l) => `
    <tr>
      <td style="${st({ padding: '9px 10px', borderBottom: `1px solid ${C.border}`, fontSize: '12.5px', color: l.emphasis ? C.rose : C.text, fontWeight: l.emphasis ? 700 : 400, lineHeight: '1.55' })}">${esc(l.label)}</td>
      <td style="${st({ padding: '9px 10px', borderBottom: `1px solid ${C.border}`, fontSize: '12.5px', color: l.emphasis ? C.rose : C.text, fontWeight: 600, textAlign: 'right', whiteSpace: 'nowrap' })}">${esc(l.value)}</td>
      ${hasPct ? `<td style="${st({ padding: '9px 10px', borderBottom: `1px solid ${C.border}`, fontSize: '10.5px', color: C.text3, textAlign: 'right', whiteSpace: 'nowrap' })}">${esc(l.pct ?? '—')}</td>` : ''}
    </tr>`).join('');

  const totalHtml = view.total ? `
    <div style="${st({ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginTop: '14px', padding: '13px 14px', background: C.roseSoft, border: `1px solid #f3c8d4`, borderRadius: '8px' })}">
      <b style="${st({ fontSize: '13px', color: C.rose })}">${esc(view.totalLabel ?? '合计')}</b>
      <b style="${st({ fontSize: '19px', color: C.rose })}">${esc(view.total)}</b>
    </div>` : '';

  const noteHtml = view.note ? `
    <div style="${st({ marginTop: '14px', padding: '10px 12px', background: C.head, border: `1px solid ${C.border}`, borderRadius: '7px', fontSize: '11px', color: C.text2, lineHeight: '1.7' })}">${esc(view.note)}</div>` : '';

  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>
    *{box-sizing:border-box}body{margin:0;font-family:${FONT};color:${C.text};background:${C.white}}
  </style></head><body>
  <div id="report-root" style="${st({ width: '900px', background: C.white, padding: '34px 40px 40px' })}">
    <div style="${st({ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px' })}">
      <span style="${st({ display: 'inline-block', width: '6px', height: '22px', background: C.primary, borderRadius: '3px' })}"></span>
      <b style="${st({ fontSize: '21px', color: C.text })}">${esc(view.title)}</b>
    </div>
    ${view.subject?.trim() ? `<div style="${st({ margin: '2px 0 0 16px', padding: '6px 12px', background: C.roseSoft, border: `1px solid #f3c8d4`, borderRadius: '6px', fontSize: '13px', fontWeight: 700, color: C.rose })}">项目主题：${esc(view.subject.trim())}</div>` : ''}
    ${view.subtitle ? `<div style="${st({ fontSize: '12px', color: C.text2, margin: '10px 0 16px 16px' })}">${esc(view.subtitle)}</div>` : ''}
    ${metaHtml ? `<div style="${st({ marginBottom: '16px', padding: '12px 14px', background: C.head, border: `1px solid ${C.border}`, borderRadius: '8px' })}">${metaHtml}</div>` : ''}
    <table style="${st({ width: '100%', borderCollapse: 'collapse' })}">
      <thead><tr>
        <th style="${st({ textAlign: 'left', padding: '0 10px 8px', fontSize: '11px', color: C.text3, borderBottom: `2px solid ${C.primary}` })}">项目</th>
        <th style="${st({ textAlign: 'right', padding: '0 10px 8px', fontSize: '11px', color: C.text3, borderBottom: `2px solid ${C.primary}` })}">金额 / 结果</th>
        ${pctTh}
      </tr></thead>
      <tbody>${lineHtml}</tbody>
    </table>
    ${totalHtml}${noteHtml}
    <div style="${st({ marginTop: '22px', paddingTop: '10px', borderTop: `1px dashed ${C.border}`, fontSize: '10.5px', color: C.text3, lineHeight: '1.7' })}">
      <div style="${st({ display: 'flex', justifyContent: 'space-between', gap: '12px' })}">
        <span>${esc(PRODUCT_NAME)} · 测算结果${getShareSigner() ? ` · 分享人：${esc(getShareSigner())}` : ''}</span>
        <span>${esc(shareStamp())}</span>
      </div>
      <div>${esc(SHARE_DISCLAIMER)}</div>
    </div>
  </div>
  </body></html>`;
}

/* ───────────────────────── 剪贴板 / 系统分享 / 二维码 ───────────────────────── */

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* 权限被拒时退回 execCommand */
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.cssText = 'position:fixed;left:-9999px;top:0;';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export type SystemShareResult = 'shared' | 'cancelled' | 'unsupported';

/** 系统分享：能带文件就带图片，否则带文本＋链接；不支持时交给调用方走文案二维码兜底 */
/** 桌面浏览器即使暴露了 share 接口也常常不弹面板（点了没反应），只有移动端才走系统分享 */
function isShareCapableDevice(): boolean {
  const nav = navigator as Navigator & { userAgentData?: { mobile?: boolean } };
  if (nav.userAgentData && typeof nav.userAgentData.mobile === 'boolean') return nav.userAgentData.mobile;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
}

export async function systemShare(opts: {
  title: string;
  text: string;
  url: string;
  image?: Blob;
  /** 只要图片：不能发文件时直接返回 unsupported，不退化成分享文本/链接 */
  imageOnly?: boolean;
}): Promise<SystemShareResult> {
  if (typeof navigator.share !== 'function' || !isShareCapableDevice()) return 'unsupported';
  /** 桌面浏览器可能暴露 share 但调起后永不 settle，必须超时兜底，不能让用户一直转圈 */
  const settle = (p: Promise<void>): Promise<SystemShareResult> => Promise.race([
    p.then(() => 'shared' as const).catch((e): SystemShareResult =>
      e instanceof DOMException && e.name === 'AbortError' ? 'cancelled' : 'unsupported'),
    new Promise<SystemShareResult>((resolve) => window.setTimeout(() => resolve('unsupported'), 6000)),
  ]);
  try {
    if (opts.image && typeof navigator.canShare === 'function') {
      const file = new File([opts.image], '测算单.png', { type: 'image/png' });
      if (navigator.canShare({ files: [file] })) {
        return await settle(navigator.share({ title: opts.title, text: opts.text, files: [file] }));
      }
    }
    if (opts.imageOnly) return 'unsupported';
    return await settle(navigator.share({ title: opts.title, text: opts.text, url: opts.url }));
  } catch {
    return 'unsupported';
  }
}

/** 二维码内容就是带数据链接；扫码后直接还原测算单 */
export function makeQrCode(url: string): Promise<string> {
  return QRCode.toDataURL(url, {
    width: 560,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: { dark: '#3b2a72', light: '#ffffff' },
  });
}

/** 金额展示统一走 core/format，避免分享出去的数与面板不一致 */
export function fmtMoney(n: number): string {
  return `${money(n)} 元`;
}

/* ───────────────────────── 海报 / 二维码卡片（canvas 直绘，零依赖） ───────────────────────── */

function fitText(g: CanvasRenderingContext2D, s: string, maxW: number): string {
  if (g.measureText(s).width <= maxW) return s;
  let t = s;
  while (t.length > 1 && g.measureText(t + '…').width > maxW) t = t.slice(0, -1);
  return t + '…';
}

export async function composePosterPng(view: ShareView, qr: string): Promise<string> {
  const W = 640, P = 40, M = W - P * 2;
  const img = new Image();
  img.src = qr;
  await img.decode();
  const rows = view.lines.slice(0, 6);
  const more = view.lines.length > 6;
  const H = 470 + (view.total ? 96 : 0) + rows.length * 30 + (more ? 24 : 0);
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d')!;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#5b3df5';
  g.fillRect(0, 0, W, 132);
  g.fillStyle = '#fff';
  g.font = `800 22px ${FONT}`;
  g.fillText(PRODUCT_NAME, P, 56);
  g.font = `12.5px ${FONT}`;
  g.fillStyle = 'rgba(255,255,255,.85)';
  g.fillText(`测算结果分享 · ${shareStamp()}`, P, 86);

  let y = 176;
  g.fillStyle = C.text;
  g.font = `700 24px ${FONT}`;
  g.fillText(fitText(g, view.title, M), P, y);
  y += 34;
  if (view.total) {
    g.fillStyle = C.roseSoft;
    g.fillRect(P, y, M, 76);
    g.fillStyle = C.rose;
    g.font = `600 13px ${FONT}`;
    g.fillText(fitText(g, view.totalLabel ?? '合计', M - 28), P + 14, y + 26);
    g.font = `800 28px ${FONT}`;
    g.fillText(fitText(g, view.total, M - 28), P + 14, y + 60);
    y += 96;
  }
  for (const l of rows) {
    g.textAlign = 'left';
    g.fillStyle = C.text2;
    g.font = `13.5px ${FONT}`;
    g.fillText(fitText(g, l.label.replace(/^　+/, ''), M - 180), P, y);
    g.fillStyle = l.emphasis ? C.rose : C.text;
    g.font = `700 13.5px ${FONT}`;
    g.textAlign = 'right';
    g.fillText(fitText(g, l.value, 170), W - P, y);
    y += 30;
  }
  if (more) {
    g.textAlign = 'left';
    g.fillStyle = C.text3;
    g.font = `12px ${FONT}`;
    g.fillText(`共 ${view.lines.length} 项，扫码看完整明细`, P, y);
    y += 24;
  }

  g.fillStyle = C.head;
  g.fillRect(P, y, M, 188);
  g.drawImage(img, P + 10, y + 10, 168, 168);
  g.textAlign = 'left';
  g.fillStyle = C.text;
  g.font = `700 15px ${FONT}`;
  g.fillText('扫码打开这份测算单', P + 196, y + 84);
  g.fillStyle = C.text2;
  g.font = `12px ${FONT}`;
  g.fillText('链接可还原参数，改数复算', P + 196, y + 112);
  y += 214;

  const signer = getShareSigner();
  g.fillStyle = C.text3;
  g.font = `10.5px ${FONT}`;
  g.fillText(fitText(g, `${shareStamp()}${signer ? ` · 分享人：${signer}` : ''}`, M), P, y);
  y += 16;
  g.fillText(fitText(g, SHARE_DISCLAIMER, M), P, y);
  return cv.toDataURL('image/png');
}
