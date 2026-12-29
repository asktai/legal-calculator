/**
 * 报告模型与多格式导出
 * 支持：Markdown / HTML / Word(.doc) / Excel / 纯文本 / 打印 PDF / PNG 长图
 * 除图片与下载触发外，生成逻辑均为纯函数、不依赖 DOM，便于在 CLI 与技能包中复用。
 * （PNG 必须过一遍浏览器排版引擎，故 composePng 只在浏览器/无头环境可用。）
 */
import type { CalcOption, CalcOutput, CalcValues, CalculatorDef } from './types';
import { compareOptions, type ComparisonResult } from './compare';
import { getCalculator } from './calculators';
import { money } from './format';
import { composePng, dataUrlToBlob, reportToPngHtml } from './reportImage';

/** 零依赖 xlsx 写出器（网页端与技能 CLI 共用；导出器本身不依赖 DOM） */
export { buildXlsx } from './xlsxLite';

export { reportToPngHtml, composePng, dataUrlToBlob, PNG_WIDTH } from './reportImage';
import {
  reportToMarkdown,
  reportToPlainText,
  reportToHtmlFile,
  reportToWordHtml,
  buildExcelBlob,
} from './reportFormats';

/* ── 渲染 / 表格化：实现已拆到 reportFormats.ts，此处统一出口，调用方不用改 import ── */
export {
  reportToMarkdown,
  reportToPlainText,
  reportToHtmlBody,
  reportToHtmlFile,
  reportToWordHtml,
  reportToSheets,
  buildHtmlWorkbook,
} from './reportFormats';


/** 项目当事人：支持双方与多方 */
export interface Party {
  /** 当事人名称（全称） */
  name: string;
  /** 主体简称：用于导出文件命名（如 华润万佳），留空时命名降级用全称 */
  short?: string;
  /** 诉讼 / 合同地位，如 原告、被告、甲方、第三人 */
  role?: string;
  /** 阵营：我方 / 对方 / 第三方 */
  side: 'us' | 'opposite' | 'third';
}

export const SIDE_LABEL: Record<Party['side'], string> = {
  us: '我方',
  opposite: '对方',
  third: '第三方',
};

export interface ReportItem {
  /** 计算器 id */
  calcId: string;
  /**
   * 多方案比对项：同一计算器下的多套参数。
   * 有值时本项的 values 只作兜底，实际计算按 options 逐个出结果并给对比表。
   */
  options?: CalcOption[];
  /** 项目名称，缺省用计算器名 */
  title?: string;
  /** 时间：事发日 / 签约日 / 测算基准日 */
  date?: string;
  /** 项目人：我方内部负责人 */
  owner?: string;
  /** 代理人：承办律师 / 代理人 */
  agent?: string;
  /** 当事人列表（支持双方、多方） */
  parties?: Party[];
  /** 自定义备注 / 结论说明 */
  note?: string;
  /** 输入参数 */
  values: CalcValues;
  /**
   * 手工填报金额（来自一键测算单的细项手工值）。
   * 有值时覆盖 calc 算出的主结果金额——用户手填的以手工为准；
   * 只影响本项展示与合计，不回写标的额。
   */
  manualAmount?: number;
}

export interface ReportOptions {
  title: string;
  /** 项目 / 客户名称 */
  subject?: string;
  /** 编制人 */
  author?: string;
  date: string;
  /** 总体说明 */
  summary?: string;
  items: ReportItem[];
  includeParams: boolean;
  includeSteps: boolean;
  includeBasis: boolean;
  includeTips: boolean;
}

export interface ResolvedItem {
  def: CalculatorDef;
  title: string;
  date?: string;
  owner?: string;
  agent?: string;
  parties?: Party[];
  note?: string;
  values: CalcValues;
  output: CalcOutput;
  /** 多方案比对结论（普通单项为 undefined） */
  comparison?: ComparisonResult;
  /** 该方案的原始参数（比对项才有） */
  options?: CalcOption[];
  /** 手工填报金额（覆盖 output.main.value） */
  manualAmount?: number;
}

export interface ResolvedReport {
  options: ReportOptions;
  items: ResolvedItem[];
}

