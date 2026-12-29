import { useMemo, useState } from 'react';
import { CATEGORIES, ALL_CALCULATORS, getByCategory, REPORT_CENTER_ACCENT, searchCalculators } from '../core/calculators';
import { PRODUCT_NAME, VERSION, WEB_VERSION, AUTHOR, LICENSE } from '../core/version';
import { QR_TOOL_SITE, QR_SKILL_DOWNLOAD } from '../assets/qrDataUrl';
import { AmountBar } from './AmountBar';
import { SkillShare } from './SkillShare';
import { QuickCalcCard } from './QuickCalcCard';
import type { ReportItem } from '../core/report';
import type { SharePayload } from '../core/share';
import type { LineOverrides } from '../core/lineOverrides';

interface Props {
  onSelect: (id: string) => void;
  onReport: () => void;
  reportCount: number;
  /** 案件标的额（全站共用） */
  caseAmount: number | null;
  onCaseAmountChange: (amount: number | null) => void;
  /** 参与共用的计算器数量 */
  sharedCount: number;
  /** 一键测算：把预填好的细项加入报告中心 */
  onAddQuickItems: (items: ReportItem[]) => void;
  /** 分享链接还原用的一键测算参数 */
  restoredQuick: Extract<SharePayload, { kind: 'quick' }> | null;
  /** 细项手工金额（与独立计算器双向同步） */
  lineOverrides: LineOverrides;
  onSetLineOverride: (calcId: string, amount: number | null) => void;
  /** 是否渲染页尾（算页合并首页内容时由外层把页尾放到整页最末，传 false） */
  showFoot?: boolean;
}

/** 页尾版式（首页并入算页后，页尾放在整个「算」页最底） */
export function PromoFoot() {
  return (
    <div className="promo-foot">
      {PRODUCT_NAME} · 网页版 V{WEB_VERSION} 基于 技能内核 V{VERSION} · 网页版版本号与技能版版本号各自独立
      <br />
      作者：{AUTHOR} ｜ 许可：{LICENSE}
    </div>
  );
}

const TOOL_SITE = 'https://legal-calculator-suite.app.workbuddy.host/?sharecode=H7T3ASDJM6';
/** 技能包下载页（WorkBuddy 技能版落地页） */
const SKILL_SITE = 'https://legal-calc-skill.app.workbuddy.host/?sharecode=QMU2663FUP';
/** GitHub 备用站（Pages，主站打不开时走这个） */
const GHPAGES_SITE = 'https://asktai.github.io/FAJSQDQ/';

