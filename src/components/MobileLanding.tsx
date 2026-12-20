/**
 * 手机竖版门面页主体。
 *
 * 设计取舍（就地写全，不靠跳转）：
 * - 与完整工具站共用计算引擎与组件（CalcForm/ResultView/cloud api），不重写计算逻辑；
 * - 云同步逻辑在本文件内自包含一份，不改 App.tsx——门面页是新增页，现有站一行不动；
 * - 一次只展开一个计算器，避免竖版页面被 45 项的列表撑得过长；
 * - 7 大类手风琴，默认展开第一类（诉讼费用）。
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { CATEGORIES, getByCategory, getCalculator, defaultValues, ALL_CALCULATORS, searchCalculators } from '../core/calculators';
import { caseAmountField, missingRequiredFields } from '../core/types';
import type { CalcValues } from '../core/types';
import type { ReportItem } from '../core/report';
import { makeReportItem } from '../components/ReportBuilder';
import type { ProjectMetaValue } from '../components/ProjectMeta';
import { CalcForm } from '../components/CalcForm';
import { ResultView } from '../components/ResultView';
import { AmountBar } from '../components/AmountBar';
import { QuickCalcCard } from '../components/QuickCalcCard';
import { AuthBar, type SyncStatus } from '../components/AuthBar';
import { loadReport, restoreAuth, saveReport, SignInRequired } from '../cloud/api';
import { PRODUCT_NAME, VERSION, WEB_VERSION } from '../core/version';
import { QR_TOOL_SITE, QR_SKILL_DOWNLOAD } from '../assets/qrDataUrl';
import { takeSharePayload, bootAmount } from '../core/share';
import type { SharePayload, ShareView } from '../core/share';
import { money } from '../core/format';
import { ShareBar } from '../components/ShareBar';
import { SkillShare } from '../components/SkillShare';
import { AiAskPanel } from '../components/AiAskPanel';
import { SiteNav } from '../components/SiteNav';
import { loadLineOverrides, saveLineOverrides, withOverride, isManualOnly, validOverride, type LineOverrides } from '../core/lineOverrides';

const TOOL_SITE = 'https://legal-calculator-suite.app.workbuddy.host/?sharecode=H7T3ASDJM6';
/** 技能包下载页（WorkBuddy 技能版落地页） */
const SKILL_SITE = 'https://legal-calc-skill.app.workbuddy.host/?sharecode=QMU2663FUP';
/** GitHub 备用站（Pages，主站打不开时走这个） */
const GHPAGES_SITE = 'https://asktai.github.io/FAJSQDQ/';
const REPORT_STORE = 'legal-calculator.mobile-report';
/** 案件标的额：与完整站共用同一个存储键，两个入口填的数能互通 */
const SHARED_AMOUNT_STORE = 'legal-calculator.shared-amount';
/** 参与共用标的额的计算器数量（工具条要说明「几处同步」） */
const SHARED_AMOUNT_CALC_COUNT = ALL_CALCULATORS.filter((d) =>
  d.fields.some((f) => f.isCaseAmount),
).length;

/** 读回上次填写的案件标的额；非正数视为没有 */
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

/** 把共享标的额覆盖到本页对应的金额字段（没有该字段则原样返回） */
function withSharedAmount(base: CalcValues, amount: number | null, key: string | null): CalcValues {
  if (amount === null || key === null) return base;
  return { ...base, [key]: amount };
}