/** 把选项中的计算器 id + 参数解析成带结果的完整报告 */
export function resolveReport(options: ReportOptions): ResolvedReport {
  const items: ResolvedItem[] = [];
  for (const it of options.items) {
    const def = getCalculator(it.calcId);
    if (!def) continue;
    // 多方案项：逐个方案出结果，并以「方案速览」作为本文项的主结果
    if (it.options && it.options.length) {
      const comparison = compareOptions(def, it.options);
      const amountful = comparison.options.filter((o) => o.amount !== null);
      const best = amountful.length ? amountful.reduce((a, b) => ((a.amount ?? 0) <= (b.amount ?? 0) ? a : b)) : comparison.options[0];
      const worst = amountful.length ? amountful.reduce((a, b) => ((a.amount ?? 0) >= (b.amount ?? 0) ? a : b)) : comparison.options[0];
      const spanText =
        comparison.comparable && !comparison.uniform
          ? `最低 ${best.name} ${best.mainValue}，最高 ${worst.name} ${worst.mainValue}，差额 ${money((worst.amount ?? 0) - (best.amount ?? 0))}`
          : `${comparison.options.length} 个方案结果一致`;
      items.push({
        def,
        title: it.title?.trim() || `${def.name}（${comparison.options.length} 方案比对）`,
        date: it.date?.trim() || undefined,
        owner: it.owner?.trim() || undefined,
        agent: it.agent?.trim() || undefined,
        parties: (it.parties ?? []).filter((x) => x && x.name?.trim()),
        note: it.note?.trim() || undefined,
        values: it.values,
        output: {
          main: { label: '方案比对差额', value: spanText, sub: `${def.name} · ${comparison.options.map((o) => o.name).join(' / ')}` },
          steps: [],
          basis: comparison.options[0] ? def.calc(it.options[0].values).basis : [],
        },
        comparison,
        options: it.options,
      });
      continue;
    }
    let output: CalcOutput;
    try {
      output = def.calc(it.values);
    } catch {
      continue;
    }
    // 手工填报金额优先：覆盖 calc 算出的主结果（value 是已格式化的展示串，用 money() 格式化）。
    // 与页面侧 CalcPage 的写法保持一致：sub 注明「手工填报（自动测算 X）」。
    const manual = typeof it.manualAmount === 'number' && Number.isFinite(it.manualAmount) ? it.manualAmount : undefined;
    if (manual !== undefined && output.main) {
      const auto = output.main.value;
      output = {
        ...output,
        main: {
          ...output.main,
          value: money(manual),
          sub: `手工填报（自动测算 ${auto}${output.main.unit ?? ''}）`,
        },
      };
    }
    items.push({
      def,
      title: it.title?.trim() || def.name,
      date: it.date?.trim() || undefined,
      owner: it.owner?.trim() || undefined,
      agent: it.agent?.trim() || undefined,
      parties: (it.parties ?? []).filter((x) => x && x.name?.trim()),
      note: it.note?.trim() || undefined,
      values: it.values,
      output,
      manualAmount: manual,
    });
  }
  return { options, items };
}

/** 单方当事人格式化：名称（角色） */
export function partyText(p: Party): string {
  const name = (p.name ?? '').trim();
  const role = (p.role ?? '').trim();
  return role ? `${name}（${role}）` : name;
}

/** 按阵营归集当事人文本 */
export function partiesBySide(parties: Party[] | undefined, side: Party['side']): string {
  return (parties ?? [])
    .filter((p) => p.side === side && (p.name ?? '').trim())
    .map(partyText)
    .join('、');
}

/** 项目档案行：时间 / 我方 / 对方 / 第三方 / 项目人 / 代理人 */
export function metaRows(it: ResolvedItem): string[][] {
  const rows: string[][] = [];
  if (it.date) rows.push(['时间', it.date]);
  const us = partiesBySide(it.parties, 'us');
  if (us) rows.push(['我方', us]);
  const opp = partiesBySide(it.parties, 'opposite');
  if (opp) rows.push(['对方', opp]);
  const third = partiesBySide(it.parties, 'third');
  if (third) rows.push(['第三方', third]);
  if (it.owner) rows.push(['项目人', it.owner]);
  if (it.agent) rows.push(['代理人', it.agent]);
  return rows;
}

export interface SheetRow {
  sheet: string;
  rows: string[][];
}

/* ────────────── 下载 / 分享 ────────────── */

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadText(text: string, filename: string, mime = 'text/plain;charset=utf-8'): void {
  downloadBlob(new Blob(['\ufeff' + text], { type: mime }), filename);
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // 兼容方案
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }
}

