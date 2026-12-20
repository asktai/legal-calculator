import { useEffect, useRef, useState } from 'react';
import { Sidebar } from './components/Sidebar';
import { AuthBar, type SyncStatus } from './components/AuthBar';
import { loadReport, restoreAuth, saveReport, SignInRequired } from './cloud/api';
import { PRODUCT_NAME } from './core/version';
import { HomePage, PromoFoot } from './components/HomePage';
import { DesktopCalc } from './components/DesktopCalc';
import { DesktopSearch } from './components/DesktopSearch';
import { DesktopTeach } from './components/DesktopTeach';
import { DesktopAbout } from './components/DesktopAbout';
import { CalcPage } from './components/CalcPage';
import { AiAskPanel } from './components/AiAskPanel';
import { SiteNav } from './components/SiteNav';
import { ReportBuilder, makeReportItem } from './components/ReportBuilder';
import type { ProjectMetaValue } from './components/ProjectMeta';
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

/** 路由：'__calc__' = 算（含原首页全部内容），'__report__' = 报告中心，'__ai__' = 问AI，'__nav__' = 网址导航，'__search__/__teach__/__about__' = 三页，其余为计算器 id */
const RESERVED_ROUTES = new Set(['__report__', '__calc__', '__ai__', '__nav__', '__search__', '__teach__', '__about__']);

/** AI 计划卡片跳转过来的预填：values 已合并默认值；run=必填齐全直接出结果；seq 让同页重复跳转也能生效 */
type AiPrefill = { calcId: string; values: CalcValues; run: boolean; seq: number };
/** 分享链接里的计算器字段 key（用于还原顶部标的额） */
function sharedAmountKey(calcId: string): string | null {
  return getCalculator(calcId)?.fields.find((f) => f.isCaseAmount)?.key ?? null;
}

export default function App() {
  /** 启动快照：带数据链接打开时，路由和参数一次定好；模块级只读一次，之后地址栏已清干净 */
  const [boot] = useState<SharePayload | null>(takeSharePayload);
  const [route, setRoute] = useState<string | null>(() =>
    boot?.kind === 'calc' ? boot.calcId : '__calc__',
  );
  const [reportItems, setReportItems] = useState<ReportItem[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);
  /** 案件标的额跨计算器复用：同一案件的受理费、律师费、诉讼成本总览用的是同一个数 */
  const [sharedAmount, setSharedAmount] = useState<number | null>(() =>
    bootAmount(boot, loadSharedAmount(), sharedAmountKey),
  );
  /** 细项手工金额：一键面板与各独立计算器双向同步的单一真源 */
  const [lineOverrides, setLineOverrides] = useState<LineOverrides>(loadLineOverrides);
  /** 问AI：抽屉开关（独立「问AI」页用 route='__ai__'，不占这个状态） */
  const [aiOpen, setAiOpen] = useState(false);
  /** 问AI 计划卡片跳转计算器的预填参数 */
  const [aiPrefill, setAiPrefill] = useState<AiPrefill | null>(null);
  const aiSeq = useRef(0);

  // ── 云服务状态 ──
  const [authChecked, setAuthChecked] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [authName, setAuthName] = useState('');
  const [authError, setAuthError] = useState('');
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('local');
  const [syncMessage, setSyncMessage] = useState('');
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
    setAiOpen(false);
    setRoute(calcId);
  };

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

  return (
    <div className="app">
      <Sidebar
        current={route}
        onSelect={(r) => { setAiOpen(false); setRoute(r); }}
        onReport={() => setRoute('__report__')}
        onNav={(r) => { setAiOpen(false); setRoute(r); }}
        reportCount={reportItems.length}
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        authSlot={
          authChecked ? (
            <AuthBar
              initialSignedIn={signedIn}
              initialName={authName}
              authError={authError}
              onSignedInChange={setSignedIn}
              syncStatus={syncStatus}
              syncMessage={syncMessage}
            />
          ) : null
        }
      />

      <main className="main">
        <div className="mobile-head">
          <button className="mobile-toggle" onClick={() => setMenuOpen(true)} aria-label="菜单">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M3 6h18M3 12h18M3 18h18" />
            </svg>
          </button>
          <b style={{ fontSize: 14 }}>{PRODUCT_NAME}</b>
          <button
            className="btn"
            style={{ marginLeft: 'auto', padding: '4px 10px', fontSize: 12 }}
            onClick={() => setRoute('__report__')}
          >
            报告{reportItems.length > 0 ? `（${reportItems.length}）` : ''}
          </button>
        </div>

        <div className="main-inner">
          {/* 算 = 原首页全部内容（hero / 关于 / 查一下 / 一键测算 / 分类 / 报告 / 声明 / 下载）
              + 7 大类折叠速算；首页取消后「算」就是唯一落地页 */}
          {(route === null || route === '__calc__') && (
            <>
              <HomePage
                onSelect={setRoute}
                onReport={() => setRoute('__report__')}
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
                onOpenDetail={setRoute}
                reportCount={reportItems.length}
                onOpenReport={() => setRoute('__report__')}
                sharedCount={SHARED_AMOUNT_CALC_COUNT}
              />
              <PromoFoot />
            </>
          )}
          {route === '__nav__' && (
            <SiteNav onGoCalc={(id) => { setAiOpen(false); setRoute(id); }} />
          )}
          {route === '__search__' && (
            <DesktopSearch onSelect={setRoute} />
          )}
          {route === '__teach__' && (
            <DesktopTeach />
          )}
          {route === '__about__' && (
            <DesktopAbout />
          )}
          {route === '__report__' && (
            <ReportBuilder items={reportItems} onChange={setReportItems} onBack={() => setRoute('__calc__')} />
          )}
          {route !== null && !RESERVED_ROUTES.has(route) && (
            <CalcPage
              key={route}
              calcId={route}
              onBack={() => setRoute('__calc__')}
              onAddToReport={addToReport}
              reportCount={reportItems.length}
              onOpenReport={() => setRoute('__report__')}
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

          {/* 问AI：独立页（route='__ai__'）或抽屉（aiOpen）共用同一个面板实例，切来切去会话不丢 */}
          {(route === '__ai__' || aiOpen) &&
            (aiOpen ? (
              <div className="ai-drawer-mask" onClick={() => setAiOpen(false)}>
                <div className="ai-drawer" onClick={(e) => e.stopPropagation()}>
                  <AiAskPanel variant="drawer" onGoCalc={goCalcFromAi} onClose={() => setAiOpen(false)} />
                </div>
              </div>
            ) : (
              <div className="ai-page">
                <AiAskPanel onGoCalc={goCalcFromAi} />
              </div>
            ))}
        </div>
      </main>

      {/* 右下角悬浮入口：任何页面一键唤起问AI（已在问AI 页时不显示） */}
      {route !== '__ai__' && (
        <button className="ai-fab" onClick={() => setAiOpen(true)} aria-label="问AI">
          <span className="ai-fab-ico">✦</span>
          <span>问AI</span>
        </button>
      )}

      {/* 手机端右下角悬浮报告入口：无需点顶栏或展开菜单，一眼可见一按即达 */}
      <button
        className="report-fab"
        onClick={() => setRoute('__report__')}
        aria-label="打开报告中心"
      >
        <span className="fab-icon">📋</span>
        <span className="fab-text">报告</span>
        {reportItems.length > 0 && <span className="fab-count">{reportItems.length}</span>}
      </button>
    </div>
  );
}

/** 供调试：暴露计算器总数 */
export const CALC_COUNT = ALL_CALCULATORS.length;
