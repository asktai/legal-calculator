/**
 * 一键测算：诉讼场景模板。
 *
 * 目的：把「起诉要花多少钱」这件事，从「用户自己挑十几个计算器挨个填」
 * 变成「选一个案件类型 + 填几个关键字段 → 一键算出整套费用 + 出报告」。
 *
 * 设计边界（务必守住）：
 * 1. 模板只声明「算哪些项 + 每项的特殊参数」，通用填值逻辑统一在函数里做，
 *    避免四套模板各写一遍标的额/律师费/留空规则，日后改一处漏三处。
 * 2. 标的额靠 isCaseAmount 标记自动灌进每个细项——与页头标的额工具条同一套机制，
 *    不另造轮子。
 * 3. 律师费按管辖地走省级规则自动测算（lawyerFee）；鉴定费等无法从标的额推出的，
 *    保留默认值但标注「需核实」，绝不假装算准。
 * 4. 法律费用口径敏感：本文件只负责组织计算与报告，不新增任何费率规则，
 *    所有金额都来自既有计算器 / core，避免规则分叉。
 */
import { getCalculator, defaultValues, ALL_CALCULATORS } from './calculators';
import type { CalcValues } from './types';
import { lawyerFee } from './lawyerFee';
import { money } from './format';
import type { CostSheetInput, CostLine } from './costSheet';
import type { ReportItem } from './report';
import { overrideOf, type LineOverrides } from './lineOverrides';

/* ───────────────────────── 模板定义 ───────────────────────── */

/** 一个细项在模板里的配置 */
export interface QuickItem {
  /** 计算器 id */
  calcId: string;
  /**
   * 覆盖默认值（除标的额外的特殊参数）。
   * 标的额一律由 isCaseAmount 自动灌入，不在这里写，避免与用户输入冲突。
   */
  overrides?: CalcValues;
  /** 该项金额是否无法自动测算、需用户核实（如鉴定费按实际项目收费） */
  needsVerify?: boolean;
  /** 展示名（缺省用计算器名） */
  label?: string;
}

export interface QuickTemplate {
  id: string;
  name: string;
  /** 一句话说明这套组合适合什么案件 */
  desc: string;
  /** 默认标的额（用户未填时的起始值） */
  defaultAmount: number;
  /** 默认是否申请财产保全（影响保全费/担保费是否纳入） */
  preserve: boolean;
  items: QuickItem[];
}

/**
 * 四套诉讼场景模板。
 * 选取依据：覆盖最常见的四类财产争议 + 一类非财产争议，细项按实务中「必然发生」与「常见发生」取舍。
 * 不把公告/公证/评估等低频项塞进模板——那会让一键结果虚高，反而误导。
 */
export const QUICK_TEMPLATES: QuickTemplate[] = [
  {
    id: 'property',
    name: '普通财产纠纷',
    desc: '借款、欠款、合同违约等金钱给付案件，含保全与律师费',
    defaultAmount: 500000,
    preserve: true,
    items: [
      { calcId: 'civil-fee', label: '案件受理费' },
      { calcId: 'preservation-fee', label: '财产保全费' },
      { calcId: 'preservation-guarantee-fee', label: '保全担保费' },
      { calcId: 'lawyer-fee', label: '律师费' },
      { calcId: 'execution-fee', label: '执行申请费' },
    ],
  },
  {
    id: 'labor',
    name: '劳动争议',
    desc: '劳动仲裁与劳动诉讼，受理费按件、一般无需保全',
    defaultAmount: 100000,
    preserve: false,
    items: [
      // 必须覆盖 caseType=labor：计算器默认是离婚案件（200 元），
      // 劳动争议依法按件 10 元，不覆盖会算出 20 倍。
      { calcId: 'non-property-fee', label: '法院诉讼费（劳动争议案件受理费·按件）', overrides: { caseType: 'labor' } },
      { calcId: 'lawyer-fee', label: '律师费' },
    ],
  },
  {
    id: 'traffic',
    name: '交通事故',
    desc: '人身损害赔偿，含伤残鉴定（鉴定费需按实际项目核实）',
    defaultAmount: 300000,
    preserve: false,
    items: [
      { calcId: 'civil-fee', label: '案件受理费' },
      { calcId: 'expertise-fee', label: '司法鉴定费', needsVerify: true },
      { calcId: 'lawyer-fee', label: '律师费' },
    ],
  },
  {
    id: 'contract',
    name: '买卖合同 / 借贷',
    desc: '货款催收、民间借贷，含保全、担保与执行全阶段',
    defaultAmount: 800000,
    preserve: true,
    items: [
      { calcId: 'civil-fee', label: '案件受理费' },
      { calcId: 'preservation-fee', label: '财产保全费' },
      { calcId: 'preservation-guarantee-fee', label: '保全担保费' },
      { calcId: 'lawyer-fee', label: '律师费' },
      { calcId: 'execution-fee', label: '执行申请费' },
    ],
  },
];

