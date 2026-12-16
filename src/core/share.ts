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
import type { CalcValues } from './types';
import type { QuickFields } from './quickCalc';
import { money } from './format';

/* ───────────────────────── 载荷 ───────────────────────── */

export type SharePayload =
  | { v: 1; kind: 'quick'; templateId: string; fields: QuickFields }
  | { v: 1; kind: 'calc'; calcId: string; values: CalcValues };

const PARAM = 's';

function encodePayload(p: SharePayload): string {
  const bytes = new TextEncoder().encode(JSON.stringify(p));
  let bin = '';
  bytes.forEach((b) => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodePayload(s: string): SharePayload | null {
  try {
    const b64 = s.replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(b64);
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    const p = JSON.parse(new TextDecoder().decode(bytes)) as SharePayload;
    if (!p || p.v !== 1) return null;
    if (p.kind === 'quick') {
      return typeof p.templateId === 'string' && p.fields && Number(p.fields.amount) > 0 ? p : null;
    }
    if (p.kind === 'calc') {
      return typeof p.calcId === 'string' && p.values && typeof p.values === 'object' ? p : null;
    }
    return null;
  } catch {
    return null;
  }
}

/** 生成带数据的可还原链接；保留地址栏原有参数（尤其 sharecode） */
export function buildShareUrl(p: SharePayload): string {
  const u = new URL(window.location.href);
  u.searchParams.set(PARAM, encodePayload(p));
  return u.toString();
}

/** 读取并校验地址栏载荷；非法载荷当没有处理，不抛错吓人 */
export function readSharePayload(): SharePayload | null {
  const s = new URLSearchParams(window.location.search).get(PARAM);
  return s ? decodePayload(s) : null;
}

/** 读完即从地址栏清掉载荷，保留 sharecode 等其他参数 */
export function clearShareParam(): void {
  const u = new URL(window.location.href);
  if (!u.searchParams.has(PARAM)) return;
  u.searchParams.delete(PARAM);
  window.history.replaceState(null, '', u.toString());
}

/**
 * 启动时取一次载荷并立刻从地址栏清掉。
 * 为什么放在模块级缓存：React StrictMode 会双调用初始化函数，若在组件里
 * 「读 + 清」，第二次就读不到了；模块只求值一次，两个入口页共用同一份快照。
 */
let bootSnapshot: { read: boolean; payload: SharePayload | null } = { read: false, payload: null };
export function takeSharePayload(): SharePayload | null {
  if (!bootSnapshot.read) {
    bootSnapshot.read = true;
    if (typeof window !== 'undefined') {
      bootSnapshot.payload = readSharePayload();
      clearShareParam();
    }
  }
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

/** 纯文本：直接可粘进微信 / 备忘录，链接放最后一行 */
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
  out.push('', `测算链接：${url}`);
  return out.join('\n');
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
    <div style="${st({ marginTop: '22px', paddingTop: '10px', borderTop: `1px dashed ${C.border}`, fontSize: '10.5px', color: C.text3, display: 'flex', justifyContent: 'space-between' })}">
      <span>法律计算器大全 · 测算结果</span><span>${new Date().toLocaleDateString('zh-CN')}</span>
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
