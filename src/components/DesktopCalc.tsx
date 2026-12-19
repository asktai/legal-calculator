/**
 * PC 版「算」页 —— 随身版折叠速算骨架在宽屏上的对应。
 *
 * 设计取舍（就地写全）：
 * - 交互与随身版 calc tab 同构：7 大类手风琴 → 点开计算器 → 填参数 → 点「开始测算」→ 结果内嵌；
 * - 计算口径、组件（CalcForm/ResultView/ShareBar）全部复用，一行算法不改；
 * - 云同步 / 报告中心 / 标的额 / 手工金额一律接主站 App 的单一真源，本组件不另存一份；
 * - 每个计算器多一个「进详情页深算」入口，接现有 CalcPage——这就是「两种都要」。
 */
import { useMemo, useState } from 'react';
import { CATEGORIES, getByCategory, getCalculator, defaultValues } from '../core/calculators';
import { caseAmountField, missingRequiredFields } from '../core/types';
import type { CalcValues } from '../core/types';
import type { ProjectMetaValue } from './ProjectMeta';
import { CalcForm } from './CalcForm';
import { ResultView } from './ResultView';
import { ShareBar } from './ShareBar';
import type { ShareView } from '../core/share';
import { money } from '../core/format';
import { isManualOnly, validOverride, type LineOverrides } from '../core/lineOverrides';

interface Props {
  caseAmount: number | null;
  onCaseAmountChange: (amount: number | null) => void;
  lineOverrides: LineOverrides;
  onSetLineOverride: (calcId: string, amount: number | null) => void;
  onAddReport: (calcId: string, values: CalcValues, meta: ProjectMetaValue) => void;
  onOpenDetail: (calcId: string) => void;
  reportCount: number;
  onOpenReport: () => void;
  sharedCount: number;
}

/** 全局标的额覆盖到本页对应金额字段（没有该字段则原样返回） */
function withSharedAmount(base: CalcValues, amount: number | null, key: string | null): CalcValues {
  if (amount === null || key === null) return base;
  return { ...base, [key]: amount };
}

export function DesktopCalc({
  caseAmount, onCaseAmountChange, lineOverrides, onSetLineOverride,
  onAddReport, onOpenDetail, reportCount, onOpenReport, sharedCount,
}: Props) {
  const [openCat, setOpenCat] = useState<string | null>(CATEGORIES[0]?.id ?? null);
  const [activeCalc, setActiveCalc] = useState<string | null>(null);
  const [base, setBase] = useState<CalcValues>({});
  const [runValues, setRunValues] = useState<CalcValues | null>(null);
  const [attempted, setAttempted] = useState(false);
  const [showBasis, setShowBasis] = useState(false);

  const activeDef = activeCalc ? getCalculator(activeCalc) : undefined;
  const amountField = activeDef ? caseAmountField(activeDef) : null;
  const amountKey = amountField?.key ?? null;

  const values = useMemo(
    () => withSharedAmount(base, caseAmount, amountKey),
    [base, caseAmount, amountKey],
  );
  const missingFields = useMemo(
    () => (activeDef && attempted ? missingRequiredFields(activeDef, values) : []),
    [activeDef, attempted, values],
  );
  /** 报告/分享用定格后的参数；未测算时用当前展示值 */
  const reportValues = runValues ?? values;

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
    setShowBasis(false);
  };

  /** 点「开始测算」后才定格参数出结果；必填缺失时拦住并定位第一个字段 */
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
    const meta: ProjectMetaValue = {} as ProjectMetaValue;
    onAddReport(activeDef.id, reportValues, meta);
  };

  return (
    <div className="pc-page pc-calc">
      <div className="pc-page-head">
        <h2>算</h2>
        <span>45 个计算器 · 展开填数，当场出结果；要深算可点进详情页</span>
      </div>
      <div className="pc-cat-grid">
        {CATEGORIES.map((cat) => {
          const calcs = getByCategory(cat.id);
          const open = openCat === cat.id;
          return (
            <section className={`pc-cat${open ? ' open' : ''}`} key={cat.id}>
              <button
                className="pc-cat-head"
                onClick={() => {
                  setOpenCat(open ? null : cat.id);
                  setActiveCalc(null);
                  markDirty();
                }}
              >
                <span className="pc-cat-dot" style={{ background: cat.accent }} />
                <b>{cat.name}</b>
                <span className="pc-cat-count">{calcs.length}</span>
                <span className="pc-cat-arrow">{open ? '−' : '+'}</span>
              </button>
              {open && (
                <div className="pc-cat-body">
                  <p className="pc-cat-desc">{cat.desc}</p>
                  {calcs.map((c) => {
                    const active = activeCalc === c.id;
                    return (
                      <div className={`pc-calc${active ? ' active' : ''}`} key={c.id} data-pc-calc={c.id}>
                        <button className="pc-calc-title" onClick={() => pickCalc(c.id)}>
                          <span className="pc-calc-glyph">{c.glyph}</span>
                          <span className="pc-calc-name">{c.name}</span>
                          <span className="pc-calc-summary">{c.summary}</span>
                          <span className="pc-calc-arrow">{active ? '收起' : '展开 ›'}</span>
                        </button>
                        {active && (
                          <div className="pc-calc-panel">
                            <div className="calc-run-wrap">
                              <button type="button" className="btn btn-primary calc-run" onClick={runCalc}>
                                开始测算
                              </button>
                              <button
                                type="button"
                                className="btn pc-detail-btn"
                                onClick={() => onOpenDetail(c.id)}
                              >
                                进详情页深算 ›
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
                                if (key === amountKey && !activeManualOnly) {
                                  const n = Number(v);
                                  onCaseAmountChange(Number.isFinite(n) && n > 0 ? n : null);
                                }
                              }}
                              onReset={() => {
                                markDirty();
                                setBase(defaultValues(c));
                                if (amountKey !== null && !activeManualOnly) {
                                  const n = Number(defaultValues(c)[amountKey]);
                                  onCaseAmountChange(Number.isFinite(n) && n > 0 ? n : null);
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
                                  onChange={(e) => onSetLineOverride(c.id, validOverride(e.target.value))}
                                />
                                <span className="manual-amount-unit">元</span>
                                {activeManual !== null && (
                                  <button type="button" className="quick-amount-reset" onClick={() => onSetLineOverride(c.id, null)}>
                                    恢复自动
                                  </button>
                                )}
                              </div>
                              {activeManualOnly && <div className="manual-amount-note">本项以手工填报为准，改动不改写案件标的额。</div>}
                            </div>
                            {output ? (
                              <div className="ml-result pc-result">
                                <ResultView output={output} showBasis={showBasis} onToggleBasis={setShowBasis} />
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
      </div>
      <div className="pc-page-foot">
        共 {sharedCount} 个计算器共用顶部案件标的额 · 报告中心已选 {reportCount} 项
        <button className="pc-link" onClick={onOpenReport}>打开报告中心 ›</button>
      </div>
    </div>
  );
}
