/**
 * 分享弹层 / 分享页的上下文与导出数据（2026-12-24，网页版 3.7.0）。
 *
 * 复刻知薇法律调查助手「分享这一页」与「享 · 分享」两套形态，内容换成法律计算器大全：
 * - 有报告条目时，分享文案、长图清单、MD/CSV/JSON/HTML/PDF 全部基于当前报告真实数据；
 * - 无报告条目时，导出作品与入口说明文档，绝不伪造测算数字。
 * - 所有计算口径仍由 core/report.ts 与 core/reportFormats.ts 负责，本模块只做排版与落盘。
 */
import { ALL_CALCULATORS } from './calculators';
import { PROMO_TOOL, PROMO_SKILL, PROMO_TAGLINE, PROMO_POINTS, PROMO_DISCLAIMER } from './skillPromo';
import {
  resolveReport, exportOne, safeFilename, downloadText, downloadBlob,
  type ReportItem, type ResolvedItem, type ResolvedReport,
} from './report';
import { reportToHtmlFile, reportToSheets } from './reportFormats';
import { PRODUCT_NAME, VERSION, WEB_VERSION, AUTHOR, LICENSE } from './version';
import { SHARE_DISCLAIMER } from './share';

export type SheetTpl = 'report' | 'paper' | 'long';
export type SheetExport = 'md' | 'csv' | 'json' | 'html' | 'print';

export interface SheetFigureRow { label: string; value: string }

/** 单项主结果文字：值与单位（ResultBlock 只有 label/value/unit/sub，没有 text） */
const mainValue = (it: ResolvedItem): string =>
  `${it.output.main.value}${it.output.main.unit ? ` ${it.output.main.unit}` : ''}`;

export interface SheetFigureData {
  title: string;
  sub: string;
  rows: SheetFigureRow[];
  totalLabel: string;
  total: string;
  points: string[];
  url: string;
  name: string;
  glyph: string;
  disclaimer: string;
}

export interface ShareSheetCtx {
  kind: 'page' | 'report';
  title: string;
  sub: string;
  url: string;
  text: string;
  figure: SheetFigureData;
  report: ResolvedReport | null;
  baseName: string;
}

const today = () => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

