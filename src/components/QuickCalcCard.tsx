/**
 * 一键测算卡片：选场景模板 + 填几个关键字段 → 一键算整套诉讼费用。
 *
 * 两个出口：
 * 1. 加入报告 —— 把 plan.items 交给上层追加进报告中心，可核对/改参数/导出多格式；
 * 2. 分享 / 导出 —— 分享条：四规格分享图（随主题配色）、二维码卡、A4 单页 PDF（呈批/报价用）。
 *
 * 数据全部来自 core/quickCalc，本组件只管交互与展示，不碰任何费率规则。
 */
import { useEffect, useRef, useState } from 'react';
import { QUICK_TEMPLATES, buildQuickPlan, type QuickPlan } from '../core/quickCalc';
import type { ReportItem } from '../core/report';
import { money, percent } from '../core/format';
import { ShareBar } from './ShareBar';
import type { ShareView, SharePayload } from '../core/share';
import { validOverride, type LineOverrides } from '../core/lineOverrides';

interface Props {
  /** 页头标的额（与工具条共用），有值时作为一键测算的起始值 */
  caseAmount: number | null;
  /** 一键测算里改标的额时回写页头，保持两处同一个数 */
  onAmountChange: (amount: number | null) => void;
  /** 把算好的细项加入报告中心 */
  onAddToReport: (items: ReportItem[]) => void;
  /** 跳报告中心 */
  onOpenReport: () => void;
  /** 分享链接还原：填好参数并直接出结果 */
  restored?: Extract<SharePayload, { kind: 'quick' }> | null;
  /** 细项手工金额（与独立计算器双向同步） */
  lineOverrides: LineOverrides;
  onSetLineOverride: (calcId: string, amount: number | null) => void;
}

/** 两种占比的统一文案：占总费用 / 占标的额；null 显示「—」 */
function pctText(pOfTotal: number | null, pOfAmount: number | null): string {
  const t = pOfTotal === null ? '—' : `${percent(pOfTotal)}%`;
  const a = pOfAmount === null ? '—' : `${percent(pOfAmount)}%`;
  return `占总 ${t} · 占标的 ${a}`;
}

