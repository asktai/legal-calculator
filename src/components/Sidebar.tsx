import { useMemo, useState, type ReactNode } from 'react';
import { CATEGORIES, ALL_CALCULATORS, getByCategory, searchCalculators } from '../core/calculators';
import { VERSION, WEB_VERSION, LICENSE, AUTHOR, PRODUCT_NAME } from '../core/version';

interface Props {
  current: string | null;
  onSelect: (id: string) => void;
  onHome: () => void;
  onReport: () => void;
  /** 主导航：首页 / 算 / 查 / 教程 / 关于，沿用随身版五个入口的信息架构 */
  onNav: (route: string | null) => void;
  reportCount: number;
  open: boolean;
  onClose: () => void;
  /** 登录条（云同步入口），插在品牌下方 */
  authSlot?: ReactNode;
}

/** 五个主入口（与随身版底部 tab 同构；PC 上改为侧栏纵向排列） */
const MAIN_NAV = [
  { route: null, glyph: '⌂', label: '首页' },
  { route: '__calc__', glyph: 'Σ', label: '算' },
  { route: '__search__', glyph: '⌕', label: '查' },
  { route: '__teach__', glyph: '✎', label: '教程' },
  { route: '__about__', glyph: 'ⓘ', label: '关于' },
] as const;

export function Sidebar({ current, onSelect, onHome, onReport, onNav, reportCount, open, onClose, authSlot }: Props) {
  const [query, setQuery] = useState('');
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  const results = useMemo(() => searchCalculators(query), [query]);

  return (
    <>
      {open && <div className="sidebar-backdrop" onClick={onClose} />}
      <aside className={`sidebar${open ? ' open' : ''}`}>
        <div className="sidebar-brand">
          <h1>
            <span className="brand-mark">{PRODUCT_NAME.charAt(0)}</span>
            {PRODUCT_NAME}
          </h1>
          <div className="brand-sub">
            {ALL_CALCULATORS.length} 个专业计算工具
            <span className="brand-version" title={`${PRODUCT_NAME} · 网页版 V${WEB_VERSION} 基于 技能内核 V${VERSION} · 版本号各自独立 · 作者 ${AUTHOR} · ${LICENSE}`}>
              V{WEB_VERSION}
            </span>
          </div>
        </div>

        {authSlot}

        {/* 五个主入口：随身版信息架构在 PC 侧栏的对应，详情页/报告中心不在此列 */}
        <nav className="sidebar-mainnav">
          {MAIN_NAV.map((item) => (
            <button
              key={item.label}
              className={`mainnav-item${current === item.route ? ' active' : ''}`}
              onClick={() => { onNav(item.route); onClose(); }}
            >
              <span className="mainnav-glyph">{item.glyph}</span>
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar-search">
          <input
            className="search-input"
            placeholder="搜索计算器，如 违约金、工伤"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        {/* 报告中心：固定在搜索框下方的高亮入口，展开侧栏即可见，不随分类列表滚动 */}
        <button
          className={`sidebar-report-quick${current === '__report__' ? ' active' : ''}`}
          onClick={() => { onReport(); onClose(); }}
        >
          <span className="srq-icon">📋</span>
          <span className="srq-label">报告中心</span>
          {reportCount > 0 && <span className="srq-count">{reportCount} 项</span>}
          <span className="srq-arrow">›</span>
        </button>

        <nav className="sidebar-nav">
          {query ? (
            <div className="search-results">
              <div style={{ fontSize: 12, color: 'var(--text-3)', padding: '8px 10px' }}>
                找到 {results.length} 个结果
              </div>
              {results.map((c) => (
                <button
                  key={c.id}
                  className={`nav-item${current === c.id ? ' active' : ''}`}
                  style={{ paddingLeft: 12 }}
                  onClick={() => {
                    onSelect(c.id);
                    onClose();
                  }}
                >
                  {c.name}
                </button>
              ))}
              {results.length === 0 && <div style={{ padding: '16px 10px', fontSize: 13, color: 'var(--text-3)' }}>没有匹配的计算器</div>}
            </div>
          ) : (
            <>
              <button className={`nav-item${current === null ? ' active' : ''}`} style={{ paddingLeft: 12 }} onClick={() => { onHome(); onClose(); }}>
                首页概览
              </button>

              {CATEGORIES.map((cat) => {
                const list = getByCategory(cat.id);
                const isCollapsed = collapsed[cat.id];
                return (
                  <div className="nav-group" key={cat.id}>
                    <button
                      className="nav-group-head"
                      onClick={() => setCollapsed((p) => ({ ...p, [cat.id]: !isCollapsed }))}
                    >
                      <span className="nav-dot" style={{ background: cat.accent }} />
                      {cat.name}
                      <span className="nav-count">{isCollapsed ? `+${list.length}` : '−'}</span>
                    </button>
                    {!isCollapsed &&
                      list.map((c) => (
                        <button
                          key={c.id}
                          className={`nav-item${current === c.id ? ' active' : ''}`}
                          onClick={() => {
                            onSelect(c.id);
                            onClose();
                          }}
                        >
                          {c.name}
                        </button>
                      ))}
                  </div>
                );
              })}
            </>
          )}
        </nav>
      </aside>
    </>
  );
}