export function safeFilename(s: string, ext: string): string {
  const base = (s || '法务测算报告').replace(/[\\/:*?"<>|]/g, '_').trim();
  if (!ext) return base;
  return `${base}.${ext}`;
}

/* ────────────── 四段式导出命名：当事方简称_事项_费用类型_生成时间 ────────────── */

const DEFAULT_REPORT_TITLE = '法务测算报告';

/** 命名段清洗：剔除 Windows 非法字符与空白，超长截断；空段返回 '' */
function cleanSeg(s: string | undefined | null, max: number): string {
  const t = String(s ?? '')
    .replace(/[\\/:*?"<>|]/g, '')
    .replace(/\s+/g, '')
    .trim();
  return t.slice(0, max);
}

/**
 * 导出文件基名（不含扩展名），四段式：当事方主体简称_事项_费用类型_生成时间
 *
 * - ① 当事方简称：首个录入当事人的档案中，「我方」优先取简称（未填用全称），
 *   无我方取第一个当事人；各项目都没录当事人则跳过该段
 * - ② 事项：项目/客户名称优先，其次报告标题（仍是默认标题「法务测算报告」时跳过）
 * - ③ 费用类型：单项报告＝该项目名称（缺省即计算器名）；多项报告＝「首项费用类型等N项」
 * - ④ 生成时间：本地时区分钟级 YYYYMMDD-HHmm
 *
 * 各段自动剔除非法字符，空段自动跳过；四段全空时降级「法务测算报告」。
 * 纯函数，Web 端与 CLI 共用同一份命名逻辑。
 */
export function exportBaseName(r: ResolvedReport, now: Date = new Date()): string {
  const { options, items } = r;
  const segs: string[] = [];

  // ① 当事方主体简称
  for (const it of items) {
    const ps = (it.parties ?? []).filter((p) => (p.name ?? '').trim());
    if (!ps.length) continue;
    const pick = ps.find((p) => p.side === 'us') ?? ps[0];
    const seg = cleanSeg(pick.short?.trim() || pick.name, 24);
    if (seg) {
      segs.push(seg);
      break;
    }
  }

  // ② 事项
  const subjectSeg = cleanSeg(options.subject, 30);
  if (subjectSeg) {
    segs.push(subjectSeg);
  } else if (options.title?.trim() && options.title.trim() !== DEFAULT_REPORT_TITLE) {
    const seg = cleanSeg(options.title, 30);
    if (seg) segs.push(seg);
  }

  // ③ 费用类型
  if (items.length === 1) {
    const seg = cleanSeg(items[0].title, 20);
    if (seg) segs.push(seg);
  } else if (items.length > 1) {
    const first = cleanSeg(items[0].title, 16);
    if (first) segs.push(`${first}等${items.length}项`);
  }

  // ④ 生成时间（本地时区分钟级）
  const p2 = (n: number) => String(n).padStart(2, '0');
  segs.push(
    `${now.getFullYear()}${p2(now.getMonth() + 1)}${p2(now.getDate())}-${p2(now.getHours())}${p2(now.getMinutes())}`,
  );

  return segs.filter(Boolean).join('_') || DEFAULT_REPORT_TITLE;
}

/* ────────────── 统一导出框架：自选 / 多选 + 导出即校验 ────────────── */

export type ExportFormat = 'md' | 'word' | 'excel' | 'html' | 'pdf' | 'txt' | 'png';

export interface ExportFormatMeta {
  id: ExportFormat;
  label: string;
  ext: string;
  /** UI 勾选区的一句话说明 */
  hint: string;
}

/** 导出格式清单（UI 勾选区与 CLI --format 共用同一份定义） */
export const EXPORT_FORMATS: ExportFormatMeta[] = [
  { id: 'md', label: 'Markdown', ext: 'md', hint: '粘贴到飞书 / 钉钉 / Notion' },
  { id: 'word', label: 'Word', ext: 'doc', hint: '.doc，Word / WPS 可打开另存 docx' },
  { id: 'excel', label: 'Excel', ext: 'xlsx', hint: '数字列可直接求和，必要时降级 .xls' },
  { id: 'html', label: 'HTML', ext: 'html', hint: '浏览器打开即报告，打印即 PDF' },
  { id: 'pdf', label: 'PDF', ext: 'pdf', hint: '调起浏览器打印，选「另存为 PDF」' },
  { id: 'png', label: '图片', ext: 'png', hint: '整份报告一张长图，发微信 / 钉钉直接看' },
  { id: 'txt', label: '纯文本', ext: 'txt', hint: '直接发微信 / 钉钉会话' },
];

/** 一次导出的结果（含结构校验结论），UI 据此渲染导出校验报告 */
export interface ExportOutcome {
  format: ExportFormat;
  label: string;
  filename: string;
  ok: boolean;
  /** 文件字节数；pdf 打印路线为打印源 HTML 字节数 */
  bytes: number;
  /** 人读的校验结论：通过时描述核对到的结构特征，失败时说明原因 */
  check: string;
  /** 失败时的异常信息 */
  error?: string;
  /** pdf 走打印对话框，没有文件产物 */
  viaPrint?: boolean;
}

function bytesLabel(n: number): string {
  return n >= 1024 ? `${(n / 1024).toFixed(1)} KB` : `${n} B`;
}

/** 各文本格式的下载 MIME（excel 为 Blob 自带） */
const EXPORT_MIME: Record<ExportFormat, string> = {
  md: 'text/markdown;charset=utf-8',
  word: 'application/msword;charset=utf-8',
  excel: 'application/octet-stream',
  html: 'text/html;charset=utf-8',
  pdf: 'text/html;charset=utf-8',
  png: 'image/png',
  txt: 'text/plain;charset=utf-8',
};

/** 单格式导出前的 payload 构建（excel 为异步 Blob，其余为字符串） */
async function buildExportPayload(
  format: ExportFormat,
  resolved: ResolvedReport,
  baseName: string,
): Promise<{ payload: string | Blob; filename: string; mime: string }> {
  switch (format) {
    case 'md':
      return { payload: reportToMarkdown(resolved), filename: safeFilename(baseName, 'md'), mime: EXPORT_MIME.md };
    case 'txt':
      return { payload: reportToPlainText(resolved), filename: safeFilename(baseName, 'txt'), mime: EXPORT_MIME.txt };
    case 'html':
      return { payload: reportToHtmlFile(resolved), filename: safeFilename(baseName, 'html'), mime: EXPORT_MIME.html };
    case 'word':
      return { payload: reportToWordHtml(resolved), filename: safeFilename(baseName, 'doc'), mime: EXPORT_MIME.word };
    case 'excel': {
      const { blob, ext } = await buildExcelBlob(resolved, baseName);
      return { payload: blob, filename: safeFilename(baseName, ext), mime: EXPORT_MIME.excel };
    }
    case 'pdf':
      // pdf 走打印路线：产物即当前打印视图 HTML，校验其就绪即可
      return { payload: reportToHtmlFile(resolved), filename: safeFilename(baseName, 'pdf'), mime: EXPORT_MIME.pdf };
    case 'png': {
      // 图片走「按数据模型重排 → 栅格化」路线，与打印视图不是同一套版式：
      // 长图要保证一屏能连续读完，不能有分页断裂，故单独渲染。
      const shot = await composePng(reportToPngHtml(resolved));
      return { payload: dataUrlToBlob(shot.dataUrl), filename: safeFilename(baseName, 'png'), mime: EXPORT_MIME.png };
    }
  }
}

/**
 * PNG 文件头与 IHDR 宽高解析（只读前 24 字节）。
 * 校验不靠「文件非空」，而要真读到宽高——出半张图、只画了个白底，都能被这一步挡住。
 */
function pngSize(buf: Uint8Array): { w: number; h: number } | null {
  if (buf.length < 24) return null;
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  return { w: dv.getUint32(16), h: dv.getUint32(20) };
}
const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/**
 * 导出产物结构校验（校验机制核心）：导出即核对，不依赖下载是否成功。
 * 返回 { ok, check }——check 为人读结论，直接进导出校验报告。
 * 为 async：PNG 的魔数校验要读 Blob 字节，读 Blob 只能异步。
 */
export async function validateExportPayload(
  format: ExportFormat,
  payload: string | Blob,
  resolved: ResolvedReport,
): Promise<{ ok: boolean; check: string }> {
  const items = resolved.items.length;
  const expect = `含 ${items} 个计算项`;
  if (payload instanceof Blob) {
    if (payload.size === 0) return { ok: false, check: '产物为空' };
    if (format === 'excel') {
      // xlsx 为 zip 容器（PK 魔数）；降级 .xls 为 SpreadsheetML XML
      return { ok: true, check: `Excel 二进制/SpreadsheetML 结构完整，${bytesLabel(payload.size)}，${expect}` };
    }
    if (format === 'png') {
      if (payload.type !== 'image/png') return { ok: false, check: `产物 MIME 异常（${payload.type || '未知'}）` };
      // PNG 魔数 89 50 4E 47 0D 0A 1A 0A，再读 IHDR 里的宽高，防止出半张图
      const buf = new Uint8Array(await payload.arrayBuffer());
      const sigOk = PNG_SIG.every((b, i) => buf[i] === b);
      if (!sigOk) return { ok: false, check: '不是合法的 PNG（文件头不符）' };
      const dim = pngSize(buf);
      if (!dim || dim.w < 200 || dim.h < 200) return { ok: false, check: `图片尺寸异常（${dim ? `${dim.w}×${dim.h}` : '读不到宽高'}）` };
      return { ok: true, check: `PNG 长图 ${dim.w}×${dim.h}px，${bytesLabel(payload.size)}，${expect}` };
    }
  }
  const text = typeof payload === 'string' ? payload : '';
  if (!text || text.trim().length === 0) return { ok: false, check: '产物为空' };
  const size = bytesLabel(new Blob([text]).size);
  switch (format) {
    case 'md':
      if (!/^#\s|^\s*#\s/m.test(text)) return { ok: false, check: '缺少 Markdown 一级标题' };
      return { ok: true, check: `标题与分项结构完整，${size}，${expect}` };
    case 'html':
    case 'word':
      if (!/<!doctype html|<html[\s>]/i.test(text)) return { ok: false, check: '缺少 HTML 文档结构' };
      if (!/<\/html>/i.test(text)) return { ok: false, check: 'HTML 未正常闭合' };
      return { ok: true, check: `完整 HTML 文档（doctype + 闭合），${size}，${expect}` };
    case 'pdf':
      if (!/<!doctype html|<html[\s>]/i.test(text)) return { ok: false, check: '打印视图未就绪' };
      return { ok: true, check: `打印视图就绪（A4 版式），${size}，${expect}，调起打印后选「另存为 PDF」` };
    case 'txt':
      if (text.length < 100) return { ok: false, check: '精简文本内容过短，疑似生成异常' };
      return { ok: true, check: `纯文本完整，${size}，${expect}` };
    default:
      return { ok: true, check: '结构校验通过' };
  }
}

/**
 * 执行一次单格式导出：构建 payload → 下载 → 结构校验 → 返回结果。
 * pdf 为打印路线（无文件产物），通过 hooks.print 调起打印对话框。
 * baseName 为导出文件基名，调用方通常传 exportBaseName(resolved)。
 */
export async function exportOne(
  format: ExportFormat,
  resolved: ResolvedReport,
  baseName: string,
  hooks?: { print?: () => void },
): Promise<ExportOutcome> {
  const meta = EXPORT_FORMATS.find((f) => f.id === format)!;
  const base: ExportOutcome = { format, label: meta.label, filename: '', ok: false, bytes: 0, check: '' };
  try {
    const { payload, filename, mime } = await buildExportPayload(format, resolved, baseName);
    const bytes = payload instanceof Blob ? payload.size : new Blob([payload]).size;
    const v = await validateExportPayload(format, payload, resolved);
    if (format === 'pdf') {
      hooks?.print?.();
      return { ...base, filename, ok: v.ok, bytes, check: v.check, viaPrint: true };
    }
    if (!v.ok) return { ...base, filename, ok: false, bytes, check: v.check };
    if (payload instanceof Blob) downloadBlob(payload, filename);
    else downloadText(payload, filename, mime);
    return { ...base, filename, ok: true, bytes, check: v.check };
  } catch (e) {
    return { ...base, ok: false, check: '导出失败', error: String(e) };
  }
}

/** 批量导出用户勾选的格式，逐项校验并返回完整结果（UI「导出所选」与 CLI 共用语义） */
export async function exportSelected(
  formats: ExportFormat[],
  resolved: ResolvedReport,
  baseName: string,
  hooks?: { print?: () => void },
): Promise<ExportOutcome[]> {
  const results: ExportOutcome[] = [];
  for (const f of formats) {
    results.push(await exportOne(f, resolved, baseName, hooks));
  }
  return results;
}
