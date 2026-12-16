/**
 * 法律计算器 —— 核心类型契约
 *
 * 该文件不依赖任何 UI 框架，可被网页端、命令行（CLI）、后端服务或 AI 技能包直接复用。
 * 新增一个计算器只需：写一个满足 CalculatorDef 的对象，并注册进 registry。
 */

/** 计算器所属大类 */
export type CategoryId =
  | 'litigation' // 诉讼费用
  | 'interest' // 利息与违约金
  | 'labor' // 劳动争议
  | 'limitation' // 时效与期限
  | 'tax' // 税务
  | 'travel' // 差旅费用
  | 'legalcost'; // 法务成本

export interface Category {
  id: CategoryId;
  name: string;
  desc: string;
  accent: string;
}

/** 表单字段类型 */
export type FieldType = 'money' | 'number' | 'percent' | 'select' | 'date' | 'switch' | 'text';

export interface FieldOption {
  label: string;
  value: string | number;
}

export interface FieldDef {
  /** 取值键名，计算结果输入对象中的 key */
  key: string;
  label: string;
  type: FieldType;
  /** 单位后缀，如 元 / 天 / % */
  unit?: string;
  placeholder?: string;
  /** 输入框下方的浅色说明 */
  hint?: string;
  /** 必填项：未填时拦截测算并聚焦，不参与计算时（visibleWhen=false）自动免填 */
  required?: boolean;
  /** 必填原因：渲染在字段上方，说明「为什么要填」，不是重复报错 */
  requiredHint?: string;
  /** 未填时的报错文案；不填则用通用文案 */
  requiredMessage?: string;
  defaultValue?: string | number | boolean;
  /** type 为 select 时必填 */
  options?: FieldOption[];
  /** 数值步长 */
  step?: number;
  min?: number;
  max?: number;
  /** 条件显隐：返回 false 时该字段不渲染、不参与计算 */
  visibleWhen?: (values: CalcValues) => boolean;
  /**
   * 方案比对中「固定不变」的字段（项目身份参数，如工资基数、标的额）：
   * 比对页只在这一栏填一次，各方案共用；不标则每个方案各填各的。
   */
  shared?: boolean;
  /** 分组标题，同组字段渲染为一个 section */
  group?: string;
  /**
   * 强调该字段：渲染为红色加粗的显著样式。
   * 只用于「主入口量」——争议标的额这类被本计算器多个分支反复取用的字段，
   * 不是给普通字段随便加重的样式开关。
   */
  emphasis?: boolean;
  /**
   * 该字段是否就是「本案的争议标的额」——即同一案件在受理费、律师费、
   * 保全费、诉讼成本总览各页里反复出现的那一个数。
   *
   * 标了这个字段，本页就与顶部标的额工具条联动：工具条改一处，各页同步。
   *
   * 为什么不用键名去猜（早期版本按 ['amount','principal','value',...] 判断）：
   * 键名不承载语义。'value' 在评估费里是「评估值」（金额，该共享），
   * 在法定期间推算里是「期间长度 15」（天数，绝不该被当成钱）——
   * 同一键名两种量纲，按名字猜必然串味，且错的时候不报错、只是算错。
   * 所以改成由计算器作者显式声明，口径由人负责。
   */
  isCaseAmount?: boolean;
}

/**
 * 找出该计算器里承载「本案争议标的额」的字段。
 *
 * 判定依据是字段自报家门（FieldDef.isCaseAmount），不是键名——
 * 详见 isCaseAmount 的注释：键名不承载语义，按名字猜会串味。
 *
 * 一个计算器最多只应有一个这样的字段；返回 null 表示本页与案件标的额无关
 * （如法定期间推算、差旅费），此时顶部工具条不与之联动。
 */
export function caseAmountField(def: CalculatorDef): FieldDef | null {
  return def.fields.find((f) => f.isCaseAmount) ?? null;
}

/** 字段当前是否参与计算（条件显隐用同一套判定，避免表单和校验各判各的） */
export function isFieldVisible(f: FieldDef, values: CalcValues): boolean {
  return !f.visibleWhen || f.visibleWhen(values);
}

/** 必填值是否为空：undefined、null、纯空白字符串都算未填；0 与 false 不算空 */
export function isRequiredEmpty(value: string | number | boolean | undefined): boolean {
  return value === undefined || value === null || (typeof value === 'string' && value.trim() === '');
}

/**
 * 找出当前参与计算但还没填的必填字段。
 *
 * visibleWhen=false 的字段不参与本次计算，自然也不该拦人——
 * 例如律师费的管辖地只在「按标的额比例」模式下必填。
 */
export function missingRequiredFields(def: CalculatorDef, values: CalcValues): FieldDef[] {
  return def.fields.filter(
    (f) => f.required && isFieldVisible(f, values) && isRequiredEmpty(values[f.key]),
  );
}

/**
 * 快捷金额档位（元）。
 *
 * 用途不是「精确填写」，而是**先把量级摸清**：换了标的额，受理费、保全费、
 * 律师费的档位差异往往比小数点更重要。所以档位刻意落在**费率换档断点**上，
 * 点一下就能立刻看出结果落在哪一档（取数理由见 AMOUNT_PRESETS 的注释）。
 *
 * 只给**金额型**字段提供快捷档位；百分比、天数、工资等量级完全不同的字段不适用。
 */
