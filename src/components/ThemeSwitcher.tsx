/**
 * 四主题切换把手 —— 顶栏内胶囊，点开弹出四色标（知薇色卡版式）。
 * 主题：米白纸金 teal（默认）／青花瓷 violet／竹影 crimson／夜色金 gold。
 * 四套配色取自形象物「知薇」自己的推广色卡（references/14 色轴），有出处合人设。
 * 键名沿用旧值，用户已存的 lc-theme 继续有效；首屏由 index.html 内联脚本先还原，避免闪白。
 * 主站 / 移动端 / 单文件版共用同一个 App，主题把手挂在顶栏（只有一个入口渲染）。
 */
import { useEffect, useState } from 'react';

const THEMES = [
  { key: 'teal', name: '纸金', color: '#B8894A' },
  { key: 'violet', name: '青花', color: '#2E5E8C' },
  { key: 'crimson', name: '竹影', color: '#4E7C5E' },
  { key: 'gold', name: '夜金', color: '#E3B25E' },
] as const;

type ThemeKey = (typeof THEMES)[number]['key'];
const VALID: string[] = THEMES.map((t) => t.key);
const KEY = 'lc-theme';

function apply(key: ThemeKey) {
  const d = document.documentElement;
  if (key === 'teal') d.removeAttribute('data-theme');
  else d.setAttribute('data-theme', key);
}

function current(): ThemeKey {
  const attr = document.documentElement.getAttribute('data-theme');
  return (VALID.includes(attr || '') ? attr : 'teal') as ThemeKey;
}

export function ThemeSwitcher() {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState<ThemeKey>('teal');

  useEffect(() => {
    setActive(current());
  }, []);

  function pick(key: ThemeKey) {
    apply(key);
    setActive(key);
    setOpen(false);
    try {
      localStorage.setItem(KEY, key);
    } catch {
      /* 隐私模式下 localStorage 不可用，本次切换仍生效 */
    }
  }

  return (
    <div className={`theme-switcher${open ? ' open' : ''}`}>
      <button
        className="theme-handle"
        onClick={() => {
          // 打开时重读当前主题：兼容多标签页/外部改 data-theme 的情况
          setActive(current());
          setOpen((v) => !v);
        }}
        aria-label="切换主题配色"
        aria-expanded={open}
        title="切换主题配色"
      >
        <span className="theme-handle-text">主题</span>
      </button>
      {open && (
        <div className="theme-popover" role="menu">
          <div className="theme-popover-title">配色主题</div>
          {THEMES.map((t) => (
            <button
              key={t.key}
              className={`theme-dot-row${active === t.key ? ' active' : ''}`}
              onClick={() => pick(t.key)}
              role="menuitemradio"
              aria-checked={active === t.key}
            >
              <span className="theme-dot" style={{ background: t.color }} />
              <span>{t.name}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
