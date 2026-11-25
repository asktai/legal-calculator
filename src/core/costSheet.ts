/**
 * 诉讼成本测算单（一页 A4 版式）。
 *
 * 与标准报告（reportImage.ts 的逐计算器长文版）不同，这个模板面向**呈批与报价**场景：
 * 一页纸讲清「这案子要花多少钱、占标的多少」。三处硬约束：
 * 1. 一页 A4：900px 宽 × ≤1273px 高（210:297），出图 1800×~2546；内容必须紧凑，宁缺勿溢；
 * 2. 缺项可空：公告/公证/差旅等不确定的费用留空（null），空着不参与合计，也不破坏版面；
 * 3. 一审二审分开列：二审受理费按《诉讼费用交纳办法》第十七条同标准预估，可手填覆盖。
 *
 * 上部纯文字（信息 + 两张费用表 + 总计），下部图表化（各细项成本占比条形图），
 * 法律依据固定放最底部。另出一版紧凑 Markdown 供直接复制进呈批单。
 */
import { money, percent } from './format';
import { getCalculator, defaultValues } from './calculators';
import { PRODUCT_NAME, VERSION, AUTHOR } from './version';

/* ───────────────────────── 数据模型 ───────────────────────── */

export interface CostLine {
  /** 费用项目名 */
  label: string;
  /** 金额（元）。null = 未填写/未发生，空着不参与合计 */
  value: number | null;
  /** 口径备注（如「按最低保费计」「预估」） */
  hint?: string;
}

export interface CostSheetInput {
  title: string;
  plaintiff: string;
  defendant: string;
  caseNo?: string;
  /** 项目负责人 */
  owner?: string;
  /** 代理人 */
  agent?: string;
  /** 案件类型（如：合同纠纷——货款催收） */
  caseType?: string;
  /** 诉讼管辖地（如：广东中山市） */
  jurisdiction?: string;
  /** 涉案标的金额（元） */
  amount: number;
  /** 本金；null = 未拆分 */
  principal: number | null;
  /** 利息；null = 未拆分 */
  interest: number | null;
  /** 一审费用 */
  first: CostLine[];
  /** 二审费用 */
  second: CostLine[];
  /** 备注 */
  notes?: string;
  /** 测算日期 YYYY-MM-DD */
  date: string;
}

/* ───────────────────────── 自动计算 ───────────────────────── */

/** 从计算器取金额（main.value 是千分位字符串，解析回数值）。
 *  必须 defaultValues 打底再覆盖 amount：lawyer-fee 的计费方式、preservation-guarantee-fee
 *  的最低保费兜底等都靠默认参数起效，只传 amount 会算出 0 或裸费率。 */
function calcFee(id: string, amount: number): number {
  const def = getCalculator(id);
  if (!def) throw new Error(`找不到计算器「${id}」，无法自动测算费用`);
  const out = def.calc({ ...defaultValues(def), amount } as never);
  const n = Number(String(out.main.value).replace(/,/g, ''));
  if (!Number.isFinite(n)) throw new Error(`计算器「${id}」返回异常值：${out.main.value}`);
  return n;
}

/** 手填数字或显式置空（'none'）；undefined 表示「未提供 → 走自动或置空」 */
function parseFee(flags: Record<string, string>, ...keys: string[]): number | null | undefined {
  for (const k of keys) {
    const v = flags[k];
    if (v === undefined) continue;
    if (/^(none|无|空|skip|-)$/i.test(v)) return null;
    const n = Number(String(v).replace(/,/g, ''));
    if (!Number.isFinite(n) || n < 0) throw new Error(`参数 --${k} 不是合法金额：${v}`);
    return n;
  }
  return undefined;
}

/**
 * CLI 参数 → 测算单。未提供的一审受理费/保全费/保全保险费/律师费按标的自动测算；
 * 二审受理费未提供时按同标准预估（第十七条）；其余项未提供一律置空。
 */
