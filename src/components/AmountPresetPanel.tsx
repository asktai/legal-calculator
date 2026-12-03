import { useEffect, useRef, useState } from 'react';
import { AMOUNT_PRESET_GROUPS, type AmountPreset } from '../core/types';

interface Props {
  /** 当前金额（元）；null = 未设定 */
  amount: number | null;
  /** 点某个档位 */
  onPick: (value: number) => void;
}

/**
 * 「更多档位」浮层面板——展开全部 38 档，按量级分组。
 *
 * 为什么不直接铺在工具条上：
 * 工具条是 sticky 的，铺满 38 个 chip 要占三行，首屏就被吃光，
 * 结果面板被顶到屏幕以下——那等于把上一轮「不像计算器」的问题又造一遍。
 * 所以工具条只留 7 个高频档常驻，其余的收进这个浮层：点开是覆盖在内容之上的
 * 卡片，不推走任何东西，关掉后工具条高度回到原样。
 *
 * 为什么要分组：
 * 律师看标的额，脑子里是分档的——十万级、百万级、千万级。铺成一长条时
 * 这种递进关系看不见，扫一遍找不到自己要的那一档；按量级分组后，
 * 目标档位的位置是可以预判的。
 */
export function AmountPresetPanel({ amount, onPick }: Props) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  /**
   * 面板不许溢出视口。
   *
   * CSS 用媒体查询在窄屏左对齐、宽屏右对齐，但工具条本身的缩进、
   * 侧栏宽度都会影响按钮位置，纯 CSS 兜不住所有组合。
   * 这里打开时量一次：右侧放不下就改成左对齐，仍放不下就把宽度压到视口内。
   *
   * 坐标换算：面板是 position:absolute，left/right 相对**定位祖先**（.preset-more，
   * position:relative）而非视口。所以要用「视口坐标 − 祖先视口坐标」换算，
   * 直接把 getBoundingClientRect 的值塞进 left 会错位（实测窄屏 left=-357）。
   */
  useEffect(() => {
    if (!open) return;
    const panel = panelRef.current;
    if (!panel) return;
    panel.style.left = '';
    panel.style.right = '';
    const margin = 12;
    const vw = window.innerWidth;
    panel.style.maxWidth = `${vw - margin * 2}px`;

    /** 定位祖先的视口坐标——面板的 left/right 是相对它算的 */
    const anchorLeft = (() => {
      const parent = panel.offsetParent as HTMLElement | null;
      return parent ? parent.getBoundingClientRect().left : 0;
    })();

    const pr = panel.getBoundingClientRect();
    if (pr.right > vw - margin) {
      // 右对齐放不下 → 改成让面板左边缘贴住按钮左边缘
      const btn = btnRef.current;
      const targetLeft = btn ? btn.getBoundingClientRect().left : margin;
      panel.style.left = `${targetLeft - anchorLeft}px`;
      panel.style.right = 'auto';
      const after = panel.getBoundingClientRect();
      if (after.left < margin) {
        panel.style.left = `${margin - anchorLeft}px`;
      }
    }
    const final = panel.getBoundingClientRect();
    if (final.right > vw - margin) {
      panel.style.left = `${Math.max(margin, vw - margin - final.width) - anchorLeft}px`;
    }
  }, [open]);

  // 点击面板外或按 Esc 关闭——浮层挡住内容时必须能一键退出
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        btnRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const total = AMOUNT_PRESET_GROUPS.reduce((n, g) => n + g.items.length, 0);

  return (
    <div className="preset-more" ref={wrapRef}>
      <button
        type="button"
        ref={btnRef}
        className={`qa-chip qa-more-btn${open ? ' on' : ''}`}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((v) => !v)}
      >
        更多档位
        <i className="qa-caret" aria-hidden="true" />
      </button>

      {open && (
        <div className="preset-panel" role="dialog" aria-label="全部金额快捷档位" ref={panelRef}>
          <div className="preset-panel-head">
            <b>全部 {total} 档</b>
            <span>单位：元（按量级分组）</span>
          </div>
          <div className="preset-panel-body">
            {AMOUNT_PRESET_GROUPS.map((g) => (
              <div className="preset-group" key={g.group}>
                <div className="preset-group-title">{g.group}</div>
                <div className="preset-group-items">
                  {g.items.map((p: AmountPreset) => (
                    <button
                      type="button"
                      key={p.value}
                      className={`qa-chip${amount === p.value ? ' on' : ''}`}
                      title={`设为 ${p.title}`}
                      onClick={() => {
                        onPick(p.value);
                        setOpen(false);
                      }}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
