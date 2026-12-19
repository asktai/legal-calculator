/**
 * PC 版「查」页 —— 随身版 search tab 的宽屏对应。
 * 搜索 + 分类筛选的 45 个计算器索引，点条目进详情页深算。
 * 逻辑与首页 CalcIndex 同源，仅仅是放进独立页、宽屏多列。
 */
import { useMemo, useState } from 'react';
import { CATEGORIES, ALL_CALCULATORS, searchCalculators } from '../core/calculators';

interface Props {
  onSelect: (id: string) => void;
}

export function DesktopSearch({ onSelect }: Props) {
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState('全部');

  const cats = useMemo(() => ['全部', ...CATEGORIES.map((c) => c.name)], []);
  const catIdByName = useMemo(() => {
    const m: Record<string, string> = {};
    CATEGORIES.forEach((c) => { m[c.name] = c.id; });
    return m;
  }, []);
  const results = useMemo(() => {
    const base = query.trim() ? searchCalculators(query) : ALL_CALCULATORS;
    if (cat === '全部') return base;
    const id = catIdByName[cat];
    return base.filter((c) => c.category === id);
  }, [query, cat, catIdByName]);

  return (
    <div className="pc-page pc-search">
      <div className="pc-page-head">
        <h2>查</h2>
        <span>搜计算器，或按分类找——点开进详情页深算</span>
      </div>
      <div className="pc-panel">
        <div className="promo-search">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜：受理费 / 利息 / 工伤 / 违约金 / 时效…"
            autoComplete="off"
            aria-label="搜索计算器"
          />
        </div>
        <div className="promo-chips">
          {cats.map((c) => (
            <button
              key={c}
              type="button"
              className={`promo-chip${cat === c ? ' on' : ''}`}
              onClick={() => setCat(c)}
            >
              {c}
            </button>
          ))}
        </div>
        {results.length === 0 ? (
          <p className="promo-empty">没查到。换个说法试试。</p>
        ) : (
          <div className="pc-search-list">
            {results.map((c) => (
              <button key={c.id} className="promo-item" onClick={() => onSelect(c.id)}>
                <span className="promo-item-glyph">{c.glyph}</span>
                <span className="promo-item-main">
                  <b>{c.name}</b>
                  <span>{c.summary}</span>
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