export function buildCostSheet(flags: Record<string, string>, date: string): CostSheetInput {
  const amount = parseFee(flags, 'amount', '标的');
  if (amount === null || amount === undefined || amount <= 0) {
    throw new Error('必须提供正数的 --amount（涉案标的金额）');
  }

  /* 一审 */
  const courtFeeV = parseFee(flags, 'courtFee', 'courfee', 'court-fee');
  const preservationV = parseFee(flags, 'preservationFee', 'preservation-fee');
  const insuranceV = parseFee(flags, 'insuranceFee', 'insurance-fee');
  const lawyerV = parseFee(flags, 'lawyerFee', 'lawyer-fee');
  /* 保全保险参数：费率（‰/年）、最低保费、担保年限、保全数额，默认取市场常见值与标的额 */
  const insRate = parseFee(flags, 'insuranceRate', 'insurance-rate');
  const insMin = parseFee(flags, 'insuranceMin', 'insurance-min');
  const insYears = parseFee(flags, 'insuranceYears', 'insurance-years');
  const insBase = parseFee(flags, 'insuranceAmount', 'insurance-amount') ?? amount;
  const insCustom = insRate !== undefined || insMin !== undefined || insYears !== undefined || insBase !== amount;
  const insurance =
    insuranceV !== undefined
      ? insuranceV
      : insCustom
        ? Math.max(
            Math.round(((insBase * (insRate ?? 2.5) * (insYears ?? 1)) / 1000) * 100) / 100,
            insMin ?? 500,
          )
        : calcFee('preservation-guarantee-fee', insBase);
  const lawyerRate = parseFee(flags, 'lawyerRate', 'lawyer-rate');
  const lawyerMin = parseFee(flags, 'lawyerMin', 'lawyer-min');
  const lawyerCustom = lawyerRate !== undefined || lawyerMin !== undefined;
  const courtFee = courtFeeV === undefined ? calcFee('civil-fee', amount) : courtFeeV;
  const preservation = preservationV === undefined ? calcFee('preservation-fee', amount) : preservationV;
  const lawyer =
    lawyerV !== undefined
      ? lawyerV
      : lawyerCustom
        ? Math.max(Math.round(((amount * (lawyerRate ?? 5)) / 100) * 100) / 100, lawyerMin ?? 5000)
        : calcFee('lawyer-fee', amount);

  const first: CostLine[] = [
    { label: '法院诉讼费（案件受理费）', value: courtFee, hint: courtFeeV === undefined ? '按普通程序全额计，简易程序、调解或撤诉结案可减半' : undefined },
    { label: '财产保全费', value: preservation, hint: preservationV === undefined ? '按保全数额累进自动测算' : undefined },
    { label: '保全保险费', value: insurance, hint: insuranceV === undefined ? '市场费率 1‰—3‰/年，默认按 2.5‰ 计，不足最低保费按 500 元计，以承保机构报价为准' : undefined },
    { label: '律师费', value: lawyer, hint: lawyerV === undefined ? '按标的额比例测算，低于律所最低收费按最低收费计' : undefined },
    { label: '公告费', value: parseFee(flags, 'announcementFee', 'announcement-fee') ?? null },
    { label: '公证费', value: parseFee(flags, 'notarizationFee', 'notarization-fee') ?? null },
    { label: '差旅费', value: parseFee(flags, 'travelFee', 'travel-fee') ?? null },
    { label: '其他费用', value: parseFee(flags, 'otherFee', 'other-fee') ?? null },
  ];

  /* 二审：受理费未提供 → 按一审同标准全额预估（第十七条，普通程序口径）；律师费未提供 →
   * 默认按一审标准减半（曾代理一审再代理二审的行业通行口径，见地方律师服务收费标准），
   * 加 --si-lawyer-full 则按一审同标准全额。其余默认空。 */
  const siCourtV = parseFee(flags, 'siCourtFee', 'si-court-fee', 'siCourtfee');
  const siCourt = siCourtV === undefined ? courtFee : siCourtV;
  const siLawyerV = parseFee(flags, 'siLawyerFee', 'si-lawyer-fee');
  const siFull = flags['si-lawyer-full'] !== undefined || flags.siLawyerFull !== undefined;
  const siLawyer = siLawyerV !== undefined ? siLawyerV : lawyer === null ? null : siFull ? lawyer : Math.round((lawyer / 2) * 100) / 100;
  const second: CostLine[] = [
    { label: '法院诉讼费（上诉受理费）', value: siCourt, hint: siCourtV === undefined ? '按普通程序全额预估，可手填' : undefined },
    { label: '律师费（二审）', value: siLawyer, hint: siLawyerV === undefined ? (siFull ? '按一审同标准全额，可手填' : '按一审标准减半，可手填') : undefined },
    { label: '其他费用（二审）', value: parseFee(flags, 'siOtherFee', 'si-other-fee') ?? null },
  ];

  const principal = parseFee(flags, 'principal');
  const interest = parseFee(flags, 'interest');

  return {
    title: flags.title ?? '诉讼成本测算单',
    plaintiff: flags.plaintiff ?? flags['原告'] ?? '（未填写）',
    defendant: flags.defendant ?? '（未填写）',
    caseNo: flags['case-no'] ?? flags.caseNo,
    caseType: flags['case-type'] ?? flags.caseType ?? flags['案件类型'],
    jurisdiction: flags.jurisdiction ?? flags['管辖地'] ?? flags['诉讼管辖地'],
    owner: flags.owner ?? flags['负责人'],
    agent: flags.agent ?? flags['代理人'],
    amount,
    principal: principal ?? null,
    interest: interest ?? null,
    first,
    second,
    notes: flags.notes,
    date: flags.date ?? flags['测算日期'] ?? date,
  };
}

