import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { type SyncStatus } from './components/AuthBar';
import { ThemeSwitcher } from './components/ThemeSwitcher';
import { loadReport, restoreAuth, saveReport, SignInRequired } from './cloud/api';
import { PRODUCT_NAME } from './core/version';
import { HomePage, HomeTopCards, PromoFoot } from './components/HomePage';
import { HomeHub } from './components/HomeHub';
import { DesktopCalc } from './components/DesktopCalc';
import { DesktopSearch } from './components/DesktopSearch';
import { DesktopTeach } from './components/DesktopTeach';
import { DesktopAbout } from './components/DesktopAbout';
import { CalcPage } from './components/CalcPage';
import { AiAskPanel } from './components/AiAskPanel';
import { SiteNav } from './components/SiteNav';
import { ReportBuilder, makeReportItem } from './components/ReportBuilder';
import { ShareSheet } from './components/ShareSheet';
import { SharePage } from './components/SharePage';
import { buildShareSheetCtx } from './core/shareSheetData';
import type { ProjectMetaValue } from './components/ProjectMeta';
/* 站长池管理页（?admin=pool 才进）按需加载：不进首屏包 —— 普通网页版点 admin 入口才去取那一小块（PoolAdmin-*.js，gzip 6 KB）；
   单文件版按需块留在 dist-single/assets/ 里（见 vite.config.ts 的 inlineSinglePlugin），进 ?admin=pool 时再取 */
const PoolAdmin = lazy(() => import('./components/PoolAdmin').then((m) => ({ default: m.PoolAdmin })));
import { mergeValues } from './core/compare';
import type { CalcOption, CalcValues } from './core/types';
import type { ReportItem } from './core/report';
import { ALL_CALCULATORS, defaultValues, getCalculator } from './core/calculators';
import { takeSharePayload, bootAmount } from './core/share';
import type { SharePayload } from './core/share';
import { loadLineOverrides, saveLineOverrides, withOverride, type LineOverrides } from './core/lineOverrides';

/** 参与共用案件标的额的计算器数量 */
const SHARED_AMOUNT_CALC_COUNT = ALL_CALCULATORS.filter((d) =>
  d.fields.some((f) => f.isCaseAmount),
).length;

const SHARED_AMOUNT_STORE = 'legal-calculator.shared-amount';

