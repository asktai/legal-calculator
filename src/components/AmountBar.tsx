import { useCallback, useEffect, useRef, useState, type Ref } from 'react';
import { AMOUNT_PRESETS } from '../core/types';
import { copyText } from '../core/report';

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
  /** 3.11.0：挂到外壳节点上，详情页要量这张卡的高度给下面的吸顶结果条让位 */
  barRef?: Ref<HTMLDivElement>;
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
export function AmountBar({ amount, onChange, appliesHere, fieldLabel, sharedCount, barRef }: Props) {
  const [hint, setHint] = useState<string | null>(null);
  const hintTimer = useRef<number | null>(null);

  /**
   * 折叠状态：记住上次选择，默认展开。
   * 卡片吸顶后，快捷金额那排加上说明把卡片撑得很高，在小屏嵌入场景里
   * 会压住下面的「开始测算」与计算参数。收起后只留金额输入行，不再挡内容。
   * localStorage 不可用时（隐私模式）本次仍生效，只是不记住。
   */
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('legal-calculator.amount-bar.collapsed') === '1';
    } catch {
      return false;
    }
  });

  const toggleCollapsed = useCallback(() => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('legal-calculator.amount-bar.collapsed', next ? '1' : '0');
      } catch {
        /* 隐私模式禁用 localStorage：本次生效，不持久化 */
      }
      return next;
    });
  }, []);

  /** 操作反馈：复制/粘贴的结果要当场告诉用户，否则按了没反应像是坏了 */
  const flash = useCallback((msg: string) => {
    setHint(msg);
    if (hintTimer.current !== null) window.clearTimeout(hintTimer.current);
    hintTimer.current = window.setTimeout(() => setHint(null), 2200);
  }, []);

  useEffect(
    () => () => {
      if (hintTimer.current !== null) window.clearTimeout(hintTimer.current);
    },
    [],
  );

  /** 复制标的额——纯数字，方便直接粘到别处（微信、终端、另一个页面） */
  const handleCopy = async () => {
    if (amount === null) {
      flash('尚未设定标的额，无可复制内容');
      return;
    }
    const ok = await copyText(String(amount));
    flash(ok ? `已复制 ${amount.toLocaleString('zh-CN')}` : '复制失败，请手动选中输入框内容');
  };

  /**
   * 从剪贴板粘贴金额。
   *
   * 移动端浏览器对剪贴板读取限制多（多数要求用户手势 + 部分内核直接拒绝），
   * 所以这里做两层兜底：先试 navigator.clipboard.readText()，
   * 不行就用隐藏 textarea + execCommand('paste')，再不行提示用户手动输入。
   */
  const handlePaste = async () => {
    const text = await readClipboardText();
    if (text === null) {
      flash('当前浏览器不允许读取剪贴板，请长按输入框手动粘贴');
      return;
    }
    const parsed = parseAmountText(text);
    if (parsed === null) {
      flash(`剪贴板内容不是有效金额：${text.slice(0, 20)}`);
      return;
    }
    onChange(parsed);
    flash(`已粘贴 ${parsed.toLocaleString('zh-CN')}`);
  };

  const handleClear = () => {
    onChange(null);
    flash('已清空标的额');
  };

  return (
    <div ref={barRef} className={`amount-bar${appliesHere ? ' applies' : ''}${collapsed ? ' collapsed' : ''}`}>
      {/* 右上角折叠按钮：位置固定在卡片顶部，不随内容排布漂移 */}
      <button
        type="button"
        className="amount-bar-toggle"
        onClick={toggleCollapsed}
        aria-expanded={!collapsed}
        title={collapsed ? '展开快捷金额与说明' : '收起快捷金额与说明（避免挡住下方内容）'}
      >
        {collapsed ? '展开' : '收起'}
      </button>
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
        {/* 复制 / 粘贴 / 清除 三个按钮紧跟输入框：
            标的额最常见的两个动作是「从别处搬进来」和「把结果搬出去」，
            按钮离输入框越近，这两步越省事；放到快捷档位后面反而要跨过一排 chip。 */}
        <div className="amount-bar-tools">
          <button type="button" className="amt-tool" onClick={handleCopy} title="复制当前标的额数值">
            复制
          </button>
          <button type="button" className="amt-tool" onClick={handlePaste} title="从剪贴板粘贴金额">
            粘贴
          </button>
          <button
            type="button"
            className="amt-tool amt-tool-danger"
            onClick={handleClear}
            disabled={amount === null}
            title="清空标的额"
          >
            清除
          </button>
        </div>
      </div>

      <div className="amount-bar-presets">
        <span className="qa-label">快捷</span>
        {AMOUNT_PRESETS.map((p) => (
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
      </div>

      {hint && <div className="amount-bar-hint">{hint}</div>}

      {sharedCount > 1 && (
        <div className="amount-bar-note">
          全站共用这一个数 · {sharedCount} 个计算器自动同步，改一处各页都跟着变
        </div>
      )}
    </div>
  );
}

/**
 * 读取剪贴板文本（尽力而为）。
 *
 * 第一层：navigator.clipboard.readText()——现代浏览器，需要用户手势与权限。
 * 第二层：隐藏 textarea + execCommand('paste')——老内核可用，但多数已无效。
 * 都不行时返回 null，由调用方提示用户手动粘贴。
 */
async function readClipboardText(): Promise<string | null> {
  try {
    if (navigator.clipboard?.readText) {
      const t = await navigator.clipboard.readText();
      if (t) return t;
    }
  } catch {
    /* 权限被拒或内核不支持 → 走兜底 */
  }
  try {
    const ta = document.createElement('textarea');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('paste');
    document.body.removeChild(ta);
    if (ok) return ta.value;
  } catch {
    /* 老内核也拒绝 → 返回 null */
  }
  return null;
}

/**
 * 解析剪贴板里的金额文本。
 *
 * 现实里贴过来的不止是「500000」，还有从聊天窗口复制来的
 * 「500000元」「50万」「1,200,000」「￥500000」「50 万元」等形态，
 * 所以这里做一次宽松清洗：去掉货币符号与空白，识别「万/亿」后缀。
 */
export function parseAmountText(raw: string): number | null {
  const text = (raw ?? '').trim();
  if (!text) return null;

  // 去掉货币符号、千分位逗号、全角空格与单位字
  let s = text.replace(/[,\s，　￥¥$]/g, '').replace(/元整|元|人民币|块/g, '');
  if (!s) return null;

  // 识别「万 / 亿」后缀
  let multiplier = 1;
  if (/亿$/.test(s)) {
    multiplier = 100_000_000;
    s = s.replace(/亿$/, '');
  } else if (/万$/.test(s)) {
    multiplier = 10_000;
    s = s.replace(/万$/, '');
  }

  // 只接受纯数字（允许小数，如「1.5万」）
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s) * multiplier;
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(n);
}