const stamp = () => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}`;
};

/** 当前路由对应的名称（计算器详情认计算器名，保留页用功能名） */
export function routeLabel(route: string | null): string {
  if (!route || route === '__calc__') return '算 · 首页';
  const map: Record<string, string> = {
    __report__: '报告中心', __ai__: '问AI', __search__: '查', __nav__: '网址导航',
    __teach__: '教程', '__about__': '关于', __share__: '分享',
  };
  if (map[route]) return map[route];
  return ALL_CALCULATORS.find((c) => c.id === route)?.name ?? '法律计算器大全';
}

/** 组装弹层与分享页共用的上下文 */
export function buildShareSheetCtx(route: string | null, reportItems: ReportItem[]): ShareSheetCtx {
  const label = routeLabel(route);
  const report = reportItems.length ? resolveReport({
    title: `${PRODUCT_NAME} · 测算报告`,
    date: today(),
    items: reportItems,
    includeParams: true,
    includeSteps: true,
    includeBasis: true,
    includeTips: true,
  }) : null;

  const rows: SheetFigureRow[] = report
    ? report.items.slice(0, 8).map((it) => ({ label: it.title, value: mainValue(it) }))
    /* 非报告页（首页等）：四个卖点配短标签，避免图卡上出现孤零零的「·」 */
    : PROMO_POINTS.map((p, i) => ({ label: ['规模', '领域', '输出', '隐私'][i] ?? '概览', value: p }));

  const total = report
    ? report.items.reduce((s, it) => s + (Number(it.output.main.value) || 0), 0)
    : 0;
  const totalText = report && total > 0
    ? `${report.items.length} 项测算 · 主结果合计 ${total.toLocaleString('zh-CN', { maximumFractionDigits: 2 })}`
    : `${ALL_CALCULATORS.length} 个计算器 · 7 大类`;

  const title = report ? `${PRODUCT_NAME} · 测算报告` : `${PRODUCT_NAME} · ${label}`;
  const sub = report
    ? `${report.items.length} 项测算 · ${today()} · 本地计算不上传`
    : `${PROMO_TAGLINE} · 网页版 V${WEB_VERSION} · 内核 V${VERSION}`;

  const text = report
    ? `【${PRODUCT_NAME} · 测算报告】\n${report.items.slice(0, 12).map((it, i) =>
      `${i + 1}. ${it.title}：${mainValue(it)}`).join('\n')}\n` +
      `${report.items.length > 12 ? `…… 其余 ${report.items.length - 12} 项见导出文件\n` : ''}` +
      `—— ${PRODUCT_NAME} · 网页版 V${WEB_VERSION} · 基于技能内核 V${VERSION}\n${PROMO_TOOL}\n${SHARE_DISCLAIMER}`
    : `【${PRODUCT_NAME}】\n${PROMO_TAGLINE}\n${PROMO_POINTS.map((p) => `· ${p}`).join('\n')}\n` +
      `网页版：${PROMO_TOOL}\n技能包：${PROMO_SKILL}\n—— 网页版 V${WEB_VERSION} · 技能内核 V${VERSION}\n${PROMO_DISCLAIMER}`;

  return {
    kind: report ? 'report' : 'page',
    title,
    sub,
    url: PROMO_TOOL,
    text,
    figure: {
      title,
      sub,
      rows,
      totalLabel: report ? '测算汇总' : '产品概览',
      total: totalText,
      points: report ? report.items.slice(0, 3).map((it) => `${it.title}：${mainValue(it)}`) : PROMO_POINTS,
      url: PROMO_TOOL,
      name: PRODUCT_NAME,
      glyph: '法',
      disclaimer: SHARE_DISCLAIMER,
    },
    report,
    baseName: `${PRODUCT_NAME}_${report ? '测算报告' : '作品说明'}_${stamp()}`,
  };
}

/* ─────────────────────── CSV / JSON 文档 ─────────────────────── */

export function csvCell(v: unknown): string {
  const s = String(v ?? '');
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function reportToCsv(r: ResolvedReport): string {
  return reportToSheets(r)
    .map((sheet) => sheet.rows.map((row) => row.map(csvCell).join(',')).join('\r\n'))
    .join('\r\n\r\n');
}

export function reportToJson(r: ResolvedReport): string {
  const data = {
    product: PRODUCT_NAME,
    webVersion: WEB_VERSION,
    kernelVersion: VERSION,
    exportedAt: new Date().toISOString(),
    title: r.options.title,
    subject: r.options.subject ?? '',
    date: r.options.date,
    items: r.items.map((it) => ({
      calcId: it.def.id,
      title: it.title,
      date: it.date ?? '',
      owner: it.owner ?? '',
      agent: it.agent ?? '',
      parties: it.parties ?? [],
      values: it.values,
      main: it.output.main,
      steps: it.output.steps,
      note: it.note ?? '',
    })),
    disclaimer: SHARE_DISCLAIMER,
  };
  return JSON.stringify(data, null, 2);
}

function introMarkdown(): string {
  return [
    `# ${PRODUCT_NAME}`,
    '',
    `> ${PROMO_TAGLINE} · 网页版 V${WEB_VERSION} · 基于技能内核 V${VERSION}`,
    '',
    `共 ${ALL_CALCULATORS.length} 个计算器 · 7 大类，输入参数即出结果，可汇总为可导出报告。`,
    '',
    ...PROMO_POINTS.map((p) => `- ${p}`),
    '',
    '## 入口',
    '',
    `- 网页版：${PROMO_TOOL}`,
    `- 技能包下载：${PROMO_SKILL}`,
    '',
    `作者：${AUTHOR} ｜ 许可：${LICENSE}`,
    '',
    '---',
    '',
    PROMO_DISCLAIMER,
    SHARE_DISCLAIMER,
  ].join('\n');
}

