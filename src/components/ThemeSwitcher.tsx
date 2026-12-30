/**
 * 四主题切换把手 —— 顶栏内胶囊，点开弹出四色标 + 日/夜分段开关。
 * 2026-12-30（v3.17.0）换色：从色卡编辑器里重选四套区别大的颜色——
 *   红系「绯笺」teal（默认）／ 蓝系「靛青」violet ／ 绿系「青竹」crimson ／ 橙系「暮橘」gold。
 * 2026-12-31（v3.18.0）照学习截图改版：
 *   ① 名字去掉色系后缀，只留「绯笺 / 靛青 / 青竹 / 暮橘」（与 shareKit THEME_NAMES 同名）；
 *   ② 去掉「配色主题」小标题，选中行淡底、不加粗、不描边；
 *   ③ 点选后弹层不收起，可以连续点着预览；点外面或再点「主题」才收；
 *   ④ 分隔线下加「日（浅色）｜夜（深色）」分段开关，深色写 html[data-mode="dark"]，存 localStorage lc-mode。
 * 键名沿用旧值（teal/violet/crimson/gold），用户已存的 lc-theme 继续有效；首屏由 index.html 内联脚本先还原，避免闪白。
 * 主站 / 移动端 / 单文件版共用同一个 App，主题把手挂在顶栏（只有一个入口渲染）。
 */
import { useEffect, useRef, useState } from 'react';

export const THEMES = [
  { key: 'teal', name: '绯笺', color: '#C0392B' },
  { key: 'violet', name: '靛青', color: '#1F5FA8' },
  { key: 'crimson', name: '青竹', color: '#2F7A4D' },
  { key: 'gold', name: '暮橘', color: '#C25A1B' },
] as const;

export type ThemeKey = (typeof THEMES)[number]['key'];
export type ModeKey = 'light' | 'dark';
const VALID: string[] = THEMES.map((t) => t.key);
const KEY = 'lc-theme';
const MODE_KEY = 'lc-mode';

function apply(key: ThemeKey) {
  const d = document.documentElement;
  if (key === 'teal') d.removeAttribute('data-theme');
  else d.setAttribute('data-theme', key);
}

function applyMode(mode: ModeKey) {
  const d = document.documentElement;
  if (mode === 'dark') d.setAttribute('data-mode', 'dark');
  else d.removeAttribute('data-mode');
}

function current(): ThemeKey {
  const attr = document.documentElement.getAttribute('data-theme');
  return (VALID.includes(attr || '') ? attr : 'teal') as ThemeKey;
}

function currentMode(): ModeKey {
  return document.documentElement.getAttribute('data-mode') === 'dark' ? 'dark' : 'light';
}

function save(k: string, v: string) {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* 隐私模式下 localStorage 不可用，本次切换仍生效 */
  }
}

export function ThemeSwitcher() {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState<ThemeKey>('teal');
  const [mode, setMode] = useState<ModeKey>('light');
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setActive(current());
    setMode(currentMode());
  }, []);

  // 点弹层外面就收起；点选色点 / 日夜按钮不算外面（弹层继续开着，方便连续预览）
  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent | TouchEvent) {
      const el = boxRef.current;
      if (el && !el.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  function pick(key: ThemeKey) {
    apply(key);
    setActive(key);
    save(KEY, key);
  }

  function pickMode(m: ModeKey) {
    applyMode(m);
    setMode(m);
    save(MODE_KEY, m);
  }

  return (
    <div className={`theme-switcher${open ? ' open' : ''}`} ref={boxRef}>
      <button
        className="theme-handle"
        onClick={() => {
          // 打开时重读当前主题：兼容多标签页/外部改 data-theme、data-mode 的情况
          setActive(current());
          setMode(currentMode());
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
          <div className="theme-sep" role="separator" />
          <div className="theme-modes" role="group" aria-label="日间 / 夜间">
            <button
              type="button"
              className={`theme-mode-btn${mode === 'light' ? ' on' : ''}`}
              onClick={() => pickMode('light')}
              aria-pressed={mode === 'light'}
            >
              日（浅色）
            </button>
            <button
              type="button"
              className={`theme-mode-btn${mode === 'dark' ? ' on' : ''}`}
              onClick={() => pickMode('dark')}
              aria-pressed={mode === 'dark'}
            >
              夜（深色）
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
