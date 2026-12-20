/**
 * 「算」页首屏 —— 旧版侧栏那一屏的 H5 化：品牌印章 + 名称 + 工具数 + 版本胶囊，
 * 登录条 + 云同步提示，搜索框，报告中心入口，7 大类折叠计算器树。
 * 图标排不在这里（底栏已有一级入口），下方仍接 HomePage 的关于/查一下/一键测算等块。
 */
import { useMemo, useState, type ReactNode } from 'react';
import { CATEGORIES, ALL_CALCULATORS, getByCategory, searchCalculators } from '../core/calculators';
import { PRODUCT_NAME, VERSION, WEB_VERSION, AUTHOR, LICENSE } from '../core/version';

interface Props {
  /** 登录条（App 单一真源，与旧顶栏同一实例） */
  authSlot: ReactNode;
  onSelect: (id: string) => void;
  onReport: () => void;
  reportCount: number;
}

/** 初始只展开第一组，和旧版侧栏观感一致 */
function initialCollapsed(): Record<string, boolean> {
  const m: Record<string, boolean> = {};
  CATEGORIES.forEach((c, i) => { m[c.id] = i > 0; });
  return m;
}

export function HomeHub({ authSlot, onSelect, onReport, reportCount }: Props) {
  const [query, setQuery] = useState('');
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>(initialCollapsed);
  const results = useMemo(() => searchCalculators(query), [query]);

  return (
    <section className="hub">
      <div className="hub-brand">
        <span className="hub-seal" aria-hidden="true">{PRODUCT_NAME.charAt(0)}</span>
        <div className="hub-brand-text">
          <h1>{PRODUCT_NAME}</h1>
          <p>
            {ALL_CALCULATORS.length} 个专业计算工具
            <span
              className="hub-ver"
              title={`${PRODUCT_NAME} · 网页版 V${WEB_VERSION} 基于 技能内核 V${VERSION} · 版本号各自独立 · 作者 ${AUTHOR} · ${LICENSE}`}
            >
              V{WEB_VERSION}
            </span>
          </p>
        </div>
      </div>

      {authSlot}

      <div className="hub-search">
        <input
          className="hub-search-input"
          placeholder="搜索计算器，如 违约金、工伤"
          aria-label="搜索计算器"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      <button
        className={`hub-report${reportCount > 0 ? ' has-items' : ''}`}
        onClick={onReport}
      >
        <span className="hub-report-icon">📋</span>
        <span className="hub-report-label">报告中心</span>
        {reportCount > 0 && <span className="hub-report-count">{reportCount} 项</span>}
        <span className="hub-report-arrow">›</span>
      </button>

      <nav className="hub-tree" aria-label="计算器分类">
        {query ? (
          <div className="hub-results">
            <div className="hub-results-head">找到 {results.length} 个结果</div>
            {results.map((c) => (
              <button key={c.id} className="hub-item" onClick={() => onSelect(c.id)}>{c.name}</button>
            ))}
            {results.length === 0 && <div className="hub-results-empty">没有匹配的计算器</div>}
          </div>
        ) : (
          CATEGORIES.map((cat) => {
            const list = getByCategory(cat.id);
            const isCollapsed = collapsed[cat.id];
            return (
              <div className="hub-group" key={cat.id}>
                <button
                  className="hub-group-head"
                  onClick={() => setCollapsed((p) => ({ ...p, [cat.id]: !isCollapsed }))}
                  aria-expanded={!isCollapsed}
                >
                  <span className="hub-dot" style={{ background: cat.accent }} />
                  <span>{cat.name}</span>
                  <span className="hub-count">{isCollapsed ? `+${list.length}` : '−'}</span>
                </button>
                {!isCollapsed && list.map((c) => (
                  <button key={c.id} className="hub-item" onClick={() => onSelect(c.id)}>{c.name}</button>
                ))}
              </div>
            );
          })
        )}
      </nav>
    </section>
  );
}
