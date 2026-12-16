/**
 * 四主题切换把手 —— 固定在右侧边缘，点开弹出四色标。
 * 主题：墨绿 teal（默认）／紫 violet／红 crimson／灰金夜间 gold。
 * 选择写入 localStorage 键 lc-theme；首屏由 index.html 内联脚本先还原，避免闪白。
 * 完整站 / 随身版门面页 / 单文件版共用（三处入口都挂载）。
 */
import { useEffect, useState } from 'react';

const THEMES = [
  { key: 'teal', name: '墨绿', color: '#0f766e' },
  { key: 'violet', name: '紫', color: '#5b3df5' },
  { key: 'crimson', name: '红', color: '#b42318' },
  { key: 'gold', name: '灰金夜间', color: '#b8934f' },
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