export function getQuickTemplate(id: string): QuickTemplate | undefined {
  return QUICK_TEMPLATES.find((t) => t.id === id);
}

/**
 * 一致性校验：一键测算模板与计算器标记必须对得上。
 * 返回问题清单（空数组 = 通过）。
 * 约定：被模板引用的计算器应带 inQuickCalc: true；没被引用的不应乱标。
 * 供开发侧/体检脚本调用，不参与运行时渲染。
 */
export function validateQuickCalcConsistency(): string[] {
  const problems: string[] = [];
  const used = new Set<string>();
  for (const t of QUICK_TEMPLATES) {
    for (const it of t.items) {
      used.add(it.calcId);
      if (!getCalculator(it.calcId)) problems.push(`模板 ${t.id} 引用了不存在的计算器：${it.calcId}`);
    }
  }
  for (const id of used) {
    const def = getCalculator(id);
    if (def && !def.inQuickCalc) problems.push(`计算器 ${id} 被模板引用，但未标 inQuickCalc: true`);
  }
  for (const def of ALL_CALCULATORS) {
    if (def.inQuickCalc && !used.has(def.id)) problems.push(`计算器 ${def.id} 标了 inQuickCalc: true，但没有任何模板引用它`);
  }
  return problems;
}

/* ───────────────────────── 输入 ───────────────────────── */

export interface QuickFields {
  /** 涉案标的金额（元） */
  amount: number;
  /** 项目主题（如「XX 与 XX 买卖合同纠纷」），做测算单抬头，随链接还原 */
  subject?: string;
  /** 诉讼管辖地，用于律师费省级规则 */
  jurisdiction?: string;
  /** 原告（我方） */
  plaintiff?: string;
  /** 被告（对方） */
  defendant?: string;
  /** 案号 */
  caseNo?: string;
  /** 案件类型（写进 A4 抬头） */
  caseType?: string;
}

/** 一键测算的一条费用明细：金额 + 两种占比。占比都是百分数（0—100）。 */
export interface QuickLine {
  label: string;
  calcId: string;
  value: number;
  /** 手工填报的金额（覆盖自动测算值）；null = 仍用自动值 */
  manual: number | null;
  /** 自动测算值（未被覆盖时的原始金额），供面板显示当前有效值 */
  autoValue: number;
  needsVerify: boolean;
  /** 归属审级：一审 / 二审（二审均为预估值） */
  stage: 'first' | 'second';
  /** 占全部费用合计的百分比；需核实项不计入合计，为 null */
  pctOfTotal: number | null;
  /** 占涉案标的额的百分比 */
  pctOfAmount: number | null;
}

/** 审级小计：一审 / 二审各自合计 + 占比 */
export interface QuickStage {
  key: 'first' | 'second';
  name: string;
  total: number;
  pctOfTotal: number | null;
  pctOfAmount: number | null;
}

/* ───────────────────────── 生成 ───────────────────────── */

/** 把一个细项的 values 填好：默认值打底 → 灌标的额 → 应用模板覆盖 */
function fillValues(item: QuickItem, tpl: QuickTemplate, fields: QuickFields): CalcValues {
  const def = getCalculator(item.calcId);
  if (!def) throw new Error(`模板引用了不存在的计算器「${item.calcId}」`);
  const values: CalcValues = { ...defaultValues(def) };

  // 标的额：所有带 isCaseAmount 的字段统一灌入（与页头工具条同一口径）
  if (def.fields.some((f) => f.isCaseAmount)) {
    for (const f of def.fields) {
      if (f.isCaseAmount) values[f.key] = fields.amount;
    }
  }

  // 保全开关：模板声明是否保全；不保全时把相关计算器排除在模板外，这里只处理带 preserve 字段的
  if ('preserve' in values && values.preserve !== undefined) {
    values.preserve = tpl.preserve;
  }

  // 管辖地：律师费计算器用 jurisdiction 字段走省级规则
  if (item.calcId === 'lawyer-fee' && fields.jurisdiction && 'jurisdiction' in values) {
    values.jurisdiction = fields.jurisdiction;
  }

  return { ...values, ...(item.overrides ?? {}) };
}

