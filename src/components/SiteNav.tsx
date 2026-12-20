/**
 * 网址导航 —— 主站独立「导航」页与随身版「导航」tab 共用。
 * 6 组 24 个外部实用站点：搜索 + 按场景筛选（上排）+ 按分组筛选（下排，可叠加）。
 * 外链一律新窗口打开（noopener noreferrer），不经过站内跳转、不做埋点。
 */
import { useMemo, useState } from 'react';
import { SITE_NAV, NAV_SCENES, NAV_SCENES_BY_COUNT, NAV_VERIFIED_AT, NAV_LINK_COUNT } from '../core/siteNav';
import type { NavTag, NavScene } from '../core/siteNav';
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
  const [scene, setScene] = useState<'all' | NavScene>('all');
  const [gid, setGid] = useState('all');

  // 每个场景命中条数（场景 chip 上显示）
  const sceneCount = useMemo(() => {
    const m: Record<string, number> = {};
    for (const s of NAV_SCENES) {
      m[s.id] = SITE_NAV.reduce(
        (n, g) => n + g.links.filter((l) => l.scenes.includes(s.id)).length,
        0,
      );
    }
    return m;
  }, []);

  // 每个分组在当前场景下的条数（用于分组 chip 数量与禁用态）
  const groupBase = useMemo(
    () =>
      SITE_NAV.map((g) => ({
        g,
        links: scene === 'all' ? g.links : g.links.filter((l) => l.scenes.includes(scene)),
      })),
    [scene],
  );
  const groupCount = useMemo(() => {
    const m: Record<string, number> = {};
    for (const { g, links } of groupBase) m[g.id] = links.length;
    return m;
  }, [groupBase]);

  // 切场景时：已选分组在该场景下为空则回到「全部分组」，避免落到空结果
  const pickScene = (next: 'all' | NavScene) => {
    setScene(next);
    if (gid !== 'all' && next !== 'all') {
      const g = SITE_NAV.find((x) => x.id === gid);
      if (!g || !g.links.some((l) => l.scenes.includes(next))) setGid('all');
    }
  };

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    return groupBase
      .filter(({ g }) => gid === 'all' || g.id === gid)
      .map(({ g, links }) => ({
        ...g,
        links: q
          ? links.filter((l) =>
              `${l.name} ${l.desc} ${l.url} ${g.title} ${g.sub}`.toLowerCase().includes(q),
            )
          : links,
      }))
      .filter((g) => g.links.length > 0);
  }, [groupBase, query, gid]);

  const sceneLabel = scene === 'all' ? '' : NAV_SCENES.find((s) => s.id === scene)?.label ?? '';

  return (
    <div className={`pc-page sitenav-page sitenav-${variant}`}>
      <div className="pc-page-head">
        <h2>网址导航</h2>
        <span>{NAV_LINK_COUNT} 个常用法律与计算站点 · 按场景筛选 · 外链新窗口打开</span>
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

        {/* 上排：按办事场景（跨分组） */}
        <div className="sitenav-scene-row">
          <span className="sitenav-chip-label">按场景</span>
          <div className="promo-chips sitenav-chips">
            <button
              type="button"
              className={`promo-chip${scene === 'all' ? ' on' : ''}`}
              onClick={() => pickScene('all')}
            >
              全部场景
            </button>
            {/* 按命中条数从多到少排（同数保持办案流程原序），条数固定不随搜索跳动 */}
            {NAV_SCENES_BY_COUNT.map((s) => (
              <button
                key={s.id}
                type="button"
                className={`promo-chip${scene === s.id ? ' on' : ''}`}
                onClick={() => pickScene(s.id)}
                title={`只看「${s.label}」相关站点`}
              >
                {s.label}
                <span className="sitenav-chip-n">{sceneCount[s.id]}</span>
              </button>
            ))}
          </div>
        </div>

        {/* 下排：按资源分组（在所选场景内收窄） */}
        <div className="sitenav-group-row">
          <span className="sitenav-chip-label">按分组</span>
          <div className="promo-chips sitenav-chips">
            <button
              type="button"
              className={`promo-chip${gid === 'all' ? ' on' : ''}`}
              onClick={() => setGid('all')}
            >
             全部分组
              <span className="sitenav-chip-n">
                {scene === 'all' ? NAV_LINK_COUNT : groupBase.reduce((n, x) => n + x.links.length, 0)}
              </span>
            </button>
            {SITE_NAV.map((g) => {
              const n = groupCount[g.id] ?? 0;
              return (
                <button
                  key={g.id}
                  type="button"
                  className={`promo-chip${gid === g.id ? ' on' : ''}${n === 0 ? ' off' : ''}`}
                  disabled={n === 0}
                  onClick={() => setGid(g.id)}
                >
                  {g.title}
                  <span className="sitenav-chip-n">{n}</span>
                </button>
              );
            })}
          </div>
        </div>

        {groups.length === 0 && (
          <p className="promo-empty">
            {sceneLabel ? `「${sceneLabel}」场景下没找到对应站点，` : '没找到对应站点，'}
            换个关键词、分组或场景试试。
          </p>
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