/* ───────────────────────── 合计与占比 ───────────────────────── */

export function sumLines(lines: CostLine[]): number {
  return lines.reduce((s, l) => s + (l.value ?? 0), 0);
}

/** 诉讼成本占比 = 全部费用合计 ÷ 涉案标的额 */
export function costRatio(sheet: CostSheetInput): { total: number; ratio: number } {
  const total = sumLines(sheet.first) + sumLines(sheet.second);
  return { total, ratio: sheet.amount > 0 ? total / sheet.amount : 0 };
}

/** 两条类目汇总：合计诉讼费用（法院诉讼费 + 财产保全费 + 保全保险费）、合计律师费用（一审 + 二审）。
 *  按费用项标签归类，无任何已填项时为 null（显示「—」）。 */
export function feeCategorySums(lines: CostLine[], amount: number): {
  court: { v: number | null; pct: string };
  lawyer: { v: number | null; pct: string };
} {
  let court = 0;
  let courtAny = false;
  let lawyer = 0;
  let lawyerAny = false;
  for (const l of lines) {
    if (l.value === null || l.value <= 0) continue;
    if (l.label.includes('律师费')) {
      lawyer += l.value;
      lawyerAny = true;
    } else if (l.label.includes('法院诉讼费') || l.label.includes('保全')) {
      court += l.value;
      courtAny = true;
    }
  }
  const pct = (v: number) => (amount > 0 ? `${percent((v / amount) * 100)}%` : '—');
  return {
    court: { v: courtAny ? court : null, pct: courtAny ? pct(court) : '—' },
    lawyer: { v: lawyerAny ? lawyer : null, pct: lawyerAny ? pct(lawyer) : '—' },
  };
}

/* ───────────────────────── 紧凑 Markdown ───────────────────────── */

function lineMd(l: CostLine, amount: number): string {
  if (l.value === null) return `- ${l.label}：—（未填写）`;
  const pct = amount > 0 ? `${percent((l.value / amount) * 100)}%` : '—';
  const hint = l.hint ? `（${l.hint}）` : '';
  return `- ${l.label}：${money(l.value)} 元，占比 ${pct}${hint}`;
}

/**
 * 紧凑可复制版：呈批单直接粘贴用，无多余修辞。
 * 刻意不用 `#` 与 `**` 等 Markdown 强语法——不少编辑器会把一级标题渲染成超大字、
 * 把整行粗体放大，粘贴后字号忽大忽小反而难读；全纯文本 + ◆ 前缀分级，字号统一。
 */
