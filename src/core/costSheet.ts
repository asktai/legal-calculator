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
import { lawyerFee, briefBasis, provinceLabel } from './lawyerFee';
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
  /** 项目主题（如「XX 与 XX 买卖合同纠纷」），做抬头；缺省时退回案件类型 */
  subject?: string;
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
  /**
   * 律师费取数口径（自动测算时才有值）。
   * 单独存一份而不是只塞进 CostLine.hint：hint 要压在一行内，
   * 完整的「按哪一省、什么效力、什么文号」写在这里，给 MD 末尾与 A4 页脚用。
   */
  lawyerRule?: string;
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

  /* 律师费三层取数（此前是全国一刀切 5%，见 lawyerFee.ts 文件头）：
     手填金额 → 手填费率 → 省级规则优先、省级无规则适用全国参考档 */
  const jurisdiction = flags.jurisdiction ?? flags['管辖地'] ?? flags['诉讼管辖地'];
  const lawyerAuto = lawyerFee(amount, jurisdiction);
  const lawyer =
    lawyerV !== undefined
      ? lawyerV
      : lawyerCustom
        ? Math.max(Math.round(((amount * (lawyerRate ?? 5)) / 100) * 100) / 100, lawyerMin ?? 5000)
        : lawyerAuto.fee;
  /* 一行内说清依据：文号太长会撑破 A4，正文只留「哪一级 + 什么效力」，
     完整文号与档位表另存 lawyerRule，进 MD 末尾与 A4 页脚 */
  const lawyerHint =
    lawyerV !== undefined
      ? undefined
      : lawyerCustom
        ? `按约定费率 ${lawyerRate ?? 5}% 测算，最低 ${money(lawyerMin ?? 5000)} 元`
        : lawyerAuto.level === 'province'
          ? /* 一行内只说「哪一级、什么效力」——文号写进 hint 会折行，
               把表格撑高 2px 顶破一页 A4（实测过）。完整文号在 lawyerRule 里，
               随简版「测算口径」区块与完整版法律依据段给出。 */
            lawyerAuto.rule.status === 'gov'
            ? `${provinceLabel(lawyerAuto.province ?? '')}现行政府指导价分段累计，最低 ${money(lawyerAuto.rule.min)} 元`
            : lawyerAuto.rule.status === 'guide'
              ? `${provinceLabel(lawyerAuto.province ?? '')}行业指导价分段累计，最低 ${money(lawyerAuto.rule.min)} 元`
              : `${provinceLabel(lawyerAuto.province ?? '')}已放开为市场调节价，参照原指导价分段累计`
          : lawyerAuto.province
            ? `未收录${provinceLabel(lawyerAuto.province)}现行标准，按全国通行水平参考档分段累计`
            : '未提供管辖地，按全国通行水平参考档分段累计';

  const first: CostLine[] = [
    { label: '法院诉讼费（案件受理费）', value: courtFee, hint: courtFeeV === undefined ? '按普通程序全额计，简易程序、调解或撤诉结案可减半' : undefined },
    { label: '财产保全费', value: preservation, hint: preservationV === undefined ? '按保全数额累进自动测算' : undefined },
    { label: '保全保险费', value: insurance, hint: insuranceV === undefined ? '市场费率 1‰—3‰/年，默认按 2.5‰ 计，不足最低保费按 500 元计，以承保机构报价为准' : undefined },
    { label: '律师费', value: lawyer, hint: lawyerHint },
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
    jurisdiction,
    owner: flags.owner ?? flags['负责人'],
    agent: flags.agent ?? flags['代理人'],
    amount,
    principal: principal ?? null,
    interest: interest ?? null,
    first,
    second,
    notes: flags.notes,
    lawyerRule: lawyerV !== undefined || lawyerCustom ? undefined : lawyerAuto.basis,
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
 * 不用 `#` 标题——不少编辑器会把一级标题渲染成超大字，粘贴后字号忽大忽小；
 * 分级靠 ◆ / ★ 前缀。合计行保留 `**`：那是全单唯一需要一眼看到数的地方。
 * 要连 `**` 也不要（微信、短信、纯文本邮件），用 costSheetSimple。
 */
export function costSheetMd(s: CostSheetInput): string {
  const { total } = costRatio(s);
  const cats = feeCategorySums([...s.first, ...s.second], s.amount);
  const firstSum = sumLines(s.first);
  const secondSum = sumLines(s.second);
  const pct = (v: number) => (s.amount > 0 ? `，占比 ${percent((v / s.amount) * 100)}%` : '');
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
  /* 合计在前：读单子的人第一眼要的是「一共多少钱」，再往下才关心花在哪。
     三级合计的顺序写死为 一审 + 二审 → 一审 → 一审明细 → 二审 → 二审明细，
     与 HTML 版一致；改顺序时两边一起改。 */
  L.push(`◆ 合计诉讼费用：${cats.court.v === null ? '—' : `${money(cats.court.v)} 元${s.amount > 0 ? `，占比 ${cats.court.pct}` : ''}`}（法院诉讼费 + 财产保全费 + 保全保险费，一审 + 二审）`);
  L.push(`◆ 合计律师费用：${cats.lawyer.v === null ? '—' : `${money(cats.lawyer.v)} 元${s.amount > 0 ? `，占比 ${cats.lawyer.pct}` : ''}`}（一审 + 二审律师费）`);
  L.push(`★ 一审 + 二审合计：**${money(total)} 元${pct(total)}**（二审发生时的全案成本）`);
  L.push('');
  L.push(`◆ 一审合计：${money(firstSum)} 元${pct(firstSum)}（多数案件到一审即结，此项为主要支出）`);
  for (const l of s.first) L.push(lineMd(l, s.amount));
  L.push('');
  L.push(`◆ 二审合计：${money(secondSum)} 元${pct(secondSum)}（若有；未发生则不计）`);
  for (const l of s.second) L.push(lineMd(l, s.amount));
  if (s.notes) {
    L.push('');
    L.push(`备注：${s.notes}`);
  }
  /* 律师费口径：这一行是 MD 版必须有的。
     2026-12 复核发现全国各省的律师服务收费均已放开为市场调节价，测算单上
     若只写一个数而不交代效力来源，读者会默认那是「政府定价」。所以这里把
     完整文号 + 效力状态一并写明——简版 A4 图的「测算口径」区块已有同样一行，
     两版必须一致（A4 图有版式约束，MD 版没有）。 */
  if (s.lawyerRule) {
    L.push('');
    L.push(`律师费口径：${s.lawyerRule}。`);
  }
  L.push('');
  L.push(`（由${PRODUCT_NAME}（作者：${AUTHOR}）v${VERSION} 生成（${s.date}），仅供参考，不构成法律意见。缺项以「—」示，实际以票据与合同为准。）`);
  return L.join('\n');
}

/**
 * 简单版：整份测算单**不带任何 Markdown 记号**，纯文本。
 *
 * 与 costSheetMd 同源同内容，只去掉 `**`——粘到微信、短信、纯文本邮件、
 * 不支持 Markdown 的审批系统时，星号会原样显示成 `**8,057.00 元**`，
 * 比不加粗还难读。两版共用一份构建逻辑，改口径不会漏改另一版。
 */
export function costSheetSimple(s: CostSheetInput): string {
  return costSheetMd(s).replace(/\*\*/g, '');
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

/**
 * @param scale 行高与字号缩放。完整版内容多，用 1（紧凑）；简版内容少，用 1.2 撑起版面，
 *              否则一整页 A4 只填了四分之三，打印出来像少了一页。
 */
function feeRow2(l: CostLine, amount: number, total: number, scale = 1): string {
  const pad = `${Math.round(6 * scale)}px ${Math.round(8 * scale)}px`;
  const fs = `${(11.5 * scale).toFixed(1)}px`;
  const hintFs = `${(9.5 * scale).toFixed(1)}px`;
  const hint = l.hint
    ? `<div style="${st({ fontSize: hintFs, color: CS.text3, lineHeight: '1.4', marginTop: '1px' })}">${esc(l.hint)}</div>`
    : '';
  /* 空项：金额与两列占比都以「—」示，样式转灰；不参与合计 */
  if (l.value === null) {
    return `<tr>
    <td style="${st({ padding: pad, borderBottom: `1px solid ${CS.border}`, fontSize: fs, color: CS.text3, verticalAlign: 'top' })}">${esc(l.label)}${hint}</td>
    <td style="${st({ padding: pad, borderBottom: `1px solid ${CS.border}`, fontSize: fs, textAlign: 'right', whiteSpace: 'nowrap', color: CS.text3 })}">—</td>
    <td style="${st({ padding: pad, borderBottom: `1px solid ${CS.border}`, fontSize: fs, textAlign: 'right', whiteSpace: 'nowrap', color: CS.text3 })}">—</td>
    <td style="${st({ padding: pad, borderBottom: `1px solid ${CS.border}`, fontSize: fs, textAlign: 'right', whiteSpace: 'nowrap', color: CS.text3 })}">—</td>
  </tr>`;
  }
  const pctTotal = total > 0 ? `${percent((l.value / total) * 100)}%` : '—';
  const pctAmount = amount > 0 ? `${percent((l.value / amount) * 100)}%` : '—';
  return `<tr>
    <td style="${st({ padding: pad, borderBottom: `1px solid ${CS.border}`, fontSize: fs, color: CS.text, verticalAlign: 'top' })}">${esc(l.label)}${hint}</td>
    <td style="${st({ padding: '6px 8px', borderBottom: `1px solid ${CS.border}`, fontSize: '11.5px', textAlign: 'right', whiteSpace: 'nowrap', fontWeight: 600, color: CS.text })}">${esc(money(l.value))}</td>
    <td style="${st({ padding: '6px 8px', borderBottom: `1px solid ${CS.border}`, fontSize: '11px', textAlign: 'right', whiteSpace: 'nowrap', color: CS.text2 })}">${esc(pctTotal)}</td>
    <td style="${st({ padding: '6px 8px', borderBottom: `1px solid ${CS.border}`, fontSize: '11px', textAlign: 'right', whiteSpace: 'nowrap', color: CS.text2 })}">${esc(pctAmount)}</td>
  </tr>`;
}

function feeTable(
  lines: CostLine[],
  amount: number,
  total: number,
  title: string,
  subtotal: number,
  opts: { subtotalLabel?: string; highlight?: boolean; scale?: number; subtotalFirst?: boolean } = {},
): string {
  const scale = opts.scale ?? 1;
  const rows = lines.map((l) => feeRow2(l, amount, total, scale)).join('');
  /* 一审合计费用醒目行：琥珀橙色块 + 加黑加粗加大，与底部蓝色总计带区分。
   * 橙色分隔线压在色块下方（borderBottom）——与紧随其后的二审表隔开，视觉不误导 */
  const hl = !!opts.highlight;
  const subPad = hl ? `${Math.round(9 * scale)}px ${Math.round(8 * scale)}px` : `${Math.round(6 * scale)}px ${Math.round(8 * scale)}px`;
  const topBorder = `2px solid ${CS.border}`;
  const bottomBorder = hl ? `2px solid ${CS.accentLine}` : '';
  const labelCell = `<td style="${st({ padding: subPad, background: hl ? CS.accentBg : 'transparent', fontSize: hl ? '13px' : '11.5px', fontWeight: 800, color: hl ? CS.accent : CS.text, borderTop: topBorder, borderBottom: bottomBorder })}">${esc(opts.subtotalLabel ?? '小计')}</td>`;
  const valueCell = `<td style="${st({ padding: subPad, background: hl ? CS.accentBg : 'transparent', fontSize: hl ? '15px' : '11.5px', fontWeight: 800, color: hl ? CS.accent : CS.text, textAlign: 'right', borderTop: topBorder, borderBottom: bottomBorder, whiteSpace: 'nowrap' })}">${esc(money(subtotal))}</td>`;
  const subCellStyle = st({ padding: subPad, background: hl ? CS.accentBg : 'transparent', fontSize: hl ? '12.5px' : '11px', fontWeight: 700, textAlign: 'right', color: hl ? CS.accent : CS.text2, borderTop: topBorder, borderBottom: bottomBorder, whiteSpace: 'nowrap' });
  const pctTotalCell = `<td style="${subCellStyle}">${esc(total > 0 ? `${percent((subtotal / total) * 100)}%` : '—')}</td>`;
  const pctAmountCell = `<td style="${subCellStyle}">${esc(amount > 0 ? `${percent((subtotal / amount) * 100)}%` : '—')}</td>`;
  /* 合计行放表首（subtotalFirst）：先给这一审级一共多少，再往下看花在哪。
     放表尾时读者要滚到最后才知道总数，与「三级合计」的读法相反。 */
  const subRow = `<tr>${labelCell}${valueCell}${pctTotalCell}${pctAmountCell}</tr>`;
  const thStyle = (width?: string) => st({ padding: `${Math.round(6 * scale)}px ${Math.round(8 * scale)}px`, background: CS.head, fontSize: `${(10 * scale).toFixed(1)}px`, color: CS.text2, textAlign: 'right', fontWeight: 600, borderBottom: `1px solid ${CS.border}`, ...(width ? { width } : {}) });
  return `<table style="${st({
    width: '100%',
    borderCollapse: 'collapse',
    background: '#fff',
    marginTop: '6px',
  })}">
    <tr>
      <th style="${st({ padding: `${Math.round(6 * scale)}px ${Math.round(8 * scale)}px`, background: CS.head, fontSize: `${(10.5 * scale).toFixed(1)}px`, color: CS.text2, textAlign: 'left', fontWeight: 600, borderBottom: `1px solid ${CS.border}`, width: '40%' })}">${esc(title)}</th>
      <th style="${thStyle()}">金额（元）</th>
      <th style="${thStyle('14%')}">占总费用</th>
      <th style="${thStyle('14%')}">占标的额</th>
    </tr>
    ${opts.subtotalFirst ? subRow : ''}
    ${rows}
    ${opts.subtotalFirst ? '' : subRow}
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
 * 简版一页 A4 HTML —— 默认输出。
 *
 * ── 与完整版（costSheetHtml）的区别 ──────────────────────────────────
 * 完整版：标题栏 + 信息 + 标的 + 两张表 + 总计带 + **各费用占比条形图** + **法律依据全文**。
 * 简版：同样两张表、同样合计口径，去掉图表与法条尾巴，只留一行文号出处。
 *
 * 为什么默认是简版：这张单子的用途是「一页纸告诉当事人要花多少钱」。占比条形图
 * 与法条全文是给内部复核、应诉质证用的，塞进给当事人的那页纸只会把真正的数字
 * 挤小。要看图表和法条就显式 `--full`。
 *
 * 版式与 content 一一对应上传样例（标题 → 当事人 → 案件类型/管辖地 → 标的 →
 * 一审清单 → 二审清单 → 两个合计 → 总计），改字段时两边必须一起改。
 */
export function costSheetSimpleHtml(s: CostSheetInput): string {
  const { total, ratio } = costRatio(s);
  const firstSum = sumLines(s.first);
  const secondSum = sumLines(s.second);
  const all = [...s.first, ...s.second];
  const cats = feeCategorySums(all, s.amount);

  /* 信息行：两行四列，比完整版的八格更紧凑，也让数字区上移、字号能放大 */
  const infoRow = (pairs: Array<[string, string]>): string =>
    `<div style="${st({ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '14px', marginTop: '14px' })}">${pairs
      .map(
        ([k, v]) =>
          `<div>
            <div style="${st({ fontSize: '10px', color: CS.text3 })}">${esc(k)}</div>
            <div style="${st({ fontSize: '13px', fontWeight: 600, color: CS.text, lineHeight: '1.45' })}">${esc(v || '—')}</div>
          </div>`,
      )
      .join('')}</div>`;

  const sumRow = (label: string, v: number | null, pctText: string, note: string): string =>
    `<div style="${st({ display: 'flex', alignItems: 'baseline', gap: '10px', marginTop: '6px', paddingTop: '6px', borderTop: `1px solid ${CS.border}` })}">
      <div style="${st({ fontSize: '12px', fontWeight: 700, color: CS.text })}">${esc(label)}</div>
      <div style="${st({ fontSize: '13px', fontWeight: 800, color: CS.text, whiteSpace: 'nowrap' })}">${esc(v === null ? '—' : money(v))}<span style="${st({ fontSize: '9.5px', fontWeight: 400, color: CS.text2, marginLeft: '2px' })}">元</span></div>
      ${v === null ? '' : `<div style="${st({ fontSize: '11px', color: CS.text2, whiteSpace: 'nowrap' })}">${esc(pctText)}</div>`}
      <div style="${st({ fontSize: '9.5px', color: CS.text3, marginLeft: 'auto' })}">${esc(note)}</div>
    </div>`;

  const foot = [
    `本单由${PRODUCT_NAME}（作者：${AUTHOR}）v${VERSION} 生成（${s.date}），仅供参考，不构成法律意见。`,
    '缺项以「—」示，实际以票据与委托合同为准。',
  ]
    .filter(Boolean)
    .join('　');

  return `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>${esc(s.title)}</title></head>
<body style="${st({ margin: '0', padding: '0', background: '#fff' })}">
<div id="report-root" style="${st({
    width: `${A4_WIDTH}px`,
    minHeight: `${A4_HEIGHT}px`,
    boxSizing: 'border-box',
    padding: '26px 34px 18px',
    background: '#fff',
    color: CS.text,
    fontFamily: FONT,
    /* 竖排撑满：内容不足一页时把余量留在总计带与页脚之间，
       而不是整块空白堆在纸张底部——那样打印出来像少了一页 */
    display: 'flex',
    flexDirection: 'column',
  })}">
  <!-- 抬头：不用满色块，简版靠字号和一道竖线立骨架，省下的高度给表格 -->
  <div style="${st({ borderLeft: `5px solid ${CS.primary}`, paddingLeft: '12px' })}">
    <div style="${st({ fontSize: '22px', fontWeight: 800, letterSpacing: '0.5px' })}">【诉讼成本测算单】${esc(s.title === '诉讼成本测算单' ? '' : esc(s.title))}</div>
    ${s.subject?.trim() ? `<div style="${st({ fontSize: '14px', fontWeight: 700, color: CS.primary, marginTop: '4px' })}">项目主题：${esc(s.subject.trim())}</div>` : ''}
    <div style="${st({ fontSize: '11.5px', color: CS.text2, marginTop: '4px' })}">${esc(s.plaintiff)} 诉 ${esc(s.defendant)}　·　单页简版</div>
  </div>

  ${infoRow([
    ['原告（我方）', s.plaintiff],
    ['被告（对方）', s.defendant],
    ['项目负责人', s.owner || '—'],
    ['代理人', s.agent || '—'],
  ])}
  ${infoRow([
    ['案件类型', s.caseType || '—'],
    ['诉讼管辖地', s.jurisdiction || '—'],
    ['案号', s.caseNo || '—'],
    ['测算日期', s.date],
  ])}

  <!-- 标的：全单最重要的数，单独一行放大 -->
  <div style="${st({ display: 'flex', alignItems: 'baseline', gap: '12px', marginTop: '14px', padding: '12px 16px', background: CS.head, border: `1px solid ${CS.border}`, borderRadius: '6px' })}">
    <div style="${st({ fontSize: '10.5px', color: CS.text3 })}">涉案标的金额</div>
    <div style="${st({ fontSize: '23px', fontWeight: 800, color: CS.primary, whiteSpace: 'nowrap' })}">${esc(money(s.amount))}<span style="${st({ fontSize: '11px', fontWeight: 400, color: CS.text2, marginLeft: '3px' })}">元</span></div>
    <div style="${st({ fontSize: '10.5px', color: CS.text2, marginLeft: 'auto' })}">本金 ${esc(s.principal === null ? '—' : money(s.principal))}　利息 ${esc(s.interest === null ? '—' : money(s.interest))}</div>
  </div>

  <!-- 合计在前：三级合计的顺序写死为 一审 + 二审 → 一审 → 一审明细 → 二审 → 二审明细，
       与 MD 版一致。读单子的人第一眼要的是「一共多少」，不是「花在哪」。 -->
  <div style="${st({ marginTop: '12px' })}">
    ${sumRow('合计诉讼费用', cats.court.v, cats.court.pct, '法院诉讼费 + 财产保全费 + 保全保险费（一审 + 二审）')}
    ${sumRow('合计律师费用', cats.lawyer.v, cats.lawyer.pct, '一审 + 二审律师费')}
  </div>

  <!-- 一审 + 二审合计带 -->
  <div style="${st({ display: 'flex', alignItems: 'center', gap: '16px', marginTop: '10px', padding: '14px 18px', background: CS.primarySoft, borderRadius: '8px' })}">
    <div style="${st({ fontSize: '11px', color: CS.text2 })}">一审 + 二审合计</div>
    <div style="${st({ fontSize: '24px', fontWeight: 800, color: CS.primary, whiteSpace: 'nowrap' })}">${esc(money(total))}<span style="${st({ fontSize: '11px', fontWeight: 400, color: CS.text2, marginLeft: '3px' })}">元</span></div>
    <div style="${st({ fontSize: '11px', color: CS.text2 })}">诉讼成本占比</div>
    <div style="${st({ fontSize: '16px', fontWeight: 800, color: CS.text, whiteSpace: 'nowrap' })}">${esc(percent(ratio * 100))}%</div>
    <div style="${st({ fontSize: '9.5px', color: CS.text3, marginLeft: 'auto', textAlign: 'right', maxWidth: '300px', lineHeight: '1.5' })}">诉讼费按普通程序全额计，简易程序、调解或撤诉结案可减半；二审律师费按一审标准减半</div>
  </div>

  ${feeTable(s.first, s.amount, total, '一审费用', firstSum, { subtotalLabel: '一审合计', highlight: true, scale: 1.14, subtotalFirst: true })}
  ${feeTable(s.second, s.amount, total, '二审费用（若有）', secondSum, { subtotalLabel: '二审合计', highlight: true, scale: 1.14, subtotalFirst: true })}

  ${s.notes ? `<div style="${st({ fontSize: '10px', color: CS.text2, marginTop: '8px', lineHeight: '1.6' })}">备注：${esc(s.notes)}</div>` : ''}

  <!-- 测算口径：三行，只写「这几个数怎么来的」，不是法律依据全文（全文在 --full 版） -->
  <div style="${st({ marginTop: '14px', padding: '9px 14px', background: CS.head, border: `1px solid ${CS.border}`, borderRadius: '6px', fontSize: '9.8px', lineHeight: '1.62', color: CS.text2 })}">
    <div style="${st({ fontWeight: 700, color: CS.text, marginBottom: '3px' })}">◆ 测算口径</div>
    <div>法院诉讼费：《诉讼费用交纳办法》（国务院令第 481 号）第十三条、第十四条，按标的额超额累进；一审、上诉均<b>按普通程序全额计</b>，简易程序、调解或撤诉结案减半（第十五条、第十六条）。</div>
    <div>律师费：${esc(s.lawyerRule ?? '按委托合同约定')}；二审按曾代理一审再代理二审的通行做法，以一审标准减半。</div>
    <div>保全保险费为市场调节价，费率以承保机构实际报价为准；公告费、公证费、差旅费以实际发生额为准。</div>
  </div>

  <div style="${st({ flex: '1 1 auto', minHeight: '12px' })}"></div>
  <div style="${st({ marginTop: '12px', paddingTop: '8px', borderTop: `1px solid ${CS.border}`, fontSize: '9px', lineHeight: '1.55', color: CS.text3 })}">${esc(foot)}</div>