/** 未登录时的本地报告（本机留存，登录后并入云端） */
function loadLocalReport(): ReportItem[] {
  try {
    const raw = localStorage.getItem(REPORT_STORE);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

/** 分享链接里的计算器字段 key（用于还原顶部标的额） */
function sharedAmountKey(calcId: string): string | null {
  return getCalculator(calcId)?.fields.find((f) => f.isCaseAmount)?.key ?? null;
}

export function MobileLanding() {
  /** 启动快照：带数据链接打开时一次定好路由与参数，地址栏随即清干净 */
  const [boot] = useState<SharePayload | null>(takeSharePayload);
  const bootCalc = boot?.kind === 'calc' ? boot : null;
  // ── 分组手风琴：默认展开第一类；还原计算器时自动展开它所在分类 ──
  const [openCat, setOpenCat] = useState<string | null>(() => {
    if (!bootCalc) return CATEGORIES[0]?.id ?? null;
    const def = getCalculator(bootCalc.calcId);
    return def?.category ?? CATEGORIES[0]?.id ?? null;
  });
  const [activeCalc, setActiveCalc] = useState<string | null>(() => bootCalc?.calcId ?? null);
  // 表单原始值（base）与展示值（values）分开：顶部标的额是全局值，覆盖本页金额字段，
  // 但不动 base——切走再切回来，用户自己填的其他参数还在。
  const [base, setBase] = useState<CalcValues>(() => bootCalc?.values ?? {});
  /** 案件标的额：填一次，6 个相关计算器自动同步 */
  const [sharedAmount, setSharedAmount] = useState<number | null>(() =>
    bootAmount(boot, loadSharedAmount(), sharedAmountKey),
  );
  /** 细项手工金额：与完整站共用 localStorage 存储键，两端同一份数 */
  const [lineOverrides, setLineOverrides] = useState<LineOverrides>(loadLineOverrides);
  useEffect(() => { saveLineOverrides(lineOverrides); }, [lineOverrides]);
  const setLineOverride = (calcId: string, amount: number | null) => {
    setLineOverrides((prev) => withOverride(prev, calcId, amount));
  };
  // 法律依据默认折叠：结果先看得清，需要时再点「展开」（开关状态保留在本页）
  const [showBasis, setShowBasis] = useState(false);
  const [toast, setToast] = useState('');
  /** 与完整站一致：点「开始测算」后才定格参数出结果 */
  const [runValues, setRunValues] = useState<CalcValues | null>(() => bootCalc?.values ?? null);
  const [attempted, setAttempted] = useState(false);

  // ── 云同步（自包含，逻辑与 App 一致）──
  const [authChecked, setAuthChecked] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [authName, setAuthName] = useState('');
  const [authError, setAuthError] = useState('');
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('local');
  const [syncMessage, setSyncMessage] = useState('');
  const cloudLoaded = useRef(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [reportItems, setReportItems] = useState<ReportItem[]>(loadLocalReport);
  const [showReport, setShowReport] = useState(false);
  // ── 推广区「查一下」：搜索 + 分类筛选 ──
  const [promoQuery, setPromoQuery] = useState('');
  const [promoCat, setPromoCat] = useState('全部');
  // ── 底部 tab（算 / 查 / 问AI / 导航 / 教程 / 关于；首页已并入「算」） ──
  const [activeTab, setActiveTab] = useState<'calc' | 'search' | 'ai' | 'nav' | 'teach' | 'about'>('calc');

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
        // 云端有数据用云端；云端为空则把本机已存的并上去（首次迁移）
        setReportItems((local) => (items.length > 0 ? items : local));
        setSyncStatus('cloud');
        setSyncMessage('');
      })
      .catch((e) => {
        if (!alive) return;
        if (e instanceof SignInRequired) setSyncStatus('local');
        else {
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

  useEffect(() => {
    try {
      localStorage.setItem(REPORT_STORE, JSON.stringify(reportItems));
    } catch {
      /* 隐私模式降级：仅本会话有效 */
    }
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
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 2200);
    return () => clearTimeout(t);
  }, [toast]);

  // 标的额持久化：与完整站同 key，刷新/重开都在
  useEffect(() => {
    try {
      if (sharedAmount === null) localStorage.removeItem(SHARED_AMOUNT_STORE);
      else localStorage.setItem(SHARED_AMOUNT_STORE, String(sharedAmount));
    } catch {
      /* 隐私模式降级：本会话内仍可复用 */
    }
  }, [sharedAmount]);

  const activeDef = activeCalc ? getCalculator(activeCalc) : undefined;
  const amountField = activeDef ? caseAmountField(activeDef) : null;
  const amountKey = amountField?.key ?? null;

  /** 顶部工具条显示值：全局值优先；没设全局时用本页金额字段默认值，避免「顶部空着、表单按默认在算」 */
  const effectiveAmount = useMemo(() => {
    if (sharedAmount !== null) return sharedAmount;
    if (amountKey === null) return null;
    const n = Number(base[amountKey] ?? defaultValues(activeDef!)[amountKey]);
    return Number.isFinite(n) && n > 0 ? n : null;
  }, [sharedAmount, amountKey, base, activeDef]);

  /** 本页实际参与计算的展示值：全局标的额覆盖对应字段 */
  const values = useMemo(
    () => withSharedAmount(base, sharedAmount, amountKey),
    [base, sharedAmount, amountKey],
  );

  const missingFields = useMemo(
    () => (activeDef && attempted ? missingRequiredFields(activeDef, values) : []),
    [activeDef, attempted, values],
  );
  const reportValues = runValues ?? values;

  /** 当前展开计算器的手工金额（与面板双向同步） */
  const activeManual = activeCalc ? (lineOverrides[activeCalc] ?? null) : null;
  const activeManualOnly = activeCalc ? isManualOnly(activeCalc) : false;

  const output = useMemo(() => {
    if (!activeDef || !runValues) return null;
    let result;
    try {
      result = activeDef.calc(runValues);
    } catch {
      return null;
    }
    // 手工填报优先：与一键面板、报告说同一个数
    if (activeManual !== null && result) {
      const auto = result.main.value;
      result = {
        ...result,
        main: {
          ...result.main,
          value: money(activeManual),
          sub: `手工填报（自动测算 ${auto}${result.main.unit ?? ''}）`,
        },
      };
    }
    return result;
  }, [activeDef, runValues, activeManual]);

  /** 任何参数改动都让旧结果失效，必须重新点「开始测算」 */
  const markDirty = () => {
    setRunValues(null);
    setAttempted(false);
  };

  const pickCalc = (id: string) => {
    markDirty();
    if (activeCalc === id) {
      setActiveCalc(null);
      return;
    }
    const def = getCalculator(id);
    setBase(def ? defaultValues(def) : {});
    setActiveCalc(id);
    setShowBasis(false); // 切换计算器时同样默认折叠依据，与初始值一致
  };

  /** 问AI 计划卡片 → 展开对应计算器并预填：必填齐全直接出结果，缺项只填表单等用户补 */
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
    setBase(merged);
    setActiveCalc(calcId);
    setRunValues(run ? merged : null);
    setAttempted(false);
    setShowBasis(false);
    setOpenCat(def.category);
    setActiveTab('calc');
    window.setTimeout(() => {
      const el = document.querySelector<HTMLElement>(`[data-ml-calc="${calcId}"]`);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 120);
  };

  /** 顶部标的额改动：更新全局值，并回写到当前展开计算器的金额字段（两处说同一个数） */
  const handleAmountChange = (next: number | null) => {
    markDirty();
    // 保全两项以手工填报为准，顶部工具条的改动也不反写全局标的额
    if (!activeManualOnly) setSharedAmount(next);
    if (next !== null && amountKey !== null) {
      setBase((prev) => ({ ...prev, [amountKey]: next }));
    }
  };

  /** 点击后才定格参数出结果；必填缺失时拦住并定位到第一个字段 */
  const runCalc = () => {
    if (!activeDef) return;
    const missing = missingRequiredFields(activeDef, values);
    if (missing.length > 0) {
      setAttempted(true);
      setRunValues(null);
      const key = missing[0].key;
      window.setTimeout(() => {
        const el = document.querySelector<HTMLElement>(
          `[data-field-key="${key}"] input, [data-field-key="${key}"] select`,
        );
        el?.focus();
        el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }, 0);
      return;
    }
    setAttempted(false);
    setRunValues(values);
  };

  const addToReport = () => {
    if (!activeDef || !output) return;
    // 门面页没有案件元信息表单，用空元信息即可（makeReportItem 有默认处理）
    const meta: ProjectMetaValue = {} as ProjectMetaValue;
    const item = makeReportItem(activeDef.id, reportValues, meta, activeManual);
    setReportItems((prev) => [...prev, item]);
    setToast('已加入报告');
  };

  return (
    <div className="ml-page">
      {/* 算 = 原首页全部内容（hero / 标的额 / 登录 / 报告入口 / 一键测算）+ 7 大类折叠速算 */}
      {activeTab === 'calc' && (
      <>
      <header className="ml-hero">
        <div className="ml-brand">
          <span className="ml-glyph">⚖</span>
          <div>
            <h1>{PRODUCT_NAME}</h1>
            <p>{ALL_CALCULATORS.length} 项法律计算 · 手机打开即用</p>
          </div>
        </div>
        <p className="ml-tagline">诉讼费、利息、赔偿金、工伤……填几个数，当场算准。</p>
        {/* 案件标的额工具条：常驻页头，填一次各计算器自动同步（与完整站同款） */}
        <div className="ml-amount-wrap">
          <AmountBar
            amount={effectiveAmount}
            onChange={handleAmountChange}
            appliesHere={amountKey !== null}
            fieldLabel={amountField?.label ?? null}
            sharedCount={SHARED_AMOUNT_CALC_COUNT}
          />
        </div>
        <div className="ml-auth">
          <AuthBar
            initialSignedIn={signedIn}
            initialName={authName}
            authError={authError}
            onSignedInChange={setSignedIn}
            syncStatus={syncStatus}
            syncMessage={syncMessage}
          />
        </div>
        <button className="ml-report-entry" onClick={() => setShowReport(true)}>
          我的报告（{reportItems.length}） <span>›</span>
        </button>
      </header>

      {/* 一键测算：四套诉讼场景预设，与完整站同一组件。放在 hero 之后、
          分类列表之前——不塞进 hero，避免本已很长的首屏再变重。 */}
      <div className="ml-quick-wrap">
        <QuickCalcCard
          caseAmount={effectiveAmount}
          onAmountChange={setSharedAmount}
          onAddToReport={(items) => setReportItems((prev) => {
            const ids = new Set(items.map((i) => i.calcId));
            return [...prev.filter((i) => !ids.has(i.calcId)), ...items];
          })}
          onOpenReport={() => setShowReport(true)}
          restored={boot?.kind === 'quick' ? boot : null}
          lineOverrides={lineOverrides}
          onSetLineOverride={setLineOverride}
        />
      </div>
      <main className="ml-body">
        {CATEGORIES.map((cat) => {
          const calcs = getByCategory(cat.id);
          const open = openCat === cat.id;
          return (
            <section className={`ml-cat${open ? ' open' : ''}`} key={cat.id}>
              <button
                className="ml-cat-head"
                onClick={() => {
                  markDirty();
                  setOpenCat(open ? null : cat.id);
                  setActiveCalc(null);
                }}
              >
                <span className="ml-cat-dot" style={{ background: cat.accent }} />
                <span className="ml-cat-name">{cat.name}</span>
                <span className="ml-cat-count">{calcs.length}</span>
                <span className="ml-cat-arrow">{open ? '−' : '+'}</span>
              </button>
              {open && (
                <div className="ml-cat-body">
                  <p className="ml-cat-desc">{cat.desc}</p>
                  {calcs.map((c) => {
                    const active = activeCalc === c.id;
                    return (
                      <div className={`ml-calc${active ? ' active' : ''}`} key={c.id} data-ml-calc={c.id}>
                        <button className="ml-calc-title" onClick={() => pickCalc(c.id)}>
                          <span className="ml-calc-glyph">{c.glyph}</span>
                          <span className="ml-calc-name">{c.name}</span>
                          <span className="ml-calc-summary">{c.summary}</span>
                          <span className="ml-calc-arrow">{active ? '收起' : '计算 ›'}</span>
                        </button>
                        {active && (
                          <div className="ml-calc-panel">
                            <div className="calc-run-wrap">
                              <button type="button" className="btn btn-primary calc-run" onClick={runCalc}>
                                开始测算
                              </button>
                              {attempted && missingFields.length > 0 && (
                                <span className="calc-run-tip">
                                  请先填写：{missingFields.map((f) => f.label).join('、')}
                                </span>
                              )}
                            </div>
                            <CalcForm
                              def={c}
                              values={values}
                              onChange={(key, v) => {
                                markDirty();
                                setBase((prev) => ({ ...prev, [key]: v }));
                                // 本页金额字段改动回写全局，供其他计算器同步（与完整站一致）
                                // 保全两项例外：以手工填报为准，不改写全局标的额
                                if (key === amountKey && !activeManualOnly) {
                                  const n = Number(v);
                                  setSharedAmount(Number.isFinite(n) && n > 0 ? n : null);
                                }
                              }}
                              onReset={() => {
                                markDirty();
                                setBase(defaultValues(c));
                                if (amountKey !== null && !activeManualOnly) {
                                  const n = Number(defaultValues(c)[amountKey]);
                                  setSharedAmount(Number.isFinite(n) && n > 0 ? n : null);
                                }
                              }}
                              missingKeys={missingFields.map((f) => f.key)}
                              bare
                            />
                            <div className="manual-amount-box">
                              <div className="manual-amount-head">
                                <b>手工填报金额</b>
                                <span>填了以它为准，一键测算同步同一数</span>
                              </div>
                              <div className="manual-amount-row">
                                <input
                                  type="number"
                                  min="0"
                                  step="1"
                                  aria-label="手工填报金额，留空恢复自动测算"
                                  value={activeManual !== null ? String(activeManual) : ''}
                                  placeholder="留空按自动测算"
                                  onFocus={(e) => e.currentTarget.select()}
                                  onChange={(e) => setLineOverride(c.id, validOverride(e.target.value))}
                                />
                                <span className="manual-amount-unit">元</span>
                                {activeManual !== null && (
                                  <button type="button" className="quick-amount-reset" onClick={() => setLineOverride(c.id, null)}>
                                    恢复自动
                                  </button>
                                )}
                              </div>
                              {activeManualOnly && <div className="manual-amount-note">本项以手工填报为准，改动不改写案件标的额。</div>}
                            </div>
                            {output ? (
                              <div className="ml-result">
                                <ResultView
                                  output={output}
                                  showBasis={showBasis}
                                  onToggleBasis={setShowBasis}
                                />
                                <button className="ml-add-report" onClick={addToReport}>
                                  加入报告
                                </button>
                                <ShareBar
                                  payload={{ v: 1, kind: 'calc', calcId: c.id, values: reportValues }}
                                  view={{
                                    title: `${c.name} · 测算结果`,
                                    subtitle: c.summary,
                                    lines: output.steps.map((s) => ({
                                      label: s.label,
                                      value: String(s.value),
                                      emphasis: !!s.emphasis,
                                    })),
                                    totalLabel: output.main.label,
                                    total: `${output.main.value}${output.main.unit ? ' ' + output.main.unit : ''}`,
                                    note: output.main.sub || undefined,
                                  } satisfies ShareView}
                                  imageName={`${c.name}_测算结果`}
                                />
                              </div>
                            ) : (
                              <div className="result-pending">
                                {attempted && missingFields.length > 0
                                  ? `请先填写：${missingFields.map((f) => f.label).join('、')}`
                                  : '参数填好后，点「开始测算」查看结果'}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          );
        })}
      </main>
      </>
      )}

      {/* ── 推广区：查一下（可搜可筛，点开即算） + 下载码 ── */}
      {activeTab === 'search' && (
      <section className="ml-promo">
        <div className="ml-promo-head">
          <h2>查一下</h2>
          <span>搜计算器，或按分类找</span>
        </div>
        <div className="ml-promo-search">
          <input
            type="search"
            value={promoQuery}
            onChange={(e) => setPromoQuery(e.target.value)}
            placeholder="搜：受理费 / 利息 / 工伤 / 违约金 / 时效…"
            autoComplete="off"
            aria-label="搜索计算器"
          />
        </div>
        <div className="ml-promo-chips">
          {['全部', ...CATEGORIES.map((c) => c.name)].map((c) => (
            <button
              key={c}
              type="button"
              className={`ml-promo-chip${promoCat === c ? ' on' : ''}`}
              onClick={() => setPromoCat(c)}
            >
              {c}
            </button>
          ))}
        </div>
        {(() => {
          const catId = promoCat === '全部' ? null : CATEGORIES.find((c) => c.name === promoCat)?.id ?? null;
          const base = promoQuery.trim() ? searchCalculators(promoQuery) : ALL_CALCULATORS;
          const list = catId ? base.filter((c) => c.category === catId) : base;
          if (list.length === 0) return <p className="ml-promo-empty">没查到。换个说法试试。</p>;
          return (
            <div className="ml-promo-list">
              {list.map((c) => (
                <button
                  key={c.id}
                  className="ml-promo-item"
                  onClick={() => {
                    pickCalc(c.id);
                    // 展开它所属分类，切到「算」tab 并滚动到该计算器
                    setOpenCat(c.category);
                    setActiveTab('calc');
                    window.setTimeout(() => {
                      const el = document.querySelector<HTMLElement>(`[data-ml-calc="${c.id}"]`);
                      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    }, 120);
                  }}
                >
                  <span className="ml-promo-glyph">{c.glyph}</span>
                  <span className="ml-promo-main">
                    <b>{c.name}</b>
                    <span>{c.summary}</span>
                  </span>
                </button>
              ))}
            </div>
          );
        })()}
      </section>
      )}

      {activeTab === 'ai' && (
      <section className="ml-ai">
        <AiAskPanel onGoCalc={goCalcFromAi} />
      </section>
      )}

      {activeTab === 'nav' && (
      <section className="ml-nav">
        <SiteNav variant="mobile" onGoCalc={(id) => goCalcFromAi(id, {}, false)} />
      </section>
      )}

      {activeTab === 'teach' && (
      <section className="ml-teach">
        <div className="ml-promo-head" style={{ marginBottom: 10 }}>
          <h2>教程</h2>
          <span>怎么用，怎么装</span>
        </div>
        <p className="ml-promo-hint" style={{ marginBottom: 12 }}>
          这一页讲<b>怎么用</b>，不讲判据。不知道从哪下手，按下面五步走一遍就行。
        </p>

        <h3 className="ml-teach-h">五步入门</h3>
        {[
          {
            n: '一', t: '选一个计算器',
            why: '45 个计算器按 7 大类排好，先确认要算的是哪一类——选错了，填再多数也白搭。',
            how: '去「算」tab 点分类展开，或去「查」tab 搜「受理费 / 利息 / 工伤」直接点开。',
            bad: '搜不到就去翻计算器名字——名字跟口语不一样（「财产案件受理费」不是「诉讼费」）。',
          },
          {
            n: '二', t: '填案件标的额',
            why: '很多计算器只有一个入口：标的额。它填对，后面自动算；填错，全错。',
            how: '在最上面的「案件标的额」填一个数，全站共享——受理费、律师费、保全费都会自动跟着变。',
            bad: '把逐项费用（律师费、保全费）也填进标的额——那是算出来的，不是输入的。',
          },
          {
            n: '三', t: '改细项（有的话）',
            why: '有些计算器有可手填的细项，比如律师费、保全保险费——填了就按你的数，不填按标准。',
            how: '看结果表里的「细项」一列，能改的就点开改，改完数字会双向同步回对应计算器。',
            bad: '以为不填就是零——不填是按标准算，不是不算。',
          },
          {
            n: '四', t: '看结果和依据',
            why: '每个结果下面都有分步明细 + 法律依据，这是跟「拍脑袋」的区别。',
            how: '结果页往下拉，看「分步明细」每一行怎么算的；再看「法律依据」是哪一条。',
            bad: '只看总数不看明细——总数对了但明细用错了费率，换个标的额就露馅。',
          },
          {
            n: '五', t: '加报告，导出',
            why: '把几个计算项凑成一份能发出去的测算单，比截图零散数字体面。',
            how: '结果下点「加入报告」→ 右上角「我的报告」→ 勾选格式导出（Markdown / Word / Excel / HTML / PDF / PNG）。',
            bad: '只截图发结果——对方不知道口径，也复制不走。',
          },
        ].map((st) => (
          <div className="ml-teach-step" key={st.n}>
            <div className="ml-teach-no">{st.n}</div>
            <div className="ml-teach-tx">
              <b>{st.n}、{st.t}</b>
              <p><i>为什么要有这步</i>{st.why}</p>
              <p><i>怎么做</i>{st.how}</p>
              <p className="ml-teach-bad"><i>最容易错</i>{st.bad}</p>
            </div>
          </div>
        ))}

        <h3 className="ml-teach-h">装法三步</h3>
        <div className="ml-teach-install">
          <div><b>1</b><span><b>.skill 版</b>：拖进 WorkBuddy 窗口，或放进技能目录。</span></div>
          <div><b>2</b><span><b>zip 版</b>：解压得 <code>legal-calculator-suite</code> 文件夹，WorkBuddy 里「本地导入」。</span></div>
          <div><b>3</b><span>装完说一句「算一下诉讼费」或「帮我算个利息」，它就会接上。</span></div>
        </div>

        <h3 className="ml-teach-h">在微信里？先切浏览器</h3>
        <p className="ml-promo-hint">
          微信内置浏览器不允许直接下载 <code>.skill</code> / <code>.zip</code>。点右上角「⋯」→「在浏览器打开」，同一页再点下载按钮就行。
        </p>

        <p className="ml-disclaimer">测算结果仅供参考，不构成法律意见。v{WEB_VERSION}</p>
      </section>
      )}

      {activeTab === 'about' && (
      <section className="ml-about">
        <div className="ml-about-head">
          <span className="ml-about-seal">法</span>
          <div>
            <b>法律计算器大全</b>
            <span>把「算不清」变成「当场算准」</span>
          </div>
        </div>
        <p className="ml-about-meta">{ALL_CALCULATORS.length} 个计算器 · 7 大类 · 网页版 V{WEB_VERSION} 基于 技能内核 V{VERSION} · 版本号各自独立 · 本地计算不上传</p>
        <h3>声明</h3>
        <div className="ml-about-claim">
          <p><b>给的是测算，不是替你做判断。</b>工具帮你按法定口径把数字算清、把依据列明；但结果能不能直接用、适用范围对不对，还得你结合案情拍板。</p>
          <p><b>测算结果仅供参考，不构成法律意见。</b>法律法规与收费标准可能修订，正式使用前请核对现行有效文本。</p>
          <p><b>本地计算，案件数据不上传。</b>计算全部在本机完成，不收集、不存储你的输入内容。</p>
          <p><b>许可：</b>个人使用免费；商业使用须取得书面授权。</p>
        </div>
        <h3>下载</h3>
        <p className="ml-promo-hint" style={{ marginBottom: 10 }}>
          网页版扫了就能用，不装东西；技能包扫码下载，装进 WorkBuddy 或支持技能的平台。
        </p>
        <div className="ml-qr-grid">
          <div className="ml-qr-box">
            <img src={QR_TOOL_SITE} alt="网页版二维码" className="ml-qr" />
            <b>网页版</b>
            <span>打开就能用，不装东西<br />可存为书签</span>
            <div className="ml-qlinks">
              <a href={TOOL_SITE} target="_blank" rel="noopener noreferrer">点击访问主站</a>
              <a className="alt" href={GHPAGES_SITE} target="_blank" rel="noopener noreferrer">备用站 · GitHub</a>
            </div>
          </div>
          <div className="ml-qr-box">
            <img src={QR_SKILL_DOWNLOAD} alt="技能包二维码" className="ml-qr" />
            <b>技能包</b>
            <span>装进 WorkBuddy 后说「算一下」<br />别的平台用通用版 zip</span>
            <div className="ml-qlinks">
              <a href={SKILL_SITE} target="_blank" rel="noopener noreferrer">点击访问主站</a>
              <a className="alt" href={GHPAGES_SITE + 'dl.html'} target="_blank" rel="noopener noreferrer">备用站 · GitHub</a>
            </div>
          </div>
        </div>
        <SkillShare />
        <p className="ml-disclaimer">作者：爱写程序的律师 · 法律计算器大全 · V{WEB_VERSION}</p>
      </section>
      )}

      {/* 右下角悬浮入口：任何 tab 一键进问AI（已在问AI 页不显示） */}
      {activeTab !== 'ai' && (
        <button className="ai-fab ai-fab-ml" onClick={() => setActiveTab('ai')} aria-label="问AI">
          <span className="ai-fab-ico">✦</span>
          <span>问AI</span>
        </button>
      )}

      <nav className="ml-tabbar">
        <button className={`ml-tab${activeTab === 'calc' ? ' on' : ''}`} onClick={() => setActiveTab('calc')}>
          <span className="g">Σ</span><span>算</span>
        </button>
        <button className={`ml-tab${activeTab === 'search' ? ' on' : ''}`} onClick={() => setActiveTab('search')}>
          <span className="g">⌕</span><span>查</span>
        </button>
        <button className={`ml-tab ml-tab-ai${activeTab === 'ai' ? ' on' : ''}`} onClick={() => setActiveTab('ai')}>
          <span className="g">✦</span><span>问AI</span>
        </button>
        <button className={`ml-tab${activeTab === 'nav' ? ' on' : ''}`} onClick={() => setActiveTab('nav')}>
          <span className="g">☰</span><span>导航</span>
        </button>
        <button className={`ml-tab${activeTab === 'teach' ? ' on' : ''}`} onClick={() => setActiveTab('teach')}>
          <span className="g">✎</span><span>教程</span>
        </button>
        <button className={`ml-tab${activeTab === 'about' ? ' on' : ''}`} onClick={() => setActiveTab('about')}>
          <span className="g">ⓘ</span><span>关于</span>
        </button>
      </nav>

      {showReport && (
        <div className="ml-drawer-mask" onClick={() => setShowReport(false)}>
          <div className="ml-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="ml-drawer-head">
              <b>我的报告（{reportItems.length}）</b>
              <button onClick={() => setShowReport(false)}>关闭</button>
            </div>
            {!signedIn && (
              <p className="ml-drawer-tip">当前为本机保存。登录后自动同步到账号，换设备也能看。</p>
            )}
            {reportItems.length === 0 ? (
              <p className="ml-drawer-empty">
                还没有报告。先点开上面任意一个计算器，填好数字算出结果后，点「加入报告」，这里就会出现条目。
              </p>
            ) : (
              <ul className="ml-report-list">
                {reportItems.map((it, i) => (
                  <li key={i}>
                    <span>{it.title}</span>
                    <button
                      onClick={() => setReportItems((prev) => prev.filter((_, idx) => idx !== i))}
                    >
                      删除
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {toast && <div className="ml-toast">{toast}</div>}
    </div>
  );
}

/** 供调试：暴露计算器总数（与完整站一致） */
export const CALC_COUNT = ALL_CALCULATORS.length;