export function costSheetMd(s: CostSheetInput): string {
  const { total, ratio } = costRatio(s);
  const L: string[] = [];
  L.push(`【诉讼成本测算单】${s.title}`);
  L.push('');
  L.push(`原告（我方）：${s.plaintiff}`);
  L.push(`被告（对方）：${s.defendant}`);
  L.push(`项目负责人：${s.owner || '—'}　代理人：${s.agent || '—'}　案号：${s.caseNo || '—'}`);
  L.push(`案件类型：${s.caseType || '—'}　诉讼管辖地：${s.jurisdiction || '—'}`);
  L.push(
    `涉案标的金额：${money(s.amount)} 元（本金 ${s.principal === null ? '—' : money(s.principal)}；利息 ${s.interest === null ? '—' : money(s.interest)}）`,
  );
  L.push('');
  L.push('◆ 一审费用');
  for (const l of s.first) L.push(lineMd(l, s.amount));
  const firstSum = sumLines(s.first);
  L.push(
    `★ 一审合计费用：**${money(firstSum)} 元${s.amount > 0 ? `，占比 ${percent((firstSum / s.amount) * 100)}%` : ''}**（多数案件到一审即结，此项为主要支出）`,
  );
  L.push('');
  L.push('◆ 二审费用（若有）');
  for (const l of s.second) L.push(lineMd(l, s.amount));
  const secondSum = sumLines(s.second);
  L.push(`◆ 二审小计：${money(secondSum)} 元${s.amount > 0 ? `，占比 ${percent((secondSum / s.amount) * 100)}%` : ''}`);
  L.push('');
  const cats = feeCategorySums([...s.first, ...s.second], s.amount);
  L.push(`◆ 合计诉讼费用：${cats.court.v === null ? '—' : `${money(cats.court.v)} 元${s.amount > 0 ? `，占比 ${cats.court.pct}` : ''}`}（法院诉讼费 + 财产保全费 + 保全保险费，一审 + 二审）`);
  L.push(`◆ 合计律师费用：${cats.lawyer.v === null ? '—' : `${money(cats.lawyer.v)} 元${s.amount > 0 ? `，占比 ${cats.lawyer.pct}` : ''}`}（一审 + 二审律师费）`);
  L.push('');
  L.push(`◆ 总计：${money(total)} 元；诉讼成本占比：${percent(ratio * 100)}%`);
  if (s.notes) {
    L.push('');
    L.push(`备注：${s.notes}`);
  }
  L.push('');
  L.push(`（由${PRODUCT_NAME}（作者：${AUTHOR}）v${VERSION} 生成（${s.date}），仅供参考，不构成法律意见。缺项以「—」示，实际以票据与合同为准。）`);
  return L.join('\n');
}

/* ───────────────────────── 一页 A4 HTML ───────────────────────── */

const A4_WIDTH = 900;
/** A4 竖版 210:297 → 900 宽对应 1273px 高；超过即不是一页 */
export const A4_HEIGHT = 1273;

const CS = {
  text: '#101828',
  text2: '#475467',
  text3: '#98a2b3',
  border: '#e4e7ec',
  head: '#f9fafb',
  primary: '#5b3df5',
  primarySoft: '#f1edff',
  bar: '#5b3df5',
  barSoft: '#d6ccff',
  /* 一审合计费用醒目色（琥珀橙）——与底部蓝色总计带区分 */
  accent: '#b45309',
  accentBg: '#fef3c7',
  accentLine: '#f59e0b',
};

const FONT =
  "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Noto Sans CJK SC', 'Source Han Sans SC', sans-serif";