function introCsv(): string {
  const head = ['序号', '计算器', '分类', '简介'];
  const rows = ALL_CALCULATORS.map((c, i) => [String(i + 1), c.name, String(c.category ?? ''), c.summary ?? '']);
  return [head, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n');
}

function introJson(): string {
  return JSON.stringify({
    product: PRODUCT_NAME,
    tagline: PROMO_TAGLINE,
    webVersion: WEB_VERSION,
    kernelVersion: VERSION,
    author: AUTHOR,
    license: LICENSE,
    url: PROMO_TOOL,
    skillUrl: PROMO_SKILL,
    calculatorCount: ALL_CALCULATORS.length,
    calculators: ALL_CALCULATORS.map((c) => ({ id: c.id, name: c.name, category: String(c.category ?? ''), summary: c.summary })),
    disclaimer: SHARE_DISCLAIMER,
  }, null, 2);
}

function introHtml(): string {
  const list = ALL_CALCULATORS.map((c) => `<li><b>${c.name}</b>${c.category ? ` <em>${c.category}</em>` : ''}</li>`).join('');
  return `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${PRODUCT_NAME}</title><style>body{font-family:"PingFang SC","Microsoft YaHei",sans-serif;max-width:860px;margin:32px auto;padding:0 18px;color:#0f2740;line-height:1.7}h1{font-size:26px}h2{font-size:17px;margin-top:28px}.lead{color:#5b6b80}ul{columns:2;padding-left:20px}li{margin:4px 0}em{color:#8a6426;font-style:normal;font-size:12px}.foot{margin-top:28px;padding-top:14px;border-top:1px solid #e7dfd0;font-size:12px;color:#728196}a{color:#1d4e89}</style></head><body>` +
    `<h1>${PRODUCT_NAME}</h1><p class="lead">${PROMO_TAGLINE} · 网页版 V${WEB_VERSION} · 基于技能内核 V${VERSION} · ${ALL_CALCULATORS.length} 个计算器 / 7 大类</p>` +
    `<h2>入口</h2><p>网页版：<a href="${PROMO_TOOL}">${PROMO_TOOL}</a><br>技能包：<a href="${PROMO_SKILL}">${PROMO_SKILL}</a></p>` +
    `<h2>计算器清单</h2><ul>${list}</ul>` +
    `<p class="foot">${PROMO_DISCLAIMER}<br>${SHARE_DISCLAIMER}<br>作者：${AUTHOR} ｜ 许可：${LICENSE}</p></body></html>`;
}

/** 弹层与分享页共用的 5 个导出入口 */
export async function exportSheet(fmt: SheetExport, ctx: ShareSheetCtx): Promise<string> {
  const base = safeFilename(ctx.baseName, '');
  if (fmt === 'print') {
    const html = ctx.report
      ? reportToHtmlFile(ctx.report)
      : introHtml();
    const w = window.open('', '_blank');
    if (!w) throw new Error('浏览器拦截了打印窗口');
    w.document.open();
    w.document.write(html);
    w.document.close();
    w.onload = () => { w.focus(); w.print(); };
    return '已调起打印，可选「另存为 PDF」';
  }
  if (ctx.report) {
    if (fmt === 'md') {
      const r = await exportOne('md', ctx.report, base);
      return r.ok ? `已导出 Markdown 摘要（${r.filename}）` : 'MD 导出失败，请重试';
    }
    if (fmt === 'csv') {
      downloadText(reportToCsv(ctx.report), `${base}.csv`, 'text/csv;charset=utf-8');
      return `已导出测算台账（${base}.csv）`;
    }
    if (fmt === 'json') {
      downloadText(reportToJson(ctx.report), `${base}.json`, 'application/json;charset=utf-8');
      return `已导出结构化数据（${base}.json）`;
    }
    const r = await exportOne('html', ctx.report, base);
    return r.ok ? `已导出独立报告页面（${r.filename}）` : 'HTML 导出失败，请重试';
  }
  if (fmt === 'md') {
    downloadText(introMarkdown(), `${base}.md`, 'text/markdown;charset=utf-8');
    return `已导出 Markdown 摘要（${base}.md）`;
  }
  if (fmt === 'csv') {
    downloadText(introCsv(), `${base}_计算器清单.csv`, 'text/csv;charset=utf-8');
    return `已导出计算器清单台账（${base}_计算器清单.csv）`;
  }
  if (fmt === 'json') {
    downloadText(introJson(), `${base}.json`, 'application/json;charset=utf-8');
    return `已导出结构化数据（${base}.json）`;
  }
  downloadBlob(new Blob([introHtml()], { type: 'text/html;charset=utf-8' }), `${base}.html`);
  return `已导出独立报告页面（${base}.html）`;
}