export interface AmountPreset {
  /** 金额（元） */
  value: number;
  /** 按钮上的文字，如「50 万」 */
  label: string;
  /** 无障碍/悬浮提示，如「500,000 元」 */
  title: string;
}

/**
 * 全量快捷档位——**10 档，全部常驻**。
 *
 * 为什么只有 10 个：档位越多，每个按钮越小越挤，越难一眼扫过去，
 * 反而拖慢「三秒定一个量级」这件事。宁可少而准。
 *
 * 这 10 个不是随手凑的，每一个都落在**实务里的费率换档断点**上，
 * 点一下就能立刻看出结果落在哪一档：
 *
 *   1 万   —— 受理费第 1 档起点（1 万元以下每件 50 元）
 *   10 万  —— 受理费第 2 档起点（1 万–10 万部分 2.5%）；
 *             同时是保全费的分界（超过 10 万的部分按 0.5%）
 *   20 万  —— 受理费第 3 档起点（2%）
 *   50 万  —— 受理费第 4 档起点（1.5%）
 *   100 万 —— 受理费第 5 档起点（1%）
 *   200 万 —— 受理费第 6 档起点（0.9%）
 *   500 万 —— 受理费第 7 档起点（0.8%）
 *   1000 万—— 受理费第 8 档起点（0.7%）
 *   2000 万—— 受理费第 9 档起点（0.6%）
 *   5000 万—— 超 2000 万统一 0.5%，也是常见的谈判大额关口
 *
 * 受理费累进区间（《诉讼费用交纳办法》第十三条）：
 * 不超过 1 万每件 50 元；1 万–10 万 2.5%；10 万–20 万 2%；20 万–50 万 1.5%；
 * 50 万–100 万 1%；100 万–200 万 0.9%；200 万–500 万 0.8%；500 万–1000 万 0.7%；
 * 1000 万–2000 万 0.6%；2000 万以上 0.5%。
 *
 * 律师费侧，《律师服务收费管理办法》的区间是
 * 10 万以下 / 10–100 万 / 100–500 万 / 500–1000 万 / 1000–2000 万 / 2000 万以上，
 * 这 10 档同样覆盖全部换档点。
 */
export const AMOUNT_PRESETS: readonly AmountPreset[] = [
  { value: 10_000, label: '1 万', title: '10,000 元' },
  { value: 100_000, label: '10 万', title: '100,000 元' },
  { value: 200_000, label: '20 万', title: '200,000 元' },
  { value: 500_000, label: '50 万', title: '500,000 元' },
  { value: 1_000_000, label: '100 万', title: '1,000,000 元' },
  { value: 2_000_000, label: '200 万', title: '2,000,000 元' },
  { value: 5_000_000, label: '500 万', title: '5,000,000 元' },
  { value: 10_000_000, label: '1000 万', title: '10,000,000 元' },
  { value: 20_000_000, label: '2000 万', title: '20,000,000 元' },
  { value: 50_000_000, label: '5000 万', title: '50,000,000 元' },
];

/** 同一案件的多套主张 / 测算方案（供报告与比对导出使用） */
export interface CalcOption {
  /** 方案名，如「方案 A 全额主张」 */
  name: string;
  /** 一句话口径说明，写进对比表 */
  note?: string;
  /** 该方案的参数 */
  values: CalcValues;
}

/** 用户输入的原始值集合：key -> 值 */
export type CalcValues = Record<string, string | number | boolean | undefined>;

/** 分步计算明细中的一行 */
export interface StepRow {
  label: string;
  /** 已格式化好的展示值 */
  value: string;
  note?: string;
  /** 是否为关键中间量（加粗高亮） */
  emphasis?: boolean;
}

/** 主结果区块 */
export interface ResultBlock {
  label: string;
  /** 已格式化的展示值 */
  value: string;
  unit?: string;
  /** 次级说明 */
  sub?: string;
}

/** 法条依据引用 */
export interface LegalBasis {
  law: string;
  article?: string;
  text: string;
}

/** 计算器统一输出结构 */
export interface CalcOutput {
  /** 主结果（大号数字展示） */
  main: ResultBlock;
  /** 附加结果区块，如各项赔偿分项 */
  blocks?: ResultBlock[];
  /** 分步计算明细 */
  steps: StepRow[];
  /** 法条依据 */
  basis: LegalBasis[];
  /** 实务提示 */
  tips?: string[];
  /** 免责声明覆盖文案（不填则用全局默认） */
  disclaimer?: string;
}

/** 计算器定义 */
export interface CalculatorDef {
  id: string;
  name: string;
  category: CategoryId;
  /** 一句话说明，用于卡片列表 */
  summary: string;
  /** 单字图标，用于卡片 */
  glyph: string;
  fields: FieldDef[];
  /** 纯函数计算：输入值 -> 输出结构 */
  calc: (values: CalcValues) => CalcOutput;
  /** 关键词，供搜索 */
  keywords?: string[];
  /**
   * 是否纳入「一键测算单」的细项候选。
   * — true：会被 quickCalc 的模板引用（须在 quickCalc 里确实有引用，由 quickCalcConsistency 校验）
   * — 缺省/false：不进入一键测算，只作为独立计算器使用。
   * 加新计算器时先想清楚：要不要进一键测算单？要进就在 quickCalc.ts 的某套模板里加一项，并打上此标记。
   */
  inQuickCalc?: boolean;
}