/** 读回上次填写的案件标的额；读不到或非正数即视为没有（0 元标的额没有复用意义） */
function loadSharedAmount(): number | null {
  try {
    const raw = localStorage.getItem(SHARED_AMOUNT_STORE);
    if (!raw) return null;
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

/** 路由：'__calc__' = 算（含原首页全部内容），'__report__' = 报告中心，'__ai__' = 问AI，'__nav__' = 网址导航，'__search__/__teach__/__about__/__share__' = 独立页，'__pool-admin__' = 隐藏管理页（?admin=pool），其余为计算器 id */
const RESERVED_ROUTES = new Set(['__report__', '__calc__', '__ai__', '__nav__', '__search__', '__teach__', '__about__', '__share__', '__pool-admin__']);

/** 隐藏管理页入口：地址带 ?admin=pool 或 #pool-admin（2026-12-26 起；不在任何导航里露出） */
function isAdminEntry(): boolean {
  try {
    const u = new URL(location.href);
    return u.searchParams.get('admin') === 'pool' || /^#\/?pool-admin$/i.test(u.hash);
  } catch {
    return false;
  }
}

/** H5 底部导航：5 个主 tab + 「更多」浮层（教程、关于照知薇版式收纳） */
const MAIN_TABS = [
  { route: '__calc__', glyph: 'Σ', label: '算' },
  { route: '__report__', glyph: '▤', label: '报告' },
  { route: '__ai__', glyph: '✦', label: '问AI' },
  { route: '__search__', glyph: '⌕', label: '查' },
  { route: '__nav__', glyph: '☰', label: '导航' },
] as const;
const MORE_TABS = [
  { route: '__teach__', glyph: '✎', label: '教程' },
  { route: '__about__', glyph: 'ⓘ', label: '关于' },
  { route: '__share__', glyph: '享', label: '分享' },
] as const;
/** 当前路由映射到高亮的 tab：计算器详情页归到「算」，搜索/导航等各自归位 */
function activeTabOf(route: string | null): string {
  if (route && !RESERVED_ROUTES.has(route)) return '__calc__';
  if (route === '__teach__' || route === '__about__' || route === '__share__') return '__more__';
  return route ?? '__calc__';
}

/** AI 计划卡片跳转过来的预填：values 已合并默认值；run=必填齐全直接出结果；seq 让同页重复跳转也能生效 */
type AiPrefill = { calcId: string; values: CalcValues; run: boolean; seq: number };
/** 分享链接里的计算器字段 key（用于还原顶部标的额） */
function sharedAmountKey(calcId: string): string | null {
  return getCalculator(calcId)?.fields.find((f) => f.isCaseAmount)?.key ?? null;
}

export default function App() {
  /** 启动快照：带数据链接打开时，路由和参数一次定好；模块级只读一次，之后地址栏已清干净 */
  const [boot] = useState<SharePayload | null>(takeSharePayload);
  const [route, setRoute] = useState<string | null>(() => {
    if (boot?.kind === 'calc') return boot.calcId;
    if (isAdminEntry()) return '__pool-admin__';
    return '__calc__';
  });
  const [reportItems, setReportItems] = useState<ReportItem[]>([]);
  /** 案件标的额跨计算器复用：同一案件的受理费、律师费、诉讼成本总览用的是同一个数 */
  const [sharedAmount, setSharedAmount] = useState<number | null>(() =>
    bootAmount(boot, loadSharedAmount(), sharedAmountKey),
  );
  /** 细项手工金额：一键面板与各独立计算器双向同步的单一真源 */
  const [lineOverrides, setLineOverrides] = useState<LineOverrides>(loadLineOverrides);
  /** 「更多」浮层开关（H5 底栏收纳教程/关于/分享） */
  const [moreOpen, setMoreOpen] = useState(false);
  /** 底部分享弹层开关（顶栏分享图标唤起） */
  const [shareOpen, setShareOpen] = useState(false);
  /** 问AI 计划卡片跳转计算器的预填参数 */
  const [aiPrefill, setAiPrefill] = useState<AiPrefill | null>(null);
  const aiSeq = useRef(0);

  // ── 云服务状态 ──
  const [authChecked, setAuthChecked] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  // 登录态与云同步状态：首页登录条拿掉后，这些值不再在 UI 展示，
  // 但账户恢复与报告上云/拉取逻辑仍依赖 setter，故保留写入侧、忽略读取侧。
  const [, setAuthName] = useState('');
  const [, setAuthError] = useState('');
  const [, setSyncStatus] = useState<SyncStatus>('local');
  const [, setSyncMessage] = useState('');
  /** 初次云端加载未完成前不自动保存，避免用空报告覆盖云端已有数据 */
  const cloudLoaded = useRef(false);
  /** 报告变化时防抖保存的定时器 */
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 启动时先做 OAuth 回调分发（换取会话、清理 URL），在任何逻辑之前
  useEffect(() => {
    let alive = true;
    restoreAuth()
      .then((r) => {
        if (!alive) return;
        setSignedIn(r.signedIn);
        setAuthName(r.name);
        if (r.error) setAuthError(r.error);
      })
      .catch((e) => {
        if (!alive) return;
        setAuthError(e instanceof Error ? e.message : '登录状态检查失败');
      })
      .finally(() => alive && setAuthChecked(true));
    return () => {
      alive = false;
    };
  }, []);

  // 登录态确定后：已登录 → 拉云端报告覆盖本地；未登录 → 保持本地，标记 local
  useEffect(() => {
    if (!authChecked) return;
    cloudLoaded.current = false;
    if (!signedIn) {
      setSyncStatus('local');
      return;
    }
    let alive = true;
    setSyncStatus('saving');
    loadReport()
      .then((items) => {
        if (!alive) return;
        setReportItems(items);
        setSyncStatus('cloud');
        setSyncMessage('');
      })
      .catch((e) => {
        if (!alive) return;
        // 未登录竞态：按本地处理，不报错吓人
        if (e instanceof SignInRequired) {
          setSyncStatus('local');
        } else {
          setSyncStatus('error');
          setSyncMessage(e instanceof Error ? e.message : '读取云端报告失败');
        }
      })
      .finally(() => {
        if (alive) cloudLoaded.current = true;
      });
    return () => {
      alive = false;
    };
  }, [authChecked, signedIn]);

  // 报告变化 → 防抖 800ms 保存到云端（仅登录态、且初次加载已完成）
  useEffect(() => {
    if (!signedIn || !cloudLoaded.current) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      setSyncStatus('saving');
      saveReport(reportItems)
        .then(() => {
          setSyncStatus('cloud');
          setSyncMessage('');
        })
        .catch((e) => {
          setSyncStatus('error');
          setSyncMessage(e instanceof Error ? e.message : '保存失败');
        });
    }, 800);
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, [reportItems, signedIn]);

  useEffect(() => {
    try {
      if (sharedAmount === null) localStorage.removeItem(SHARED_AMOUNT_STORE);
      else localStorage.setItem(SHARED_AMOUNT_STORE, String(sharedAmount));
    } catch {
      /* 隐私模式禁用 localStorage 时静默降级：本会话内仍可复用 */
    }
  }, [sharedAmount]);

  useEffect(() => {
    saveLineOverrides(lineOverrides);
  }, [lineOverrides]);

  /** 手工填报某细项金额：null / 非法值即清除覆盖，回到自动测算值 */
  const setLineOverride = (calcId: string, amount: number | null) => {
    setLineOverrides((prev) => withOverride(prev, calcId, amount));
  };

  /** AI 计划卡片 → 打开对应计算器并预填参数：必填齐全直接出结果，缺项只填表单等用户补 */
  const goCalcFromAi = (calcId: string, values: CalcValues, run: boolean) => {
    const def = getCalculator(calcId);
    if (!def) return;
    const merged = { ...defaultValues(def), ...values };
    // 本页有「案件标的额」字段时同步顶部工具条：有值写入、没值清空，避免上次的标的额串进来
    const af = def.fields.find((f) => f.isCaseAmount);
    if (af) {
      const n = Number(merged[af.key]);
      setSharedAmount(Number.isFinite(n) && n > 0 ? n : null);
    }
    aiSeq.current += 1;
    setAiPrefill({ calcId, values: merged, run, seq: aiSeq.current });
    setRoute(calcId);
  };

  /** 统一导航出口：切页顺手收起「更多」浮层 */
  const go = (r: string) => { setMoreOpen(false); setRoute(r); };

  /** 把该计算器里的案件标的额记下来，供其他计算器复用 */
  const rememberAmount = (calcId: string, v: CalcValues) => {
    const def = getCalculator(calcId);
    const f = def?.fields.find((x) => x.isCaseAmount);
    if (!f) return;
    const n = Number(v[f.key]);
    if (Number.isFinite(n) && n > 0) setSharedAmount(n);
  };

  const addToReport = (calcId: string, values: CalcValues, meta: ProjectMetaValue) => {
    // 手工填报的细项金额一并带进报告，报告里显示的数字与面板/测算单同源
    const manual = lineOverrides[calcId];
    setReportItems((prev) => [...prev, makeReportItem(calcId, values, meta, manual)]);
    // 保全两项以手工为准：加入报告也不拿它的数额去改写全局标的额
    if (!['preservation-fee', 'preservation-guarantee-fee'].includes(calcId)) rememberAmount(calcId, values);
  };

  /** 多方案比对加入报告：一项里装多套参数，报告侧出对比表 */
  const addCompareToReport = (calcId: string, options: CalcOption[], meta: ProjectMetaValue) => {
    const def = ALL_CALCULATORS.find((c) => c.id === calcId);
    // 每个方案都要带上合并后的完整参数，否则报告侧收到 undefined 会静默算成 0
    const mergedOptions = options.map((o) => ({
      ...o,
      values: def ? mergeValues(def, {}, o.values) : o.values,
    }));
    const base = makeReportItem(calcId, mergedOptions[0]?.values ?? {}, meta);
    // 标题落盘：报告项名称就写「X 方案比对」，列表里一眼认出这是比对项
    const name = `${def?.name ?? calcId}（${mergedOptions.length} 方案比对）`;
    setReportItems((prev) => [...prev, { ...base, title: name, options: mergedOptions }]);
    if (options[0]) rememberAmount(calcId, options[0].values);
  };

  const activeTab = activeTabOf(route);
  /** 分享弹层与独立分享页共用的上下文：随当前路由与报告条目现算 */
  const shareCtx = useMemo(() => buildShareSheetCtx(route, reportItems), [route, reportItems]);

  return (
    <div className="app-shell">
      {/* 顶栏：简化为小印章 + 名称 + 主题按钮；完整品牌区与登录条移到「算」页首屏 */}
      <header className="topbar">
        <div className="brand">
          <span className="seal" aria-hidden="true">法</span>
          <div className="brand-text">
            <strong>{PRODUCT_NAME}</strong>
          </div>
        </div>
        <div className="topright">
          <button
            className="top-share"
            type="button"
            onClick={() => setShareOpen(true)}
            aria-label="分享这一页"
            title="分享这一页"
          >
            分享
          </button>
          <ThemeSwitcher />
        </div>
      </header>

      {/* 单视图：路由决定唯一内容，切 tab 只换视图，功能组件全部复用 */}
      <main className="app-view">
        <div className="main-inner">
          {/* 算 = 原首页全部内容（hero / 关于 / 查一下 / 一键测算 / 分类 / 报告 / 声明 / 下载）
              + 7 大类折叠速算；首页取消后「算」就是唯一落地页 */}
          {(route === null || route === '__calc__') && (
            <>
              {/* 3.10.0：最上面两张首屏卡——① 案件标的额（工具条）→ ② 一键测算（卡片）；
                  原先分别在 HomePage 首部与「查一下」之后，用户要求提到最前。 */}
              <HomeTopCards
                caseAmount={sharedAmount}
                onCaseAmountChange={setSharedAmount}
                sharedCount={SHARED_AMOUNT_CALC_COUNT}
                onAddQuickItems={(items) => setReportItems((prev) => {
                  // 同一计算器已存在则替换（保留顺序），避免一键多次点击堆叠重复项
                  const ids = new Set(items.map((i) => i.calcId));
                  const kept = prev.filter((i) => !ids.has(i.calcId));
                  return [...kept, ...items];
                })}
                onReport={() => go('__report__')}
                reportCount={reportItems.length}
                restoredQuick={boot?.kind === 'quick' ? boot : null}
                lineOverrides={lineOverrides}
                onSetLineOverride={setLineOverride}
              />
              {/* 首页不显示登录条（用户 2026-12-22 要求从「算」页拿掉）。
                  账号状态与云同步逻辑保留在 App 层，报告仍按登录态读写；
                  只是不再在首页露出登录入口。要恢复入口，把 authSlot 传回 AuthBar 即可。 */}
              <HomeHub
                authSlot={null}
                onSelect={go}
                onReport={() => go('__report__')}
                reportCount={reportItems.length}
              />
              <HomePage
                onSelect={go}
                onReport={() => go('__report__')}
                reportCount={reportItems.length}
                caseAmount={sharedAmount}
                onCaseAmountChange={setSharedAmount}
                sharedCount={SHARED_AMOUNT_CALC_COUNT}
                restoredQuick={boot?.kind === 'quick' ? boot : null}
                lineOverrides={lineOverrides}
                onSetLineOverride={setLineOverride}
                onAddQuickItems={(items) => setReportItems((prev) => {
                  // 同一计算器已存在则替换（保留顺序），避免一键多次点击堆叠重复项
                  const ids = new Set(items.map((i) => i.calcId));
                  const kept = prev.filter((i) => !ids.has(i.calcId));
                  return [...kept, ...items];
                })}
                showFoot={false}
              />
              <DesktopCalc
                caseAmount={sharedAmount}
                onCaseAmountChange={setSharedAmount}
                lineOverrides={lineOverrides}
                onSetLineOverride={setLineOverride}
                onAddReport={addToReport}
                onOpenDetail={go}
                reportCount={reportItems.length}
                onOpenReport={() => go('__report__')}
                sharedCount={SHARED_AMOUNT_CALC_COUNT}
              />
              <PromoFoot />
            </>
          )}
          {route === '__nav__' && (
            <SiteNav onGoCalc={(id) => go(id)} />
          )}
          {route === '__search__' && (
            <DesktopSearch onSelect={go} />
          )}
          {route === '__teach__' && (
            <DesktopTeach />
          )}
          {route === '__about__' && (
            <DesktopAbout />
          )}
          {route === '__share__' && (
            <SharePage ctx={shareCtx} />
          )}
          {route === '__pool-admin__' && (
            <Suspense fallback={<div style={{ padding: '28px 14px', textAlign: 'center', color: 'var(--text-3)' }}>正在打开站长管理页…</div>}>
              <PoolAdmin />
            </Suspense>
          )}
          {route === '__report__' && (
            <ReportBuilder items={reportItems} onChange={setReportItems} onBack={() => go('__calc__')} />
          )}
          {route !== null && !RESERVED_ROUTES.has(route) && (
            <CalcPage
              key={route}
              calcId={route}
              onBack={() => go('__calc__')}
              onAddToReport={addToReport}
              reportCount={reportItems.length}
              onOpenReport={() => go('__report__')}
              sharedAmount={sharedAmount}
              onAmountChange={setSharedAmount}
              onAddCompareToReport={addCompareToReport}
              restoredValues={boot?.kind === 'calc' && boot.calcId === route ? boot.values : null}
              restoredCompare={boot?.kind === 'calc' && boot.calcId === route ? boot.compare ?? null : null}
              prefill={aiPrefill && aiPrefill.calcId === route ? aiPrefill : null}
              manualAmount={lineOverrides[route] ?? null}
              onSetManualAmount={(amount) => setLineOverride(route, amount)}
            />
          )}
          {route === '__ai__' && (
            <div className="ai-page">
              <AiAskPanel onGoCalc={goCalcFromAi} />
            </div>
          )}
        </div>
      </main>

      {/* 底部主导航：5 个一级入口 + 更多。宽屏时整条栏移到左侧变竖栏 */}
      <nav className="tabbar" aria-label="主导航">
        {MAIN_TABS.map((t) => (
          <button
            key={t.route}
            className={`tab${activeTab === t.route ? ' on' : ''}`}
            onClick={() => go(t.route)}
          >
            <span className="g">{t.glyph}</span>
            <span>{t.label}</span>
            {t.route === '__report__' && reportItems.length > 0 && (
              <span className="tab-badge">{reportItems.length}</span>
            )}
          </button>
        ))}
        <button
          className={`tab more-btn${activeTab === '__more__' ? ' on' : ''}`}
          onClick={() => setMoreOpen((v) => !v)}
          aria-expanded={moreOpen}
        >
          <span className="g">···</span>
          <span>更多</span>
        </button>
      </nav>

      {/* 更多浮层：贴底栏向上弹出，收纳教程/关于 */}
      <div className={`more-menu${moreOpen ? ' on' : ''}`}>
        {MORE_TABS.map((t) => (
          <button key={t.route} onClick={() => go(t.route)}>
            <span className="g">{t.glyph}</span>
            <span>{t.label}</span>
          </button>
        ))}
      </div>
      {moreOpen && <div className="more-backdrop" onClick={() => setMoreOpen(false)} />}

      {/* 顶栏唤起的底部分享弹层（1:1 复刻目标页） */}
      <ShareSheet
        open={shareOpen}
        ctx={shareCtx}
        onClose={() => setShareOpen(false)}
        onOpenSharePage={() => { setShareOpen(false); go('__share__'); }}
      />
    </div>
  );
}

/** 供调试：暴露计算器总数 */
export const CALC_COUNT = ALL_CALCULATORS.length;
