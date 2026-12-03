import { useMemo, useState } from 'react';
import { caseAmountField } from '../core/types';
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
}

/** 参与共用案件标的额的计算器数量（顶部工具条要说明「几处同步」） */
const SHARED_AMOUNT_CALC_COUNT = ALL_CALCULATORS.filter((d) =>
  d.fields.some((f) => f.isCaseAmount),
).length;

const SHOW_BASIS_STORE = 'legal-calculator.show-basis';

/**
 * 结果页是否显示法律依据。默认显示。
 * 这是**显示偏好**，与报告里的「法律依据」开关是两件事：
 * 收起只是为了看清结果，报告该有依据还得有——所以各自记忆、互不牵连。
 */
function loadShowBasis(): boolean {
  try {
    const raw = localStorage.getItem(SHOW_BASIS_STORE);
    return raw === null ? true : raw === '1';
  } catch {
    return true;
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
}: Props) {
  const def = getCalculator(calcId);
  const [base, setBase] = useState<CalcValues>(() => defaultValues(def!));
  const [meta, setMeta] = useState<ProjectMetaValue>(() => ({ title: def!.name, parties: [] }));
  const [toast, setToast] = useState<string | null>(null);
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
  /** 多方案比对模式 */
  const [compare, setCompare] = useState(false);
  const [sharedParams, setSharedParams] = useState<CalcValues>({});
  const [options, setOptions] = useState<CalcOption[]>(() =>
    def ? [makeOption(def, 0), makeOption(def, 1)] : [],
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

  const output = useMemo(() => {
    if (!def) return null;
    try {
      return def.calc(values);
    } catch (e) {
      return {
        main: { label: '计算出错', value: '—' },
        steps: [{ label: '错误信息', value: String(e) }],
        basis: [],
      };
    }
  }, [def, values]);

  if (!def) {
    return (
      <div className="empty-state">
        <b>未找到该计算器</b>
        <button className="btn" onClick={onBack} style={{ marginTop: 12 }}>
          返回首页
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
        values,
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
            onAmountChange(next);
            // 顶部改动也要落到本页字段上：本页 base 与顶部是两份状态，
            // 不同步的话，用户在顶部改了数，表单里还是旧值，看不出生效。
            if (next !== null && amountKey !== null) {
              setBase((prev) => ({ ...prev, [amountKey]: next }));
            }
          }}
          appliesHere={amountKey !== null}
          fieldLabel={amountField?.label ?? null}
          sharedCount={SHARED_AMOUNT_CALC_COUNT}
        />
      )}

      <div className="calc-layout">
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
          {/* 窄屏（≤1000px）为单列布局，结果面板被挤到整段表单之后，
              改参数时屏幕上看不到任何数字变化，容易误判「没反应」。
              这里在页面最上方给一条跟随滚动吸顶的结果条，值随输入实时更新；
              宽屏两栏并排时隐藏，避免与右侧结果卡重复。 */}
          <div className="inline-result" aria-live="polite">
            <span className="inline-result-label">{output?.main.label ?? '测算结果'}</span>
            <b key={output?.main.value} className="inline-result-value">
              {output?.main.value ?? '—'}
              {output?.main.unit ? <i>{output.main.unit}</i> : null}
            </b>
          </div>
          <CalcForm
            def={def}
            values={values}
            onChange={(k, v) => {
              setBase((prev) => ({ ...prev, [k]: v }));
              if (k === amountKey) {
                const n = Number(v);
                onAmountChange(Number.isFinite(n) && n > 0 ? n : null);
              }
            }}
            onReset={() => {
              setBase(defaultValues(def));
              if (amountKey !== null) onAmountChange(null);
            }}
            amountCarried={carried}
            onResetSharedAmount={() => {
              onAmountChange(null);
              setBase(defaultValues(def));
            }}
          />
          <div className="form-actions">
            <button className="btn btn-primary" onClick={() => {
                onAddToReport(calcId, values, meta);
                flash(`已加入报告：${projectName}`);
              }}>
              加入报告
            </button>
            <button className="btn" onClick={handleCopy}>
              复制结果
            </button>
            <button className="btn" onClick={onOpenReport}>
              报告中心{reportCount > 0 ? `（${reportCount}）` : ''}
            </button>
          </div>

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
          ) : (
          <div className="panel">
            <div className="panel-head">
              <span>计算结果</span>
            </div>
            <div className="panel-body">
              {output && <ResultView output={output} showBasis={showBasis} onToggleBasis={toggleBasis} />}
            </div>
          </div>
          )}
        </div>
      </div>

      {toast && <div className="copy-toast">{toast}</div>}
    </div>
  );
}
