import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { caseAmountField, missingRequiredFields } from '../core/types';
import type { CalcValues } from '../core/types';
import { getCalculator, defaultValues, CATEGORIES, ALL_CALCULATORS } from '../core/calculators';
import { CalcForm } from './CalcForm';
import { ResultView } from './ResultView';
import { copyText, metaRows } from '../core/report';
import { money } from '../core/format';
import type { CalcOption } from '../core/types';
import { compareOptions, mergeValues } from '../core/compare';
import { CompareView, makeOption } from './CompareView';
import type { ProjectMetaValue } from './ProjectMeta';
import { MetaFold } from './MetaFold';
import { AmountBar } from './AmountBar';
import { ShareBar } from './ShareBar';
import type { ShareView } from '../core/share';
import { isManualOnly, validOverride } from '../core/lineOverrides';

interface Props {
  calcId: string;
  onBack: () => void;
  onAddToReport: (calcId: string, values: CalcValues, meta: ProjectMetaValue) => void;
  reportCount: number;
  onOpenReport: () => void;
  /** 案件标的额（null 表示尚未设定） */
  sharedAmount: number | null;
  /** 标的额被改动时回写给上层 */
  onAmountChange: (amount: number | null) => void;
  /** 把多方案测算结果加入报告 */
  onAddCompareToReport: (calcId: string, options: CalcOption[], meta: ProjectMetaValue) => void;
  /** 分享链接还原：填好参数并直接出结果 */
  restoredValues?: CalcValues | null;
  /** 分享链接还原：多方案比对（kind='calc' 且带 compare 载荷） */
  restoredCompare?: { shared: CalcValues; options: CalcOption[] } | null;
  /** 问AI 计划卡片跳转：预填参数（已合并默认值）；run=必填齐全直接出结果；seq 变化即重新套用 */
  prefill?: { values: CalcValues; run: boolean; seq: number } | null;
  /** 一键测算面板手工填报的金额（覆盖自动测算值）；null = 未覆盖 */
  manualAmount?: number | null;
  /** 本页改了金额 → 回写覆盖表，面板同步 */
  onSetManualAmount?: (amount: number | null) => void;
}

/** 参与共用案件标的额的计算器数量（顶部工具条要说明「几处同步」） */
const SHARED_AMOUNT_CALC_COUNT = ALL_CALCULATORS.filter((d) =>
  d.fields.some((f) => f.isCaseAmount),
).length;

const SHOW_BASIS_STORE = 'legal-calculator.show-basis';

/**
 * 结果页是否显示法律依据。默认折叠（2026-12-11 按用户要求改）。
 * 这是**显示偏好**，与报告里的「法律依据」开关是两件事：
 * 收起只是为了看清结果，报告该有依据还得有——所以各自记忆、互不牵连。
 * 已存偏好照旧生效：老用户手动展开过的仍展开；只有首次访问/无记录时才默认折叠。
 */
function loadShowBasis(): boolean {
  try {
    const raw = localStorage.getItem(SHOW_BASIS_STORE);
    return raw === null ? false : raw === '1';
  } catch {
    return false;
  }
}

/**
 * 把顶部工具条的标的额铺到本页。
 * 仅当本页确有声明了 isCaseAmount 的字段时才覆盖——
 * 否则那些与标的额无关的页面（法定期间推算、差旅费…）不受影响。
 */
function withSharedAmount(base: CalcValues, amount: number | null, key: string | null): CalcValues {
  if (amount === null || key === null) return base;
  return { ...base, [key]: amount };
}