/** 查一下：搜索 + 分类筛选的 45 个计算器索引 */
function CalcIndex({ onSelect }: { onSelect: (id: string) => void }) {
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState<string>('全部');
  /** 3.13.0：默认只展示前 3 条样例，其余折叠（用户：查一下的内容不要全部显示，保留三个样例即可） */
  const [allShown, setAllShown] = useState(false);

  const cats = useMemo(() => ['全部', ...CATEGORIES.map((c) => c.name)], []);
  const catIdByName = useMemo(() => {
    const m: Record<string, string> = {};
    CATEGORIES.forEach((c) => { m[c.name] = c.id; });
    return m;
  }, []);

  const results = useMemo(() => {
    const base = query.trim()
      ? searchCalculators(query)
      : ALL_CALCULATORS;
    if (cat === '全部') return base;
    const id = catIdByName[cat];
    return base.filter((c) => c.category === id);
  }, [query, cat, catIdByName]);

  /** 列表最多先给 3 条样例；「搜一下」或换分类时自动收回折叠 */
  const SAMPLE_N = 3;
  const showAll = allShown && results.length > SAMPLE_N;
  const shown = showAll ? results : results.slice(0, SAMPLE_N);
  const hiddenN = Math.max(0, results.length - shown.length);

  return (
    <div className="promo-index">
      <div className="promo-search">
        <input
          type="search"
          value={query}
          onChange={(e) => { setQuery(e.target.value); setAllShown(false); }}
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
            onClick={() => { setCat(c); setAllShown(false); }}
          >
            {c}
          </button>
        ))}
      </div>
      {results.length === 0 ? (
        <p className="promo-empty">没查到。换个说法试试。</p>
      ) : (
        <>
          <div className="promo-list">
            {shown.map((c) => (
              <button key={c.id} className="promo-item" onClick={() => onSelect(c.id)}>
                <span className="promo-item-glyph">{c.glyph}</span>
                <span className="promo-item-main">
                  <b>{c.name}</b>
                  <span>{c.summary}</span>
                </span>
              </button>
            ))}
          </div>
          {hiddenN > 0 && (
            <div className="promo-more">
              <button type="button" className="promo-more-btn" onClick={() => setAllShown(true)}>
                还有 {hiddenN} 个，展开全部
              </button>
            </div>
          )}
          {!hiddenN && results.length > SAMPLE_N && allShown && (
            <div className="promo-more">
              <button type="button" className="promo-more-btn" onClick={() => setAllShown(false)}>
                收起，只看 3 个样例
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

/**
 * 「算」页最顶部的两张首屏卡（网页版 3.10.0 起）：
 *   第一顺序「案件标的额」工具条 → 第二顺序「一键测算」卡片。
 * 原先两块分别散在 HomePage 首部（标的额）与「查一下」之后（一键测算）；
 * 用户要求提到最前面，由 App 把它们渲染在 HomeHub 之前，HomePage 不再重复渲染。
 */
export function HomeTopCards({ caseAmount, onCaseAmountChange, sharedCount, onAddQuickItems, onReport, reportCount, restoredQuick, lineOverrides, onSetLineOverride }: Omit<Props, 'onSelect' | 'showFoot'>) {
  return (
    <div className="home-top">
      <div className="hub-amount-wrap">
        <AmountBar
          amount={caseAmount}
          onChange={onCaseAmountChange}
          appliesHere={false}
          fieldLabel={null}
          sharedCount={sharedCount}
        />
      </div>
      <QuickCalcCard
        caseAmount={caseAmount}
        onAmountChange={onCaseAmountChange}
        onAddToReport={onAddQuickItems}
        onOpenReport={onReport}
        restored={restoredQuick}
        lineOverrides={lineOverrides}
        onSetLineOverride={onSetLineOverride}
      />
      {/* 3.15.0：报告中心改为独立卡片，位置紧跟一键测算之下（原先在 HomeHub 里、搜索框下面） */}
      <button
        className={`hub-report${reportCount > 0 ? ' has-items' : ''}`}
        onClick={onReport}
      >
        <span className="hub-report-icon">📋</span>
        <span className="hub-report-label">报告中心</span>
        {reportCount > 0 && <span className="hub-report-count">{reportCount} 项</span>}
        <span className="hub-report-arrow">›</span>
      </button>
    </div>
  );
}

export function HomePage({ onSelect, onReport, reportCount, showFoot = true }: Props) {
  /* 3.10.0：标的额工具条与一键测算已移到「算」页最顶部（HomeTopCards），
     本组件只用 onSelect / onReport / reportCount / showFoot；其余 props 仍由 App 传入、保持接口兼容。 */
  return (
    <div>
      {/* ── 关于 ─────────────────────────────────────────── */}
      <div className="promo-sect">
        <h2>关于</h2>
        <span>法律计算器大全</span>
      </div>
      <div className="promo-panel">
        <div className="promo-about">
          <span className="promo-seal">法</span>
          <div>
            <b>法律计算器大全</b>
            <p>面向律师、企业法务与合规人员的在线计算工具集。诉讼费、利息违约金、劳动争议、时效、税务、差旅、法务成本七大类，每个计算器都带分步明细与法律依据。</p>
            <span className="promo-meta">
              {ALL_CALCULATORS.length} 个计算器 · {CATEGORIES.length} 大类 · 网页版 V{WEB_VERSION}
            </span>
          </div>
        </div>
      </div>

      {/* ── 查一下 ───────────────────────────────────────── */}
      <div className="promo-sect">
        <h2>查一下</h2>
        <span>搜计算器，或按分类找</span>
      </div>
      <div className="promo-panel">
        <CalcIndex onSelect={onSelect} />
      </div>

      {/* ── 一键测算：3.10.0 起移到「算」页最顶部（HomeTopCards），此处不再渲染 ── */}

      {/* ── 选择分类（原有功能，保留） ──────────────────────── */}
      <div className="section-title">
        <h3>选择分类</h3>
        <span>点击分类查看全部计算器</span>
      </div>

      <div className="cat-grid">
        {CATEGORIES.map((cat) => {
          const list = getByCategory(cat.id);
          return (
            <div className="cat-card" key={cat.id}>
              <div className="cat-card-head">
                <span className="nav-dot" style={{ background: cat.accent }} />
                <b>{cat.name}</b>
                <span className="nav-count">{list.length}</span>
              </div>
              <p>{cat.desc}</p>
              <div className="cat-card-tags">
                {list.map((c) => (
                  <button key={c.id} className="tag-mini" style={{ cursor: 'pointer' }} onClick={() => onSelect(c.id)}>
                    {c.name}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {/* ── 汇报与导出（原有功能，保留） ────────────────────── */}
      <div className="section-title">
        <h3>汇报与导出</h3>
        <span>把多个计算项组装成一份报告</span>
      </div>

      <div className="cat-grid">
        <div className="cat-card" style={{ cursor: 'pointer' }} onClick={onReport}>
          <div className="cat-card-head">
            <span className="nav-dot" style={{ background: REPORT_CENTER_ACCENT }} />
            <b>报告中心</b>
            {reportCount > 0 && <span className="nav-count">已选 {reportCount} 项</span>}
          </div>
          <p>勾选多个计算项目，自定义标题与备注，实时预览后导出 Markdown、Word、Excel、HTML 或 PDF。</p>
          <div className="cat-card-tags">
            <span className="tag-mini">勾选组装</span>
            <span className="tag-mini">复制粘贴</span>
            <span className="tag-mini">微信 / 钉钉 / 飞书</span>
          </div>
        </div>
      </div>

      {/* ── 声明 ─────────────────────────────────────────── */}
      <div className="promo-sect">
        <h2>声明</h2>
        <span>该说在前头的</span>
      </div>
      <div className="promo-panel promo-claim">
        <p>
          <b>给的是测算，不是替你做判断。</b>工具帮你按法定口径把数字算清、把依据列明；但<b>结果能不能直接用、适用范围对不对，还得你结合案情拍板</b>。
        </p>
        <p>
          <b>测算结果仅供参考，不构成法律意见。</b>法律法规与收费标准可能修订，正式使用前请核对现行有效文本。
        </p>
        <p>
          <b>本地计算，案件数据不上传。</b>计算全部在本机完成，不收集、不存储你的输入内容。
        </p>
        <p>
          <b>许可：</b>个人使用免费；商业使用须取得书面授权。
        </p>
      </div>

      {/* ── 下载 ─────────────────────────────────────────── */}
      <div className="promo-sect">
        <h2>下载</h2>
        <span>一个在线用，一个装进 WorkBuddy</span>
      </div>
      <div className="promo-panel">
        <p className="promo-hint">
          网页版扫了就能用，不装东西；技能包扫码下载，装进 WorkBuddy 或支持技能的平台。
        </p>
        <div className="promo-qr-grid">
          <div className="promo-qr-box">
            <img src={QR_TOOL_SITE} alt="网页版二维码" />
            <b>网页版</b>
            <span>打开就能用，不装东西<br />可存为书签</span>
            <div className="promo-qlinks">
              <a href={TOOL_SITE} target="_blank" rel="noopener noreferrer">点击访问主站</a>
              <a className="alt" href={GHPAGES_SITE} target="_blank" rel="noopener noreferrer">备用站 · GitHub</a>
            </div>
          </div>
          <div className="promo-qr-box">
            <img src={QR_SKILL_DOWNLOAD} alt="技能包二维码" />
            <b>技能包</b>
            <span>装进 WorkBuddy 后说「算一下」<br />别的平台用通用版 zip</span>
            <div className="promo-qlinks">
              <a href={SKILL_SITE} target="_blank" rel="noopener noreferrer">点击访问主站</a>
              <a className="alt" href={GHPAGES_SITE + 'dl.html'} target="_blank" rel="noopener noreferrer">备用站 · GitHub</a>
            </div>
          </div>
        </div>
        <SkillShare />
      </div>

      {/* ── 页尾（并入算页时由外层统一放在页末，showFoot=false 不渲染） ── */}
      {showFoot && <PromoFoot />}
    </div>
  );
}