</div>
</body></html>`;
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
  /* 这里只放一句：完整版的法律依据段已经很密，整段 lawyerRule 会把 A4 顶破 2px。
     完整说明在简版的「测算口径」区块里。 */
  const localBasis = s.jurisdiction ? (() => {
    const r = lawyerFee(s.amount, s.jurisdiction);
    return `<b style="color:${CS.text2}">地方标准（管辖地：${esc(s.jurisdiction)}）：</b>${esc(briefBasis(r))}<br>`;
  })() : '';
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
    ${s.subject?.trim() ? `<div style="${st({ fontSize: '13px', fontWeight: 700, opacity: '0.95', marginTop: '4px' })}">项目主题：${esc(s.subject.trim())}</div>` : ''}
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

  <!-- 总计带（4 列：合计诉讼费用 / 合计律师费用 / 一审 + 二审合计 / 占比）——放表前，先给结论 -->
  <div style="${st({ display: 'flex', alignItems: 'center', background: CS.primarySoft, borderRadius: '8px', padding: '12px 16px', marginTop: '10px', gap: '14px' })}">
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
      <div style="${st({ fontSize: '10px', color: CS.text2 })}">一审 + 二审合计</div>
      <div style="${st({ fontSize: '19px', fontWeight: 800, color: CS.primary, lineHeight: '1.2', whiteSpace: 'nowrap' })}">${esc(money(total))} <span style="${st({ fontSize: '11px', fontWeight: 400, color: CS.text2 })}">元</span></div>
    </div>
    <div style="${st({ textAlign: 'right' })}">
      <div style="${st({ fontSize: '10px', color: CS.text2 })}">诉讼成本占比（÷标的额）</div>
      <div style="${st({ fontSize: '19px', fontWeight: 800, color: CS.primary, lineHeight: '1.2' })}">${esc(percent(ratio * 100))}%</div>
    </div>
  </div>

  <!-- 一审 / 二审：合计行在表首，明细在其下 -->
  ${feeTable(s.first, s.amount, total, '一审费用', firstSum, { subtotalLabel: '一审合计', highlight: true, subtotalFirst: true })}
  ${feeTable(s.second, s.amount, total, '二审费用（若有）', secondSum, { subtotalLabel: '二审合计', highlight: true, subtotalFirst: true })}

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