export function CalcPage({
  calcId,
  onBack,
  onAddToReport,
  reportCount,
  onOpenReport,
  sharedAmount,
  onAmountChange,
  onAddCompareToReport,
  restoredValues,
  restoredCompare = null,
  prefill = null,
  manualAmount = null,
  onSetManualAmount,
}: Props) {
  const def = getCalculator(calcId);
  const [base, setBase] = useState<CalcValues>(() => prefill?.values ?? restoredValues ?? defaultValues(def!));
  const [meta, setMeta] = useState<ProjectMetaValue>(() => ({ title: def!.name, parties: [] }));
  const [toast, setToast] = useState<string | null>(null);
  /**
   * 点「开始测算」才定格一组参数出结果。
   * 改参数后立刻清掉快照：结果区不再偷偷跟着变，避免用户以为已经算过。
   */
  const [runValues, setRunValues] = useState<CalcValues | null>(() =>
    prefill?.run ? prefill.values : restoredValues ?? null,
  );
  const [attempted, setAttempted] = useState(false);
  /* 问AI 卡片跳转：已预填（初始 state 套过一次），seq 再变说明同页又跳了一次，重新套用 */
  useEffect(() => {
    if (!prefill) return;
    setBase(prefill.values);
    setRunValues(prefill.run ? prefill.values : null);
    setAttempted(false);
    // 从对话页/抽屉过来时主滚动区可能不在顶部：回到结果最上面
    const scroller = document.querySelector<HTMLElement>('.main');
    if (scroller) scroller.scrollTop = 0;
  }, [prefill?.seq]);
  useEffect(() => {
    // 切换计算器才清空；带分享还原值 / 问AI 预填进来时保留，打开即出结果（或等用户补填）
    if (!restoredValues && !prefill) {
      setRunValues(null);
      setAttempted(false);
    }
  }, [calcId]);
  /** 结果页「显示 / 收起法律依据」——只影响本页显示，不决定是否写进报告 */
  const [showBasis, setShowBasis] = useState<boolean>(loadShowBasis);
  const toggleBasis = (next: boolean) => {
    setShowBasis(next);
    try {
      localStorage.setItem(SHOW_BASIS_STORE, next ? '1' : '0');
    } catch {
      /* 隐私模式禁用 localStorage 时静默降级：仅本次生效 */
    }
  };
  /** 多方案比对模式（分享链接带 compare 载荷时直接进比对） */
  const [compare, setCompare] = useState(!!restoredCompare);
  /* 3.11.0：详情页「案件标的额」卡贴在视图最顶后，单列结果条（.inline-result）会钻到卡下面。
     这里量卡的实际高度（展开/收起按钮能改它，窗口变窄也会改），把结果条往下推到卡底沿。 */
  const [amountBarH, setAmountBarH] = useState(0);
  const amountBarRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = amountBarRef.current;
    if (!el) return;
    const measure = () => setAmountBarH(Math.ceil(el.getBoundingClientRect().height));
    measure();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [compare]); // compare 决定这条卡是否挂载；挂载后交给 ResizeObserver
  const [sharedParams, setSharedParams] = useState<CalcValues>(restoredCompare?.shared ?? {});
  const [options, setOptions] = useState<CalcOption[]>(() =>
    restoredCompare?.options ?? (def ? [makeOption(def, 0), makeOption(def, 1)] : []),
  );
  const compareResult = useMemo(
    () => (def ? compareOptions(def, options.map((o) => ({ ...o, values: mergeValues(def, sharedParams, o.values) }))) : null),
    [def, options, sharedParams],
  );

  /** 本页声明的案件标的额字段（没有则 null） */
  const amountField = def ? caseAmountField(def) : null;
  const amountKey = amountField?.key ?? null;

  /**
   * 顶部工具条显示的标的额。
   *
   * 全局值优先；全局还没设定时，用本页该字段的默认值顶上——
   * 否则会出现「顶部空着、表单里写着 100 万」的自相矛盾：
   * 用户看到顶部空框会以为这页没有标的额，而页脚却按 100 万在算。
   * 显示默认值不改变任何计算结果（values 本来就用这个默认值），
   * 只是让两处说同一个数。
   */
  const effectiveAmount = useMemo(() => {
    if (sharedAmount !== null) return sharedAmount;
    if (amountKey === null) return null;
    const n = Number(base[amountKey]);
    return Number.isFinite(n) && n > 0 ? n : null;
  }, [sharedAmount, amountKey, base]);

  /** 全局值与本页填的值不一致时，说明当前显示的是顶部的数 */
  const carried =
    sharedAmount !== null && amountKey !== null && Number(base[amountKey]) !== sharedAmount;
  const values = useMemo(
    () => withSharedAmount(base, sharedAmount, amountKey),
    [base, sharedAmount, amountKey],
  );

  const missingFields = useMemo(
    () => (def && attempted ? missingRequiredFields(def, values) : []),
    [def, attempted, values],
  );
  const reportValues = runValues ?? values;

  const output = useMemo(() => {
    if (!def || !runValues) return null;
    let result: ReturnType<typeof def.calc>;
    try {
      result = def.calc(runValues);
    } catch (e) {
      return {
        main: { label: '计算出错', value: '—' },
        steps: [{ label: '错误信息', value: String(e) }],
        basis: [],
      };
    }
    // 手工金额优先：面板填报的值覆盖本计算器算出的主结果，两处说同一个数。
    if (manualAmount !== null) {
      const auto = result.main.value;
      result = {
        ...result,
        main: {
          ...result.main,
          value: money(manualAmount),
          sub: `手工填报（自动测算 ${auto}${result.main.unit ?? ''}）`,
        },
      };
    }
    return result;
  }, [def, runValues, manualAmount]);

  /** 多方案比对分享视图：各方案结果一行一项，最低项高亮，差额单列合计行 */
  const compareView: ShareView | null = useMemo(() => {
    if (!def || !compareResult || options.length < 2) return null;
    const r = compareResult;
    const lines = r.options.map((o) => {
      const best = r.comparable && !r.uniform && o.amount !== null && o.amount === r.min;
      return {
        label: `${o.name}${o.note ? `（${o.note}）` : ''}${best ? ' · 最低' : ''}`,
        value: `${o.mainValue}${o.mainUnit ? ` ${o.mainUnit}` : ''}`,
        emphasis: best,
      };
    });
    const gap = r.comparable && !r.uniform ? money((r.max ?? 0) - (r.min ?? 0)) : null;
    return {
      title: `${meta.title?.trim() || def.name} · 多方案比对`,
      subtitle: `${def.name} · ${options.length} 个方案并列对比`,
      meta: [
        ...(meta.date ? [{ label: '项目时间', value: meta.date }] : []),
        { label: '测算日期', value: new Date().toLocaleDateString('zh-CN') },
      ],
      lines,
      ...(gap ? { totalLabel: '最大差额', total: `${gap} 元` } : {}),
      note: gap ? '差额 = 最高方案 − 最低方案；逐项参数见方案比对表。' : '各方案结果一致或不可比，仅并列展示。',
    };
  }, [def, compareResult, options, meta]);

  if (!def) {
    return (
      <div className="empty-state">
        <b>未找到该计算器</b>
        <button className="btn" onClick={onBack} style={{ marginTop: 12 }}>
          返回算页
        </button>
      </div>
    );
  }

  const cat = CATEGORIES.find((c) => c.id === def.category);

  const projectName = meta.title?.trim() || def.name;

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2000);
  };

  /** 点击后才定格参数出结果；必填缺失时拦住并定位到第一个字段 */
  const runCalc = () => {
    const missing = missingRequiredFields(def, values);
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

  /** 任何参数改动都让旧结果失效，必须重新点「开始测算」 */
  const markDirty = () => {
    setRunValues(null);
    setAttempted(false);
  };

  /** 本页是否「以手工填报为准、不回写标的额」的保全类计算器 */
  const manualOnly = isManualOnly(calcId);

  /**
   * 手工填报本项金额 → 回写覆盖表，一键测算面板随即同步。
   * 留空 / 非正数 = 清除覆盖，回到自动测算值。
   */
  const setManual = (raw: string) => {
    onSetManualAmount?.(validOverride(raw));
  };

  const handleCopy = async () => {
    if (!output) return;
    const lines = [
      `【${projectName}】`,
      ...metaRows({
        def,
        title: projectName,
        date: meta.date,
        owner: meta.owner,
        agent: meta.agent,
        parties: meta.parties,
        values: reportValues,
        output,
      }).map((m) => `${m[0]}：${m[1]}`),
      `${output.main.label}：${output.main.value}${output.main.unit ? ' ' + output.main.unit : ''}`,
      ...(output.main.sub ? [output.main.sub] : []),
      '',
      ...output.steps.map((s) => `${s.label}：${s.value}`),
    ];
    const ok = await copyText(lines.join('\n'));
    flash(ok ? '已复制到剪贴板' : '复制失败，请手动选择');
  };

  return (
    <div>
      <div className="page-head">
        <div className="crumb">
          <button onClick={onBack}>全部计算器</button>
          <span> / {cat?.name ?? ''}</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 240 }}>
            <h2>{def.name}</h2>
            <p>{def.summary}</p>
          </div>
          <div className="mode-switch">
            <button className={!compare ? 'on' : ''} onClick={() => setCompare(false)}>
              单一测算
            </button>
            <button className={compare ? 'on' : ''} onClick={() => setCompare(true)}>
              多方案比对
            </button>
          </div>
        </div>
      </div>

      {/* 案件标的额：常驻顶部，全站共用一个数。
          放在这里而不是表单里，是因为同一案件的受理费、律师费、诉讼成本总览
          都要用这个数——填一次就够，不必每页再填一遍。

          比对模式下不显示：那里每个方案可以有各自的标的额（比的就是差异），
          顶上摆一个「全站共用」的数会让人以为它能管住各方案，实际管不住——
          不如不出现。 */}
      {!compare && (
        <AmountBar
          amount={effectiveAmount}
          onChange={(next) => {
            // 保全两项以手工填报为准，顶部标的额工具条的改动也不反写全局值
            if (!manualOnly) onAmountChange(next);
            markDirty();
            // 顶部改动也要落到本页字段上：本页 base 与顶部是两份状态，
            // 不同步的话，用户在顶部改了数，表单里还是旧值，看不出生效。
            if (next !== null && amountKey !== null) {
              setBase((prev) => ({ ...prev, [amountKey]: next }));
            }
          }}
          appliesHere={amountKey !== null}
          fieldLabel={amountField?.label ?? null}
          sharedCount={SHARED_AMOUNT_CALC_COUNT}
          barRef={amountBarRef}
        />
      )}

      <div className={`calc-layout${compare ? '' : ' calc-layout-single'}`}>
        <div>
          {compare ? (
          <CompareView
            def={def}
            options={options}
            onChange={setOptions}
            shared={sharedParams}
            onSharedChange={setSharedParams}
            meta={meta}
            onMetaChange={(patch) => setMeta((prev) => ({ ...prev, ...patch }))}
          />
          ) : (
          <>
          {/* 窄屏（≤1000px）为单列布局，结果面板被挤到整段表单之后。
              这里在页面最上方给一条跟随滚动吸顶的结果条，点「开始测算」后显示结果；
              宽屏两栏并排时隐藏，避免与右侧结果卡重复。 */}
          <div
            className="inline-result"
            aria-live="polite"
            style={amountBarH > 0 ? ({ '--ir-top': `${amountBarH}px` } as CSSProperties) : undefined}
          >
            <span className="inline-result-label">{output?.main.label ?? '待测算'}</span>
            <b key={output?.main.value ?? 'pending'} className="inline-result-value">
              {output?.main.value ?? '—'}
              {output?.main.unit ? <i>{output.main.unit}</i> : null}
            </b>
          </div>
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
            def={def}
            values={values}
            onChange={(k, v) => {
              markDirty();
              setBase((prev) => ({ ...prev, [k]: v }));
              if (k === amountKey) {
                const n = Number(v);
                const ok = Number.isFinite(n) && n > 0 ? n : null;
                // 保全两项以手工填报为准：改它的金额不反写全局标的额，
                // 避免污染其他十几项共用同一个标的额的计算器。
                if (!manualOnly) onAmountChange(ok);
              }
            }}
            onReset={() => {
              markDirty();
              setBase(defaultValues(def));
              if (amountKey !== null) onAmountChange(null);
            }}
            amountCarried={carried}
            onResetSharedAmount={() => {
              markDirty();
              onAmountChange(null);
              setBase(defaultValues(def));
            }}
            missingKeys={missingFields.map((f) => f.key)}
          />
          <div className="form-actions">
            <button className="btn btn-primary" disabled={!output} onClick={() => {
                onAddToReport(calcId, reportValues, meta);
                flash(`已加入报告：${projectName}`);
              }}>
              加入报告
            </button>
            <button className="btn" disabled={!output} onClick={handleCopy}>
              复制结果
            </button>
            <button className="btn" onClick={onOpenReport}>
              报告中心{reportCount > 0 ? `（${reportCount}）` : ''}
            </button>
          </div>

          {output && (
            <ShareBar
              payload={{ v: 1, kind: 'calc', calcId, values: reportValues }}
              view={{
                title: `${projectName} · 测算结果`,
                subtitle: def.summary,
                meta: metaRows({ def, title: projectName, date: meta.date, owner: meta.owner, agent: meta.agent, parties: meta.parties, values: reportValues, output })
                  .map(([label, value]) => ({ label, value: String(value ?? '') })),
                lines: output.steps.map((s) => ({ label: s.label, value: String(s.value), emphasis: !!s.emphasis })),
                totalLabel: output.main.label,
                total: `${output.main.value}${output.main.unit ? ' ' + output.main.unit : ''}`,
                note: output.main.sub || undefined,
              } satisfies ShareView}
              imageName={`${projectName}_测算结果`}
            />
          )}

          {/* 项目档案放到最后：它是写报告用的元信息，不是算这笔账的输入。
              放在最前面会把「计算参数」整个挤到屏幕以下，首屏看不到任何
              计算结果，看着就不像个计算器。默认折叠，需要写报告时再展开。 */}
          <MetaFold
            value={meta}
            onChange={(patch) => setMeta((prev) => ({ ...prev, ...patch }))}
            fallbackTitle={def.name}
          />
          </>
          )}

          {compare && (
            <div className="form-actions">
              <button
                className="btn btn-primary"
                onClick={() => {
                  onAddCompareToReport(calcId, options.map((o) => ({ ...o, values: mergeValues(def, sharedParams, o.values) })), meta);
                  flash(`已把 ${options.length} 个方案加入报告`);
                }}
              >
                全部方案加入报告
              </button>
              <button
                className="btn"
                onClick={async () => {
                  const r = compareResult;
                  if (!r) return;
                  const lines = [
                    `【${projectName} · ${def.name} 多方案比对】`,
                    ...r.options.map(
                      (o) => `${o.name}：${o.mainValue}${o.mainUnit ? ' ' + o.mainUnit : ''}${o.note ? `（${o.note}）` : ''}`,
                    ),
                  ];
                  if (r.comparable && !r.uniform) {
                    lines.push(`差额：${money(Math.max(0, (r.max ?? 0) - (r.min ?? 0)))} 元`);
                  }
                  const ok = await copyText(lines.join('\n'));
                  flash(ok ? '已复制比对结果' : '复制失败，请手动选择');
                }}
              >
                复制比对结果
              </button>
              <button className="btn" onClick={onOpenReport}>
                报告中心{reportCount > 0 ? `（${reportCount}）` : ''}
              </button>
            </div>
          )}
        </div>

        <div className="result-panel">
          {compare ? (
            <>
            <div className="panel">
              <div className="panel-head">
                <span>方案速览</span>
                <span style={{ marginLeft: 'auto', fontSize: 12, fontWeight: 400, color: 'var(--text-3)' }}>
                  {options.length} 个方案
                </span>
              </div>
              <div className="panel-body">
                {compareResult?.comparable && !compareResult.uniform && (
                  <div className="cmp-hero">
                    <div className="cmp-hero-label">最大差额</div>
                    <div className="cmp-hero-value">
                      {money((compareResult.max ?? 0) - (compareResult.min ?? 0))}
                      <span className="unit">元</span>
                    </div>
                    <div className="cmp-hero-sub">最低与最高方案之间</div>
                  </div>
                )}
                {compareResult?.options.map((o) => {
                  const best =
                    compareResult.comparable && !compareResult.uniform && o.amount !== null && o.amount === compareResult.min;
                  return (
                    <div key={o.index} className="cmp-quick" style={best ? { borderColor: 'var(--success)' } : undefined}>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div className="cmp-quick-name">
                          {o.name}
                          {best && <span className="opt-tag opt-tag-best" style={{ marginLeft: 6 }}>最低</span>}
                        </div>
                        {o.note && <div className="cmp-quick-note">{o.note}</div>}
                      </div>
                      <div className="cmp-quick-value">
                        {o.mainValue}
                        {o.mainUnit && <span className="unit">{o.mainUnit}</span>}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
            {compareView && (
              <ShareBar
                payload={{
                  v: 1,
                  kind: 'calc',
                  calcId,
                  values: mergeValues(def, sharedParams, options[0].values),
                  compare: { shared: sharedParams, options },
                }}
                view={compareView}
                imageName={`${projectName}_多方案比对`}
              />
            )}
            </>
          ) : (
          <div className="panel">
            <div className="panel-head">
              <span>计算结果</span>
            </div>
            <div className="panel-body">
              {onSetManualAmount && (
                <div className="manual-amount-box">
                  <div className="manual-amount-head">
                    <b>手工填报金额</b>
                    <span>填了就以它为准，一键测算面板同步显示同一数</span>
                  </div>
                  <div className="manual-amount-row">
                    <input
                      type="number"
                      min="0"
                      step="1"
                      aria-label="手工填报金额，留空恢复自动测算"
                      value={manualAmount !== null ? String(manualAmount) : ''}
                      placeholder={output ? String(Number(String(output.main.value).replace(/,/g, ''))) : '留空按自动测算'}
                      onFocus={(e) => e.currentTarget.select()}
                      onChange={(e) => setManual(e.target.value)}
                    />
                    <span className="manual-amount-unit">元</span>
                    {manualAmount !== null && (
                      <button type="button" className="quick-amount-reset" onClick={() => setManual('')}>
                        恢复自动
                      </button>
                    )}
                  </div>
                  {manualOnly && <div className="manual-amount-note">本项以手工填报为准，改动不改写案件标的额。</div>}
                </div>
              )}
              {output ? (
                <ResultView output={output} showBasis={showBasis} onToggleBasis={toggleBasis} />
              ) : (
                <div className="result-pending">
                  {attempted && missingFields.length > 0
                    ? `请先填写：${missingFields.map((f) => f.label).join('、')}`
                    : '参数填好后，点「开始测算」查看结果'}
                </div>
              )}
            </div>
          </div>
          )}
        </div>
      </div>

      {toast && <div className="copy-toast">{toast}</div>}
    </div>
  );
}