export function QuickCalcCard({ caseAmount, onAmountChange, onAddToReport, onOpenReport, restored, lineOverrides, onSetLineOverride }: Props) {
  const [templateId, setTemplateId] = useState(() => restored?.templateId ?? QUICK_TEMPLATES[0].id);
  /** v3.14.0：可收起（默认展开，不记忆） */
  const [collapsed, setCollapsed] = useState(false);
  const [amount, setAmount] = useState(() =>
    restored ? String(restored.fields.amount)
      : (caseAmount && caseAmount > 0 ? String(caseAmount) : String(QUICK_TEMPLATES[0].defaultAmount)),
  );
  const [subject, setSubject] = useState(() => restored?.fields.subject ?? '');
  const [plaintiff, setPlaintiff] = useState(() => restored?.fields.plaintiff ?? '');
  const [defendant, setDefendant] = useState(() => restored?.fields.defendant ?? '');
  const [jurisdiction, setJurisdiction] = useState(() => restored?.fields.jurisdiction ?? '');
  const jurisdictionRef = useRef<HTMLInputElement>(null);
  const [jurisdictionMissing, setJurisdictionMissing] = useState(false);
  const [plan, setPlan] = useState<QuickPlan | null>(() => {
    if (!restored) return null;
    try {
      return buildQuickPlan(restored.templateId, restored.fields, lineOverrides);
    } catch {
      return null;
    }
  });
  const [error, setError] = useState('');

  /* 双向同步：页头工具条改标的额 → 这里跟着变。
     本地输入框改动时 changeAmount 会回写页头，再把同一个值传回来，
     值相同就不触发，不会来回打架。结果清空避免显示旧标的额下的数。 */
  const seededRef = useRef(false);
  useEffect(() => {
    // 首次挂载：页头还没设金额时，用一键框的默认值把页头填上，两处一开始就是同一个数。
    // 只做一次，之后用户主动「清除」页头不会被重新填回。
    if (!seededRef.current) {
      seededRef.current = true;
      if (caseAmount === null && Number(amount) > 0) onAmountChange(Number(amount));
      return;
    }
    // 页头被清空：保留本框输入，不反向清空（清空是页头的独立操作）
    if (caseAmount === null) return;
    setAmount((prev) => (prev === String(caseAmount) ? prev : String(caseAmount)));
    setPlan(null);
    setError('');
  }, [caseAmount]);

  /** 本地标的额改动 → 回写页头，两处保持同一个数 */
  const changeAmount = (raw: string) => {
    setAmount(raw);
    setPlan(null);
    setError('');
    const n = Number(raw);
    onAmountChange(Number.isFinite(n) && n > 0 ? n : null);
  };

  // 切换模板：若用户还没改过标的额，换成该模板的建议值；改过则保留用户值
  const pickTemplate = (id: string) => {
    setTemplateId(id);
    const t = QUICK_TEMPLATES.find((x) => x.id === id);
    if (t && (!amount || amount === String(QUICK_TEMPLATES.find((x) => x.id === templateId)?.defaultAmount))) {
      changeAmount(String(t.defaultAmount));
    }
    setPlan(null);
    setError('');
    setJurisdictionMissing(false);
  };

  const calc = () => {
    setError('');
    const n = Number(String(amount).replace(/,/g, ''));
    if (!Number.isFinite(n) || n <= 0) {
      setError('请填写大于 0 的标的额');
      return;
    }
    if (!jurisdiction.trim()) {
      setJurisdictionMissing(true);
      setPlan(null);
      setError('请填写管辖地后再测算，已为你定位到该字段');
      jurisdictionRef.current?.focus();
      jurisdictionRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return;
    }
    setJurisdictionMissing(false);
    try {
      setPlan(buildQuickPlan(templateId, { amount: n, subject, plaintiff, defendant, jurisdiction }, lineOverrides));
    } catch (e) {
      setError(e instanceof Error ? e.message : '测算失败，请检查填写内容');
    }
  };

  /** 手工填报某细项金额：立即用覆盖表重算整张测算单，占比/小计/合计/A4/分享同步更新 */
  const editLine = (calcId: string, raw: string, autoValue: number) => {
    const amount = validOverride(raw);
    // 填回自动值等同「恢复自动」，不留无意义的覆盖
    const effective = amount !== null && Math.abs(amount - autoValue) < 0.005 ? null : amount;
    onSetLineOverride(calcId, effective);
    if (!plan) return;
    try {
      const nextOverrides = { ...lineOverrides };
      if (effective === null) delete nextOverrides[calcId];
      else nextOverrides[calcId] = effective;
      setPlan(buildQuickPlan(plan.templateId, plan.fields, nextOverrides));
    } catch {
      /* 覆盖表改动不该让已算好的方案抛错；极端情况保留原 plan */
    }
  };

  const addToReport = () => {
    if (!plan) return;
    onAddToReport(plan.items);
    onOpenReport();
  };

  const tpl = QUICK_TEMPLATES.find((t) => t.id === templateId) ?? QUICK_TEMPLATES[0];

  return (
    <div className="quick-card">
      <div className="quick-head">
        <div>
          <b>⚡ 一键测算</b>
          <span>选案件类型，算整套诉讼费用</span>
        </div>
        <em>{QUICK_TEMPLATES.length} 套预设组合</em>
        <button
          type="button"
          className="quick-toggle"
          onClick={() => setCollapsed((v) => !v)}
          aria-expanded={!collapsed}
          title={collapsed ? '展开一键测算' : '收起一键测算'}
        >
          {collapsed ? '展开' : '收起'}
        </button>
      </div>

      {!collapsed && (
        <>
      <div className="quick-templates">
        {QUICK_TEMPLATES.map((t) => (
          <button
            type="button"
            key={t.id}
            className={`quick-tpl${t.id === templateId ? ' on' : ''}`}
            onClick={() => pickTemplate(t.id)}
            title={t.desc}
          >
            {t.name}
          </button>
        ))}
      </div>
      <p className="quick-desc">{tpl.desc}</p>

      <div className="quick-required-band">管辖地决定律师费按省规则，未填将拦截测算</div>

      <div className="quick-fields">
        <label className="quick-field-wide">
          <span>项目主题（测算单抬头，选填）</span>
          <input
            value={subject}
            onChange={(e) => { setSubject(e.target.value); setPlan(null); setError(''); }}
            placeholder="如：XX 与 XX 买卖合同纠纷；留空则用案件类型"
          />
        </label>
        <label>
          <span>标的额（元）<i>★</i></span>
          <input type="number" min="1" value={amount} onChange={(e) => changeAmount(e.target.value)} />
        </label>
        <label>
          <span>原告（我方）</span>
          <input value={plaintiff} onChange={(e) => setPlaintiff(e.target.value)} placeholder="选填，A4 用" />
        </label>
        <label>
          <span>被告（对方）</span>
          <input value={defendant} onChange={(e) => setDefendant(e.target.value)} placeholder="选填，A4 用" />
        </label>
        <label>
          <span>管辖地<i>★</i></span>
          <input
            ref={jurisdictionRef}
            className={jurisdictionMissing ? 'quick-input-invalid' : undefined}
            value={jurisdiction}
            aria-required="true"
            aria-invalid={jurisdictionMissing || undefined}
            onChange={(e) => {
              setJurisdiction(e.target.value);
              setPlan(null);
              setError('');
              setJurisdictionMissing(false);
            }}
            placeholder="如 广东省 / 浙江省杭州市"
          />
        </label>
      </div>

      <button type="button" className="quick-run" onClick={calc}>一键测算</button>
      {error && <p className="quick-error">{error}</p>}

      {plan && (
        <div className="quick-result">
          <div className="quick-result-head">
            <b>{plan.templateName} · 费用明细</b>
            <span>标的 {money(plan.fields.amount)} 元</span>
          </div>
          {plan.fields.subject?.trim() && <div className="quick-result-subject">项目主题：{plan.fields.subject.trim()}</div>}
          <div className="quick-edit-hint">金额可直接改：手工填报后，A4／报告／分享与对应计算器同步同一数；保全两项以手填为准、不改写标的额。</div>
          <table className="quick-lines">
            <thead>
              <tr>
                <th>费用项</th>
                <th>金额</th>
                <th>占总费用</th>
                <th>占标的额</th>
              </tr>
            </thead>
            {plan.stages.map((stage) => {
              const rows = plan.lines.filter((l) => l.stage === stage.key);
              if (!rows.length) return null;
              return (
                <tbody key={stage.key}>
                  <tr className="quick-stage-head">
                    <td colSpan={4}>{stage.name}</td>
                  </tr>
                  {rows.map((l, i) => (
                    <tr key={`${l.calcId}-${i}`}>
                      <td>
                        {l.label}
                        {l.manual !== null && <span className="quick-manual-tag">手工</span>}
                      </td>
                      <td>
                        {l.stage === 'first' ? (
                          <span className="quick-amount-edit">
                            <input
                              type="number"
                              min="0"
                              step="1"
                              aria-label={`${l.label}金额，手工填报后与计算器同步`}
                              value={String(l.value)}
                              onFocus={(e) => e.currentTarget.select()}
                              onChange={(e) => editLine(l.calcId, e.target.value, l.autoValue)}
                            />
                            {l.manual !== null && (
                              <button type="button" className="quick-amount-reset" onClick={() => editLine(l.calcId, '', l.autoValue)}>
                                恢复自动
                              </button>
                            )}
                          </span>
                        ) : (
                          <>{l.needsVerify ? <><span className="quick-verify">需核实</span> {money(l.value)} 元</> : `${money(l.value)} 元`}</>
                        )}
                      </td>
                      <td>{l.pctOfTotal === null ? '—' : `${percent(l.pctOfTotal)}%`}</td>
                      <td>{l.pctOfAmount === null ? '—' : `${percent(l.pctOfAmount)}%`}</td>
                    </tr>
                  ))}
                  <tr className="quick-stage-sub">
                    <td>{stage.name}小计</td>
                    <td><b>{money(stage.total)} 元</b></td>
                    <td>{stage.pctOfTotal === null ? '—' : `${percent(stage.pctOfTotal)}%`}</td>
                    <td>{stage.pctOfAmount === null ? '—' : `${percent(stage.pctOfAmount)}%`}</td>
                  </tr>
                </tbody>
              );
            })}
            <tfoot>
              <tr>
                <td>一审 + 二审合计（不含需核实项）</td>
                <td><b>{money(plan.total)} 元</b></td>
                <td>100%</td>
                <td>{percent((plan.total / plan.fields.amount) * 100)}%</td>
              </tr>
            </tfoot>
          </table>
          {plan.lawyerNote && <p className="quick-note">律师费口径：{plan.lawyerNote}</p>}
          <div className="quick-actions">
            <button type="button" onClick={addToReport}>加入报告中心</button>
          </div>
          <ShareBar
            payload={{ v: 1, kind: 'quick', templateId: plan.templateId, fields: plan.fields }}
            view={{
              title: `${plan.templateName} · 诉讼成本测算单`,
              subject: plan.fields.subject?.trim() || plan.templateName,
              subtitle: `标的 ${money(plan.fields.amount)} 元`,
              meta: [
                { label: '原告（我方）', value: plan.fields.plaintiff?.trim() || '—' },
                { label: '被告（对方）', value: plan.fields.defendant?.trim() || '—' },
                { label: '诉讼管辖地', value: plan.fields.jurisdiction?.trim() || '—' },
                { label: '测算日期', value: new Date().toLocaleDateString('zh-CN') },
              ],
              lines: plan.stages.flatMap((stage) => {
                const rows = plan.lines.filter((l) => l.stage === stage.key);
                if (!rows.length) return [];
                return [
                  ...rows.map((l) => ({
                    label: `　${l.needsVerify ? `${l.label}（需核实）` : l.label}`,
                    value: `${money(l.value)} 元`,
                    pct: pctText(l.pctOfTotal, l.pctOfAmount),
                  })),
                  {
                    label: `${stage.name}小计`,
                    value: `${money(stage.total)} 元`,
                    pct: pctText(stage.pctOfTotal, stage.pctOfAmount),
                  },
                ];
              }),
              totalLabel: '一审 + 二审合计（不含需核实项）',
              total: `${money(plan.total)} 元`,
              totalPct: `占总 100% · 占标的 ${percent((plan.total / plan.fields.amount) * 100)}%`,
              note: plan.lawyerNote,
            } satisfies ShareView}
            imageName={`诉讼成本测算单_${plan.templateName}_${plan.fields.amount}元`}
          />
        </div>
      )}
        </>
      )}
    </div>
  );
}
