import { useMemo, useState } from 'react';
import { CATEGORIES, ALL_CALCULATORS, getByCategory, REPORT_CENTER_ACCENT, searchCalculators } from '../core/calculators';
import { PRODUCT_NAME, VERSION, RELEASE_DATE, AUTHOR, LICENSE } from '../core/version';
import { QR_TOOL_SITE, QR_SKILL_DOWNLOAD } from '../assets/qrDataUrl';
import { AmountBar } from './AmountBar';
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

  return (
    <div className="promo-index">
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
        <div className="promo-list">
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
  );
}

export function HomePage({ onSelect, onReport, reportCount, caseAmount, onCaseAmountChange, sharedCount, onAddQuickItems, restoredQuick, lineOverrides, onSetLineOverride }: Props) {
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
              {ALL_CALCULATORS.length} 个计算器 · {CATEGORIES.length} 大类 · 网页版 V{VERSION} · {RELEASE_DATE}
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

      {/* ── 一键测算 / 标的额（原有功能，保留） ──────────────── */}
      <QuickCalcCard
        caseAmount={caseAmount}
        onAmountChange={onCaseAmountChange}
        onAddToReport={onAddQuickItems}
        onOpenReport={onReport}
        restored={restoredQuick}
        lineOverrides={lineOverrides}
        onSetLineOverride={onSetLineOverride}
      />

      <AmountBar
        amount={caseAmount}
        onChange={onCaseAmountChange}
        appliesHere={false}
        fieldLabel={null}
        sharedCount={sharedCount}
      />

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
          网页版扫了就能用，不装东西；技能包扫码下载，装进 WorkBuddy 或支持技能的平台。二维码下面的地址也能直接点，地址都长期不变。
        </p>
        <div className="promo-qr-grid">
          <div className="promo-qr-box">
            <img src={QR_TOOL_SITE} alt="网页版二维码" />
            <b>网页版</b>
            <span>打开就能用，不装东西</span>
            <a className="promo-link" href={TOOL_SITE} target="_blank" rel="noopener noreferrer">
              legal-calculator-suite.app.workbuddy.host/?sharecode=H7T3ASDJM6（点击这里）
            </a>
          </div>
          <div className="promo-qr-box">
            <img src={QR_SKILL_DOWNLOAD} alt="技能包二维码" />
            <b>技能包</b>
            <span>装进 WorkBuddy 后说「算一下」</span>
            <a className="promo-link" href={SKILL_SITE} target="_blank" rel="noopener noreferrer">
              legal-calc-skill.app.workbuddy.host/?sharecode=QMU2663FUP（点击这里）
            </a>
          </div>
        </div>
        <p className="promo-hint" style={{ marginTop: 12 }}>
          GitHub 备用站（主站打不开时走这个，内容相同）：<br />
          <a className="promo-link" href={GHPAGES_SITE} target="_blank" rel="noopener noreferrer">
            asktai.github.io/FAJSQDQ（点击这里）
          </a>
          <br />
          备用站下载页：<a className="promo-link" href={GHPAGES_SITE + 'dl.html'} target="_blank" rel="noopener noreferrer">
            asktai.github.io/FAJSQDQ/dl.html（点击这里）
          </a>
        </p>
      </div>

      {/* ── 页尾 ─────────────────────────────────────────── */}
      <div className="promo-foot">
        {PRODUCT_NAME} · V{VERSION} · {RELEASE_DATE}
        <br />
        作者：{AUTHOR} ｜ 许可：{LICENSE}
      </div>
    </div>
  );
}
