/**
 * 网址导航 —— 主站独立「导航」页与随身版「导航」tab 共用。
 * 6 组 24 个外部实用站点：搜索 + 分组筛选；每组可挂「本站直达」计算器。
 * 外链一律新窗口打开（noopener noreferrer），不经过站内跳转、不做埋点。
 */
import { useMemo, useState } from 'react';
import { SITE_NAV, NAV_VERIFIED_AT, NAV_LINK_COUNT } from '../core/siteNav';
import type { NavTag } from '../core/siteNav';
import { getCalculator } from '../core/calculators';

interface Props {
  variant?: 'desktop' | 'mobile';
  /** 点「本站直达」计算器：主站 setRoute(id)，随身版展开对应计算器 */
  onGoCalc?: (calcId: string) => void;
}

const TAG_CLASS: Record<NavTag, string> = {
  官方: 'sitenav-tag-gov',
  免费: 'sitenav-tag-free',
  工具: 'sitenav-tag-tool',
};

/** 取域名做可信度展示（去掉 www.）；非法地址容错为空 */
function hostOf(url: string): string {
  try {
    return new URL(url).host.replace(/^www\./, '');
  } catch {
    return '';
  }
}

export function SiteNav({ variant = 'desktop', onGoCalc }: Props) {
  const [query, setQuery] = useState('');
  const [gid, setGid] = useState('all');

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    return SITE_NAV
      .filter((g) => gid === 'all' || g.id === gid)
      .map((g) => ({
        ...g,
        links: q
          ? g.links.filter((l) =>
              `${l.name} ${l.desc} ${l.url} ${g.title} ${g.sub}`.toLowerCase().includes(q),
            )
          : g.links,
      }))
      .filter((g) => g.links.length > 0);
  }, [query, gid]);

  return (
    <div className={`pc-page sitenav-page sitenav-${variant}`}>
      <div className="pc-page-head">
        <h2>网址导航</h2>
        <span>{NAV_LINK_COUNT} 个常用法律与计算站点 · 按场景分组 · 外链新窗口打开</span>
      </div>
      <div className="pc-panel">
        <div className="promo-search">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜站点：裁判文书 / 执行 / LPR / 个税 / 计算器…"
            autoComplete="off"
            aria-label="搜索导航站点"
          />
        </div>
        <div className="promo-chips">
          <button
            type="button"
            className={`promo-chip${gid === 'all' ? ' on' : ''}`}
            onClick={() => setGid('all')}
          >
            全部
          </button>
          {SITE_NAV.map((g) => (
            <button
              key={g.id}
              type="button"
              className={`promo-chip${gid === g.id ? ' on' : ''}`}
              onClick={() => setGid(g.id)}
            >
              {g.title}
            </button>
          ))}
        </div>

        {groups.length === 0 && (
          <p className="promo-empty">没找到对应站点，换个关键词试试（如「文书」「LPR」「计算器」）。</p>
        )}

        {groups.map((g) => (
          <section className="sitenav-group" key={g.id}>
            <div className="sitenav-group-head">
              <span className="sitenav-group-glyph" aria-hidden="true">{g.glyph}</span>
              <div className="sitenav-group-t">
                <b>{g.title}</b>
                <span>{g.sub}</span>
              </div>
              <span className="sitenav-group-count">{g.links.length} 站</span>
            </div>
            <div className="sitenav-grid">
              {g.links.map((l) => (
                <a
                  className="sitenav-card"
                  key={l.url}
                  href={l.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={`打开 ${l.name}（新窗口）`}
                >
                  <div className="sitenav-card-top">
                    <b>{l.name}</b>
                    <span className={`sitenav-tag ${TAG_CLASS[l.tag]}`}>{l.tag}</span>
                  </div>
                  <p>{l.desc}</p>
                  <span className="sitenav-host">{hostOf(l.url)} ↗</span>
                </a>
              ))}
            </div>
            {g.calcIds && g.calcIds.length > 0 && (
              <div className="sitenav-calc-row">
                <span>本站直达：</span>
                {g.calcIds.map((id) => {
                  const def = getCalculator(id);
                  if (!def) return null;
                  return (
                    <button
                      key={id}
                      type="button"
                      className="sitenav-calc-chip"
                      onClick={() => onGoCalc?.(id)}
                    >
                      {def.name}
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        ))}

        <p className="sitenav-foot">
          外链均为官方或公开站点，已逐条联网核验可访问（{NAV_VERIFIED_AT}）；站点改版、临时维护或地域限制可能影响打开，以对方页面为准。本站不收集你的点击行为。
        </p>
      </div>
    </div>
  );
}
