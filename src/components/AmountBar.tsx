import { QUICK_AMOUNT_PRESETS } from '../core/types';
import { AmountPresetPanel } from './AmountPresetPanel';

interface Props {
  /** 当前案件标的额（元）；null = 尚未设定 */
  amount: number | null;
  /** 修改标的额。传 null 表示清空 */
  onChange: (amount: number | null) => void;
  /**
   * 本页是否消费这个标的额。
   * true  = 本页有字段用它，显示「本页与之同步」
   * false = 只是全站入口（首页），显示「供各计算器共用」
   */
  appliesHere: boolean;
  /** 本页对应的字段名，如「争议标的额」；不消费时为 null */
  fieldLabel: string | null;
  /** 参与共用的计算器数量 */
  sharedCount: number;
}

/**
 * 案件标的额工具条——常驻页面顶部。
 *
 * 为什么放顶部而不是留在表单里：
 * 标的额是**一个案件只有一个**的数，却在受理费、律师费、诉讼成本总览、
 * 单案件法务成本等 6 个计算器里各填一遍。填一次、其余页面自动带上，
 * 是这类「同案多测算」工具的基本要求。放在表单中间，用户得先滚到
 * 那个红框才知道自己填过什么；放在顶部，一路都看得见、点得着。
 *
 * 为什么只管标的额，不管别的参数：
 * 费率、管辖地、是否申请保全这些**逐项可议**，按案逐项定；
 * 只有标的额是案件级常量，值得全局共用。共用得越多越容易填错。
 */
export function AmountBar({ amount, onChange, appliesHere, fieldLabel, sharedCount }: Props) {
  const presets = QUICK_AMOUNT_PRESETS;

  return (
    <div className={`amount-bar${appliesHere ? ' applies' : ''}`}>
      <div className="amount-bar-main">
        <div className="amount-bar-label">
          <b>案件标的额</b>
          <span>
            {appliesHere
              ? `本页「${fieldLabel}」与之同步`
              : '全站共用 · 受理费、律师费、诉讼成本总览等各页都用它'}
          </span>
        </div>
        <div className="amount-bar-input">
          <input
            type="number"
            value={amount ?? ''}
            placeholder="未设定"
            onChange={(e) => {
              const raw = e.target.value;
              if (raw === '') return onChange(null);
              const n = Number(raw);
              onChange(Number.isFinite(n) && n > 0 ? n : null);
            }}
            aria-label="案件标的额"
          />
          <span className="amount-bar-unit">元</span>
        </div>
      </div>

      <div className="amount-bar-presets">
        <span className="qa-label">快捷</span>
        {presets.map((p) => (
          <button
            type="button"
            key={p.value}
            className={`qa-chip${amount === p.value ? ' on' : ''}`}
            title={`设为 ${p.title}`}
            onClick={() => onChange(p.value)}
          >
            {p.label}
          </button>
        ))}
        {/* 其余 31 档收进浮层：铺满会把 sticky 工具条撑到三行，首屏全被吃掉 */}
        <AmountPresetPanel amount={amount} onPick={onChange} />
        {amount !== null && (
          <button type="button" className="amount-bar-clear" onClick={() => onChange(null)}>
            清除
          </button>
        )}
      </div>

      {sharedCount > 1 && (
        <div className="amount-bar-note">
          全站共用这一个数 · {sharedCount} 个计算器自动同步，改一处各页都跟着变
        </div>
      )}
    </div>
  );
}