function esc(x: unknown): string {
  return String(x ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const st = (o: Record<string, string | number>): string =>
  Object.entries(o)
    .map(([k, v]) => `${k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase())}:${v}`)
    .join(';');

function feeRow2(l: CostLine, amount: number): string {
  const hint = l.hint
    ? `<div style="${st({ fontSize: '9.5px', color: CS.text3, lineHeight: '1.4', marginTop: '1px' })}">${esc(l.hint)}</div>`
    : '';
  /* 空项：金额与占比都以「—」示，样式转灰；不参与合计 */
  if (l.value === null) {
    return `<tr>
    <td style="${st({ padding: '6px 8px', borderBottom: `1px solid ${CS.border}`, fontSize: '11.5px', color: CS.text3, verticalAlign: 'top' })}">${esc(l.label)}${hint}</td>
    <td style="${st({ padding: '6px 8px', borderBottom: `1px solid ${CS.border}`, fontSize: '11.5px', textAlign: 'right', whiteSpace: 'nowrap', color: CS.text3 })}">—</td>
    <td style="${st({ padding: '6px 8px', borderBottom: `1px solid ${CS.border}`, fontSize: '11.5px', textAlign: 'right', whiteSpace: 'nowrap', color: CS.text3 })}">—</td>
  </tr>`;
  }
  const pct = amount > 0 ? `${percent((l.value / amount) * 100)}%` : '—';
  return `<tr>
    <td style="${st({ padding: '6px 8px', borderBottom: `1px solid ${CS.border}`, fontSize: '11.5px', color: CS.text, verticalAlign: 'top' })}">${esc(l.label)}${hint}</td>
    <td style="${st({ padding: '6px 8px', borderBottom: `1px solid ${CS.border}`, fontSize: '11.5px', textAlign: 'right', whiteSpace: 'nowrap', fontWeight: 600, color: CS.text })}">${esc(money(l.value))}</td>
    <td style="${st({ padding: '6px 8px', borderBottom: `1px solid ${CS.border}`, fontSize: '11.5px', textAlign: 'right', whiteSpace: 'nowrap', color: CS.text2 })}">${esc(pct)}</td>
  </tr>`;
}

function feeTable(
  lines: CostLine[],
  amount: number,
  title: string,
  subtotal: number,
  opts: { subtotalLabel?: string; highlight?: boolean } = {},
): string {
  const rows = lines.map((l) => feeRow2(l, amount)).join('');
  /* 一审合计费用醒目行：琥珀橙色块 + 加黑加粗加大，与底部蓝色总计带区分。
   * 橙色分隔线压在色块下方（borderBottom）——与紧随其后的二审表隔开，视觉不误导 */
  const hl = !!opts.highlight;
  const subPad = hl ? '9px 8px' : '6px 8px';
  const topBorder = `2px solid ${CS.border}`;
  const bottomBorder = hl ? `2px solid ${CS.accentLine}` : '';
  const labelCell = `<td style="${st({ padding: subPad, background: hl ? CS.accentBg : 'transparent', fontSize: hl ? '13px' : '11.5px', fontWeight: 800, color: hl ? CS.accent : CS.text, borderTop: topBorder, borderBottom: bottomBorder })}">${esc(opts.subtotalLabel ?? '小计')}</td>`;
  const valueCell = `<td style="${st({ padding: subPad, background: hl ? CS.accentBg : 'transparent', fontSize: hl ? '15px' : '11.5px', fontWeight: 800, color: hl ? CS.accent : CS.text, textAlign: 'right', borderTop: topBorder, borderBottom: bottomBorder, whiteSpace: 'nowrap' })}">${esc(money(subtotal))}</td>`;
  const pctCell = `<td style="${st({ padding: subPad, background: hl ? CS.accentBg : 'transparent', fontSize: hl ? '12.5px' : '11.5px', fontWeight: 700, textAlign: 'right', color: hl ? CS.accent : CS.text2, borderTop: topBorder, borderBottom: bottomBorder, whiteSpace: 'nowrap' })}">${esc(amount > 0 ? `${percent((subtotal / amount) * 100)}%` : '—')}</td>`;
  return `<table style="${st({
    width: '100%',
    borderCollapse: 'collapse',
    background: '#fff',
    marginTop: '6px',
  })}">
    <tr>
      <th style="${st({ padding: '6px 8px', background: CS.head, fontSize: '10.5px', color: CS.text2, textAlign: 'left', fontWeight: 600, borderBottom: `1px solid ${CS.border}`, width: '52%' })}">${esc(title)}</th>
      <th style="${st({ padding: '6px 8px', background: CS.head, fontSize: '10.5px', color: CS.text2, textAlign: 'right', fontWeight: 600, borderBottom: `1px solid ${CS.border}` })}">金额（元）</th>
      <th style="${st({ padding: '6px 8px', background: CS.head, fontSize: '10.5px', color: CS.text2, textAlign: 'right', fontWeight: 600, borderBottom: `1px solid ${CS.border}`, width: '14%' })}">占标的比</th>
    </tr>
    ${rows}
    <tr>${labelCell}${valueCell}${pctCell}</tr>
  </table>`;
}

/** 下部图表：标的额基准条 + 各细项成本占比横条。
 *  比例尺：满宽 520px = 涉案标的额（100%），费用条按真实占比缩放——
 *  只看图表的人也能直接读出「费用相对标的」的量级；右侧文本给出精确数值与占比。 */
function ratioChart(lines: CostLine[], amount: number): string {
  const filled = lines.filter((l) => l.value !== null && l.value > 0);
  if (!filled.length) return '';
  const bar = (label: string, w: number, opts: { bold?: boolean; gray?: boolean; right?: string } = {}): string =>
    `<div style="${st({ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '7px' })}">
        <div style="${st({ width: '168px', fontSize: '10.5px', fontWeight: opts.bold ? 800 : 400, color: opts.bold ? CS.text : CS.text2, textAlign: 'right', whiteSpace: 'nowrap' })}">${esc(label)}</div>
        <div style="${st({ width: '520px' })}">
          <div style="${st({ width: `${w}px`, height: '22px', background: opts.gray ? '#e2e8f0' : `linear-gradient(90deg, ${CS.barSoft}, ${CS.bar})`, borderRadius: '3px' })}"></div>
        </div>
        <div style="${st({ fontSize: '10.5px', fontWeight: opts.bold ? 800 : 600, color: opts.bold ? CS.text2 : CS.text, whiteSpace: 'nowrap' })}">${opts.right ?? ''}</div>
      </div>`;
  const baseRow = bar('涉案标的额', 520, { bold: true, gray: true, right: `${money(amount)} 元（100%）` });
  const rows = filled
    .map((l) => {
      const v = l.value as number;
      const w = Math.max(2, Math.round((v / Math.max(amount, 1)) * 520));
      const pct = amount > 0 ? `${percent((v / amount) * 100)}%` : '—';
      return bar(l.label, w, { right: `${money(v)}（${pct}）` });
    })
    .join('');
  return `<div style="${st({ marginTop: '4px' })}">
    <div style="${st({ fontSize: '11px', fontWeight: 700, color: CS.text, marginBottom: '4px' })}">各费用项成本占比（占涉案标的额）</div>
    ${baseRow}${rows}
  </div>`;
}

/**
 * 一页 A4 版式 HTML（自包含、内联样式，供 composePng/Chromium 截图管线栅格化）。
 * 结构：标题栏 → 信息 → 标的 → 一审表 → 二审表 → 总计带 → 占比图表 → 法律依据。
 */
export function costSheetHtml(s: CostSheetInput): string {
  const { total, ratio } = costRatio(s);
  const firstSum = sumLines(s.first);
  const secondSum = sumLines(s.second);
  const all = [...s.first, ...s.second];
  const cats = feeCategorySums(all, s.amount);

  const meta: Array<[string, string]> = [
    ['原告（我方）', s.plaintiff],
    ['被告（对方）', s.defendant],
    ['案件类型', s.caseType || '—'],
    ['诉讼管辖地', s.jurisdiction || '—'],
    ['项目负责人', s.owner || '—'],
    ['代理人', s.agent || '—'],
    ['案号', s.caseNo || '—'],
    ['测算日期', s.date],
  ];
  const metaHtml = meta
    .map(
      ([k, v]) =>
        `<div style="${st({ padding: '6px 8px', borderBottom: `1px solid ${CS.border}` })}">
          <div style="${st({ fontSize: '9.5px', color: CS.text3 })}">${esc(k)}</div>
          <div style="${st({ fontSize: '11.5px', color: CS.text, fontWeight: 600, lineHeight: '1.4' })}">${esc(v)}</div>
        </div>`,
    )
    .join('');

  /* 成本大头提示：自动找最大费用项，给阅读者一个一眼结论 */
  const filled = all.filter((l) => l.value !== null && l.value > 0);
  const top = filled.length ? filled.reduce((a, b) => ((b.value as number) > (a.value as number) ? b : a)) : null;
  const topVal = (top?.value ?? 0) as number;
  const costTipHtml = top
    ? `<div style="${st({ fontSize: '10.5px', color: CS.text2, marginTop: '10px', lineHeight: '1.6', background: CS.head, border: `1px solid ${CS.border}`, borderRadius: '6px', padding: '8px 12px' })}">
        <b style="color:${CS.text}">成本大头：</b>${esc(top.label)} <b>${esc(money(topVal))}</b> 元（${esc(percent((topVal / s.amount) * 100))}%），
        占全部诉讼费用 ${esc(percent((topVal / total) * 100))}%；诉讼成本合计占标的额 <b>${esc(percent(ratio * 100))}%</b>。
      </div>`
    : '';

  /* 法律依据：只列诉讼费与律师费两类——诉讼费按全国规定；律师费全国规定 + 管辖地地方标准 */
  const localBasis = s.jurisdiction
    ? `<b style="color:${CS.text2}">地方标准（管辖地：${esc(s.jurisdiction)}）：</b>${
        s.jurisdiction.includes('广东')
          ? '《广东省定价目录（2022 年版）》——律师服务收费在广东省实行市场调节价，由律师事务所与委托人协商确定；广东省律师协会收费指引可作参照。'
          : '按管辖地所在省份现行律师服务收费管理规定及律师协会收费指引执行。'
      }<br>`
    : '';
  const basis = `<div style="${st({
    marginTop: '8px',
    paddingTop: '6px',
    borderTop: `1px solid ${CS.border}`,
    fontSize: '9.3px',
    lineHeight: '1.38',
    color: CS.text3,
  })}">
    <b style="color:${CS.text2}">法律依据（全国）：</b>
    《诉讼费用交纳办法》（国务院令第 481 号）第十三条（财产案件受理费按标的额超额累进）、第十四条（保全申请费按保全财产数额累进）、第十五条与第十六条（调解结案、撤诉或适用简易程序审理的减半交纳）、第十七条（上诉案件受理费按不服一审判决部分的上诉请求数额交纳）；
    《律师服务收费管理办法》（发改价格〔2006〕611 号）第十条（计件、按标的额比例、计时等收费方式）；
    《关于进一步规范律师服务收费的意见》（2021 年，司法部、国家发展改革委、市场监管总局：收费原则上由律师事务所制定并明码标价）。<br>
    <b style="color:${CS.text2}">测算口径：</b>法院诉讼费（一审、上诉）均<b>按普通程序全额计</b>，简易程序、调解或撤诉结案可减半；二审律师费按曾代理一审再代理二审的通行做法，以一审标准减半；最终以委托合同与本所收费标准为准。<br>
    ${localBasis}
    保全保险费为市场调节价，费率以承保机构实际报价为准；公告费、公证费、差旅费以实际发生为准。
    本单由${esc(PRODUCT_NAME)}（作者：${esc(AUTHOR)}）v${esc(VERSION)} 生成，仅供参考，不构成法律意见；缺项以「—」示。
  </div>`;

  return `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>${esc(s.title)}</title></head>
<body style="${st({ margin: '0', padding: '0', background: '#fff' })}">
<div id="report-root" style="${st({
    width: `${A4_WIDTH}px`,
    boxSizing: 'border-box',
    padding: '20px 30px 12px',
    background: '#fff',
    color: CS.text,
    fontFamily: FONT,
  })}">
  <!-- 标题栏 -->
  <div style="${st({ background: CS.primary, borderRadius: '8px', padding: '15px 20px', color: '#fff' })}">
    <div style="${st({ fontSize: '17px', fontWeight: 800, letterSpacing: '0.5px' })}">${esc(s.title)}</div>
    <div style="${st({ fontSize: '10.5px', opacity: '0.85', marginTop: '2px' })}">一审 / 二审诉讼成本测算 · 单页版 · ${esc(s.date)} · 作者 ${esc(AUTHOR)}</div>
  </div>

  <!-- 信息区 -->
  <div style="${st({ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', marginTop: '14px' })}">${metaHtml}</div>

  <!-- 标的带 -->
  <div style="${st({ display: 'flex', gap: '10px', marginTop: '14px' })}">
    ${[
      ['涉案标的金额', money(s.amount), CS.primary, 700],
      ['其中：本金', s.principal === null ? '—' : money(s.principal), CS.text2, 600],
      ['其中：利息', s.interest === null ? '—' : money(s.interest), CS.text2, 600],
    ]
      .map(
        ([k, v, c, w]) =>
          `<div style="${st({ flex: '1', background: CS.head, border: `1px solid ${CS.border}`, borderRadius: '6px', padding: '11px 12px' })}">
            <div style="${st({ fontSize: '9.5px', color: CS.text3 })}">${esc(k)}</div>
            <div style="${st({ fontSize: '15px', fontWeight: w as number, color: c as string, whiteSpace: 'nowrap' })}">${esc(v)}<span style="${st({ fontSize: '10px', fontWeight: 400, marginLeft: '2px' })}">元</span></div>
          </div>`,
      )
      .join('')}
  </div>

  <!-- 一审 / 二审 -->
  ${feeTable(s.first, s.amount, '一审费用', firstSum, { subtotalLabel: '一审合计费用', highlight: true })}
  ${feeTable(s.second, s.amount, '二审费用（若有）', secondSum)}

  <!-- 总计带（4 列：合计诉讼费用 / 合计律师费用 / 总计 / 占比） -->
  <div style="${st({ display: 'flex', alignItems: 'center', background: CS.primarySoft, borderRadius: '8px', padding: '12px 16px', marginTop: '14px', gap: '14px' })}">
    <div style="${st({ flex: '1.1' })}">
      <div style="${st({ fontSize: '10px', color: CS.text2 })}">合计诉讼费用（受理费 + 保全 + 保险）</div>
      <div style="${st({ fontSize: '13.5px', fontWeight: 800, color: CS.text, lineHeight: '1.3', whiteSpace: 'nowrap' })}">${esc(cats.court.v === null ? '—' : money(cats.court.v))} <span style="${st({ fontSize: '10px', fontWeight: 400, color: CS.text2 })}">元 · ${esc(cats.court.pct)}</span></div>
    </div>
    <div style="${st({ flex: '1' })}">
      <div style="${st({ fontSize: '10px', color: CS.text2 })}">合计律师费用（一审 + 二审）</div>
      <div style="${st({ fontSize: '13.5px', fontWeight: 800, color: CS.text, lineHeight: '1.3', whiteSpace: 'nowrap' })}">${esc(cats.lawyer.v === null ? '—' : money(cats.lawyer.v))} <span style="${st({ fontSize: '10px', fontWeight: 400, color: CS.text2 })}">元 · ${esc(cats.lawyer.pct)}</span></div>
    </div>
    <div style="${st({ width: '1px', alignSelf: 'stretch', background: CS.border })}"></div>
    <div>
      <div style="${st({ fontSize: '10px', color: CS.text2 })}">诉讼相关费用总计（一审 + 二审）</div>
      <div style="${st({ fontSize: '19px', fontWeight: 800, color: CS.primary, lineHeight: '1.2', whiteSpace: 'nowrap' })}">${esc(money(total))} <span style="${st({ fontSize: '11px', fontWeight: 400, color: CS.text2 })}">元</span></div>
    </div>
    <div style="${st({ textAlign: 'right' })}">
      <div style="${st({ fontSize: '10px', color: CS.text2 })}">诉讼成本占比（÷标的额）</div>
      <div style="${st({ fontSize: '19px', fontWeight: 800, color: CS.primary, lineHeight: '1.2' })}">${esc(percent(ratio * 100))}%</div>
    </div>
  </div>

  <!-- 图表区 -->
  <div style="${st({ marginTop: '12px' })}">
    ${ratioChart(all, s.amount)}
    ${costTipHtml}
    ${s.notes ? `<div style="${st({ fontSize: '10px', color: CS.text2, marginTop: '8px', lineHeight: '1.5' })}"><b>备注：</b>${esc(s.notes)}</div>` : ''}
  </div>

  ${basis}
</div>
</body></html>`;
}
