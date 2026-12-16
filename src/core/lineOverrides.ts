/**
 * 细项手工金额覆盖表 —— 一键测算面板与独立计算器「双向同步」的单一真源。
 *
 * 背景：一键测算面板里每个细项的金额由计算器按标的额自动算出。律师实务中常有
 * 「这一项就按我报的价 / 法院实际收的数」的情况（如律师费议价、鉴定费报价）。
 * 因此需要允许手工填报某个细项的金额，并让这个数在三处说同一句话：
 *   1. 一键测算面板（手工值覆盖自动值，占比 / 小计 / 合计随之重算）
 *   2. A4 测算单、报告中心、分享测算单（都从同一份 plan 派生，天然一致）
 *   3. 对应的独立计算器（打开即显示手工值；在计算器里重新测算会回流覆盖）
 *
 * 存储：localStorage，按计算器 id 索引。只存有效正数；0 / 负数 / 非数一律视为
 * 「未覆盖」，退回自动测算值（避免把非法值写进合计）。
 *
 * 保全两项（财产保全费、财产保全担保费）特殊：以手工填写为准，且不反向同步到
 * 标的额——它们的保全财产数额常与案件标的额不同，改它不该改写全局标的额。
 */
export type LineOverrides = Record<string, number>;

const STORE = 'legal-calculator.line-overrides';

/** 手工填报后不参与「回写标的额」的计算器 id */
export const MANUAL_ONLY_CALCS = ['preservation-fee', 'preservation-guarantee-fee'] as const;

export function isManualOnly(calcId: string): boolean {
  return (MANUAL_ONLY_CALCS as readonly string[]).includes(calcId);
}

/** 只接受有限正数；其余一律视为「未覆盖」 */
export function validOverride(v: unknown): number | null {
  const n = typeof v === 'string' ? Number(String(v).replace(/,/g, '')) : Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** 读回手工覆盖表；隐私模式 / 旧数据非法值静默丢弃 */
export function loadLineOverrides(): LineOverrides {
  try {
    const raw = localStorage.getItem(STORE);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: LineOverrides = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      const n = validOverride(v);
      if (n !== null) out[k] = n;
    }
    return out;
  } catch {
    return {};
  }
}

/** 持久化；写入失败静默降级（仅本会话生效） */
export function saveLineOverrides(o: LineOverrides): void {
  try {
    localStorage.setItem(STORE, JSON.stringify(o));
  } catch {
    /* 隐私模式禁用 localStorage 时静默降级 */
  }
}

/** 取某项手工金额；无覆盖返回 null */
export function overrideOf(o: LineOverrides, calcId: string): number | null {
  return validOverride(o[calcId]);
}

/** 设置 / 清除某项手工金额（null 或非法值 = 清除），返回新对象以配合 useState */
export function withOverride(o: LineOverrides, calcId: string, amount: number | null): LineOverrides {
  const next = { ...o };
  const n = validOverride(amount);
  if (n === null) delete next[calcId];
  else next[calcId] = n;
  return next;
}