/** 一键测算结果 */
export interface QuickPlan {
  templateId: string;
  templateName: string;
  fields: QuickFields;
  /** 预填好的报告项（可直接加入报告中心） */
  items: ReportItem[];
  /** A4 测算单输入（可直接喂 costSheetHtml） */
  costSheet: CostSheetInput;
  /** 费用明细（给 UI 展示）：名称 + 金额 + 两种占比 + 审级 + 是否需核实 */
  lines: QuickLine[];
  /** 一审 / 二审小计（面板、分享、A4 共用同一组分口径） */
  stages: QuickStage[];
  /** 合计 = 一审 + 二审（不含需核实项，避免虚高） */
  total: number;
  /** 律师费取数口径说明 */
  lawyerNote: string;
}

/**
 * 按模板和关键字段生成完整测算方案。
 * 标的额必填且为正数，其余字段可空。
 */
export function buildQuickPlan(templateId: string, fields: QuickFields, overrides: LineOverrides = {}): QuickPlan {
  const tpl = getQuickTemplate(templateId);
  if (!tpl) throw new Error(`未知的场景模板「${templateId}」`);
  if (!Number.isFinite(fields.amount) || fields.amount <= 0) {
    throw new Error('标的额必须是正数');
  }

  const items: ReportItem[] = [];
  const lines: QuickPlan['lines'] = [];
  let total = 0;
  let lawyerNote = '';

  const parties = [
    ...(fields.plaintiff?.trim() ? [{ name: fields.plaintiff.trim(), role: '原告', side: 'us' as const }] : []),
    ...(fields.defendant?.trim() ? [{ name: fields.defendant.trim(), role: '被告', side: 'opposite' as const }] : []),
  ];

  for (const item of tpl.items) {
    const def = getCalculator(item.calcId);
    if (!def) continue;
    const values = fillValues(item, tpl, fields);
    const out = def.calc(values as never);
    const raw = Number(String(out.main.value).replace(/,/g, ''));
    const autoValue = Number.isFinite(raw) ? raw : 0;

    // 手工填报优先：有覆盖就用手工值，并视为「已核实」计入合计。
    // 自动值仍保留在 autoValue，供面板显示「自动 X 元 → 手工 Y 元」对照。
    const manual = overrideOf(overrides, item.calcId);
    const value = manual ?? autoValue;
    const needsVerify = manual === null && !!item.needsVerify;
    const note = manual !== null
      ? `本项按手工填报金额 ${money(manual)} 元计入（自动测算为 ${money(autoValue)} 元）`
      : item.needsVerify ? '本项按默认参数估算，实际金额需按具体情况核实' : undefined;

    items.push({
      calcId: item.calcId,
      values,
      title: item.label ?? def.name,
      parties: parties.length ? parties : undefined,
      date: undefined,
      note,
      manualAmount: manual ?? undefined,
    });
    lines.push({
      label: item.label ?? def.name,
      calcId: item.calcId,
      value,
      manual,
      autoValue,
      needsVerify,
      stage: 'first',
      pctOfTotal: null,
      pctOfAmount: null,
    });
    // 需核实项不计入合计，避免给出虚高的「总成本」；手工填报已核实，正常计入
    if (!needsVerify) total += value;

    if (item.calcId === 'lawyer-fee') {
      const lr = lawyerFee(fields.amount, fields.jurisdiction);
      lawyerNote = lr.basis || '';
    }
  }

  /* 二审预估：按「面板自己的一审数」推。
     上诉受理费 = 面板一审受理费（第十七条同标准）；二审律师费 = 一审律师费 ÷ 2（行业通行）。
     标「预估」但不标 needsVerify：计入合计，与鉴定费那种「需核实、不计入」是两回事。 */
  const firstFee = lines.find((l) => l.calcId === 'civil-fee')?.value
    ?? lines.find((l) => l.calcId === 'non-property-fee')?.value
    ?? 0;
  const firstLawyer = lines.find((l) => l.calcId === 'lawyer-fee')?.value ?? 0;
  const appealFeeLabel = '法院诉讼费（上诉受理费·预估）';
  const appealLawyerLabel = '律师费（二审·预估，按一审减半）';
  if (firstFee > 0) {
    lines.push({ label: appealFeeLabel, calcId: 'civil-fee', value: firstFee, manual: null, autoValue: firstFee, needsVerify: false, stage: 'second', pctOfTotal: null, pctOfAmount: null });
    total += firstFee;
  }
  if (firstLawyer > 0) {
    const appealLawyer = Math.round((firstLawyer / 2) * 100) / 100;
    lines.push({ label: appealLawyerLabel, calcId: 'lawyer-fee', value: appealLawyer, manual: null, autoValue: appealLawyer, needsVerify: false, stage: 'second', pctOfTotal: null, pctOfAmount: null });
    total += appealLawyer;
  }

  /* 两种占比：占总费用（合计，不含需核实项）与占涉案标的额。
     合计确定后统一回填；需核实项不进合计，占总费用记 null，只在占标的上给参考值。 */
  for (const l of lines) {
    l.pctOfTotal = !l.needsVerify && total > 0 ? (l.value / total) * 100 : null;
    l.pctOfAmount = fields.amount > 0 ? (l.value / fields.amount) * 100 : null;
  }

  /* A4 测算单：直接用「面板已经算好的 lines」构造，不再调 buildCostSheet 另算一遍。
     这是两端数值彻底同源的关键——A4 与面板共用同一批金额，天然相等，
     且四套模板各自的细项差异（劳动争议无保全、交通事故含鉴定）都会体现在 A4 上。
     label 必须保留 A4 分类关键词（律师费/法院诉讼费/保全），否则 feeCategorySums 会失效。 */
  const firstLines: CostLine[] = lines
    .filter((l) => l.stage === 'first')
    .map((l) => ({
      // 只有财产案件受理费需要补「法院诉讼费」前缀让 A4 分类识别；
      // 劳动争议那项 label 已带括号，再套一层就成「（案件受理费（按件））」了。
      label: l.calcId === 'civil-fee' ? `法院诉讼费（${l.label}）` : l.label,
      // 需核实项置 null：A4 显示「—」占位，不计入合计，与面板口径一致
      value: l.needsVerify ? null : l.value,
      // 手工填报的细项在 A4 上标明口径，避免呈批时误以为是法定标准算出来的
      hint: l.manual !== null ? '手工填报' : undefined,
    }));
  const secondLines: CostLine[] = lines
    .filter((l) => l.stage === 'second')
    .map((l) => ({ label: l.label, value: l.value }));

  /* 审级小计：一审 = 非预估值之和，二审 = 预估值之和，两者相加就是 total。
     需核实项不计入，与 total 口径一致。 */
  const firstTotal = firstLines.reduce((s, l) => s + (l.value ?? 0), 0);
  const secondTotal = secondLines.reduce((s, l) => s + (l.value ?? 0), 0);
  const stagePct = (v: number): QuickStage => ({
    key: 'first',
    name: '一审',
    total: v,
    pctOfTotal: total > 0 ? (v / total) * 100 : null,
    pctOfAmount: fields.amount > 0 ? (v / fields.amount) * 100 : null,
  });
  const stages: QuickStage[] = [
    { ...stagePct(firstTotal), key: 'first', name: '一审' },
    { ...stagePct(secondTotal), key: 'second', name: '二审（预估）' },
  ];

  const costSheet: CostSheetInput = {
    title: '诉讼成本测算单',
    subject: fields.subject?.trim(),
    plaintiff: fields.plaintiff?.trim() || '（未填写）',
    defendant: fields.defendant?.trim() || '（未填写）',
    caseNo: fields.caseNo?.trim(),
    caseType: fields.caseType?.trim() || tpl.name,
    jurisdiction: fields.jurisdiction?.trim() || '',
    amount: fields.amount,
    principal: null,
    interest: null,
    first: firstLines,
    second: secondLines,
    notes: `场景模板：${tpl.name}。金额按预设计算器测算，二审为预估值，鉴定费等标注「需核实」项以实际报价为准。`,
    lawyerRule: lawyerNote || undefined,
    date: new Date().toISOString().slice(0, 10),
  };

  return {
    templateId: tpl.id,
    templateName: tpl.name,
    fields,
    items,
    costSheet,
    lines,
    stages,
    total,
    lawyerNote,
  };
}
