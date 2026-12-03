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
export type FieldType = 'money' | 'number' | 'percent' | 'select' | 'date' | 'switch';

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

/**
 * 快捷金额档位（元）。
 *
 * 用途不是「精确填写」，而是**先把量级摸清**：换了标的额，受理费、保全费、
 * 律师费的档位差异往往比小数点更重要。所以档位刻意跨越几个费率断点——
 * 1 万（小额诉讼区间）、10 万（保全费 0.5% 起征点即 10 万以上部分）、
 * 50 万与 100 万（受理费累进换档区间）、1000 万（保全费封顶早已触发）。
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
 * 全量快捷档位，按量级分组。
 *
 * 分组不是为了好看，是**因为档位太多了**：38 个 chip 挤在一行里既读不出
 * 量级递进，也没法扫视。律师看标的额时脑子里是分档的——「十万级」「百万级」
 * 「千万级」——所以界面也按这个思路分档，一眼能看到递进关系。
 *
 * 档位取值以「万」为单位，覆盖 1 万 ~ 20000 万（2 亿）。选这些数不是随手凑，
 * 而是对齐了实务里常见的费率断点与谈判心理价位（1/2/5/8/9、12/15/18/20、
 * 25/30/40、100/120/150/200/300/400/500/600/800、1000/1500/2000/3000/
 * 5000/8000/9000/10000/15000/20000 万）。
 */
export const AMOUNT_PRESET_GROUPS: readonly { group: string; items: AmountPreset[] }[] = [
  {
    group: '10 万以下',
    items: [
      { value: 10_000, label: '1 万', title: '10,000 元' },
      { value: 20_000, label: '2 万', title: '20,000 元' },
      { value: 50_000, label: '5 万', title: '50,000 元' },
      { value: 60_000, label: '6 万', title: '60,000 元' },
      { value: 80_000, label: '8 万', title: '80,000 元' },
      { value: 90_000, label: '9 万', title: '90,000 元' },
    ],
  },
  {
    group: '10 万 – 100 万',
    items: [
      { value: 100_000, label: '10 万', title: '100,000 元' },
      { value: 120_000, label: '12 万', title: '120,000 元' },
      { value: 150_000, label: '15 万', title: '150,000 元' },
      { value: 180_000, label: '18 万', title: '180,000 元' },
      { value: 200_000, label: '20 万', title: '200,000 元' },
      { value: 250_000, label: '25 万', title: '250,000 元' },
      { value: 300_000, label: '30 万', title: '300,000 元' },
      { value: 400_000, label: '40 万', title: '400,000 元' },
      { value: 500_000, label: '50 万', title: '500,000 元' },
      { value: 600_000, label: '60 万', title: '600,000 元' },
      { value: 800_000, label: '80 万', title: '800,000 元' },
    ],
  },
  {
    group: '100 万 – 1000 万',
    items: [
      { value: 1_000_000, label: '100 万', title: '1,000,000 元' },
      { value: 1_200_000, label: '120 万', title: '1,200,000 元' },
      { value: 1_500_000, label: '150 万', title: '1,500,000 元' },
      { value: 2_000_000, label: '200 万', title: '2,000,000 元' },
      { value: 3_000_000, label: '300 万', title: '3,000,000 元' },
      { value: 4_000_000, label: '400 万', title: '4,000,000 元' },
      { value: 5_000_000, label: '500 万', title: '5,000,000 元' },
      { value: 6_000_000, label: '600 万', title: '6,000,000 元' },
      { value: 8_000_000, label: '800 万', title: '8,000,000 元' },
    ],
  },
  {
    group: '1000 万 – 1 亿',
    items: [
      { value: 10_000_000, label: '1000 万', title: '10,000,000 元' },
      { value: 15_000_000, label: '1500 万', title: '15,000,000 元' },
      { value: 20_000_000, label: '2000 万', title: '20,000,000 元' },
      { value: 30_000_000, label: '3000 万', title: '30,000,000 元' },
      { value: 50_000_000, label: '5000 万', title: '50,000,000 元' },
      { value: 80_000_000, label: '8000 万', title: '80,000,000 元' },
      { value: 90_000_000, label: '9000 万', title: '90,000,000 元' },
    ],
  },
  {
    group: '1 亿以上',
    items: [
      { value: 100_000_000, label: '1 亿', title: '100,000,000 元' },
      { value: 150_000_000, label: '1.5 亿', title: '150,000,000 元' },
      { value: 200_000_000, label: '2 亿', title: '200,000,000 元' },
    ],
  },
];

/**
 * 内联常驻的快捷档位——工具条第一屏只显示这几个。
 *
 * 选它们是因为它们几乎覆盖八成的手工输入习惯：1 万 / 10 万 / 50 万 / 100 万 /
 * 500 万 / 1000 万 / 1 亿。其余 31 档收进「更多档位」面板，按量级分组展开。
 *
 * 全量放在面板里而不是全铺在工具条上：工具条是 sticky 的，铺满 38 个 chip
 * 会把首屏全吃掉，结果面板被顶到屏幕以下——那又变成「不像计算器」了。
 */
export const QUICK_AMOUNT_PRESETS: readonly AmountPreset[] = [
  AMOUNT_PRESET_GROUPS[0].items[0], // 1 万
  AMOUNT_PRESET_GROUPS[1].items[0], // 10 万
  AMOUNT_PRESET_GROUPS[1].items[8], // 50 万
  AMOUNT_PRESET_GROUPS[2].items[0], // 100 万
  AMOUNT_PRESET_GROUPS[2].items[6], // 500 万
  AMOUNT_PRESET_GROUPS[3].items[0], // 1000 万
  AMOUNT_PRESET_GROUPS[4].items[0], // 1 亿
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
}
