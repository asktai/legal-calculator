import type { CalculatorDef, CalcOutput, StepRow, ResultBlock } from '../../types';
import { moneyToChinese, money, round, toNum, toStr } from '../../format';
import { lawyerFee, provinceLabel, briefBasis } from '../../lawyerFee';

/* ── 律师费 ── */
export const lawyerFeeCalculator: CalculatorDef = {
  id: 'lawyer-fee',
    inQuickCalc: true,
  name: '律师服务费',
  category: 'litigation',
  glyph: '律',
  summary: '按管辖地省级规则测算标的额比例收费，兼支持计件、计时与风险代理',
  keywords: ['律师费', '风险代理', '计时收费', '代理费'],
  fields: [
    {
      key: 'mode',
      label: '计费方式',
      type: 'select',
      defaultValue: 'proportion',
      options: [
        { label: '按标的额比例', value: 'proportion' },
        { label: '计件收费', value: 'fixed' },
        { label: '计时收费', value: 'hourly' },
        { label: '风险代理', value: 'contingency' },
      ],
    },
    {
      key: 'amount',
      label: '争议标的额',
      emphasis: true,
      type: 'money',
      unit: '元',
      defaultValue: 1000000,
      visibleWhen: (v) => ['proportion', 'contingency'].includes(toStr(v.mode)),
      isCaseAmount: true,
    },
    {
      key: 'jurisdiction',
      label: '管辖地',
      type: 'text',
      required: true,
      visibleWhen: (v) => toStr(v.mode, 'proportion') === 'proportion',
      placeholder: '如 广东省 / 浙江省杭州市',
      requiredHint: '管辖地决定律师费按省规则，未填将拦截测算',
      requiredMessage: '请填写管辖地后再测算，已为你定位到该字段',
      hint: '填省级名称或省内主要城市均可识别，取对应档位作量级参照',
    },
    {
      key: 'rate',
      label: '约定费率',
      type: 'percent',
      unit: '%',
      defaultValue: 5,
      hint: '比例模式已改按管辖地省级规则测算，此字段不再参与计算',
      visibleWhen: () => false,
    },
    {
      key: 'minFee',
      label: '最低收费',
      type: 'money',
      unit: '元',
      defaultValue: 5000,
      hint: '比例模式已改按管辖地规则中的最低收费，此字段不再参与计算',
      visibleWhen: () => false,
    },
    {
      key: 'fixedFee',
      label: '每件收费',
      type: 'money',
      unit: '元',
      defaultValue: 30000,
      visibleWhen: (v) => toStr(v.mode) === 'fixed',
    },
    {
      key: 'hours',
      label: '预计工作小时',
      type: 'number',
      unit: '小时',
      defaultValue: 60,
      visibleWhen: (v) => toStr(v.mode) === 'hourly',
    },
    {
      key: 'hourlyRate',
      label: '小时费率',
      type: 'money',
      unit: '元/小时',
      defaultValue: 2000,
      visibleWhen: (v) => toStr(v.mode) === 'hourly',
    },
    {
      key: 'baseFee',
      label: '基础代理费（预付）',
      type: 'money',
      unit: '元',
      defaultValue: 20000,
      visibleWhen: (v) => toStr(v.mode) === 'contingency',
    },
    {
      key: 'contingencyRate',
      label: '风险代理提成比例',
      type: 'percent',
      unit: '%',
      defaultValue: 15,
      hint: '法定上限为标的额的 30%',
      visibleWhen: (v) => toStr(v.mode) === 'contingency',
    },
    {
      key: 'recoveryRate',
      label: '预计回款率',
      type: 'percent',
      unit: '%',
      defaultValue: 80,
      visibleWhen: (v) => toStr(v.mode) === 'contingency',
    },
  ],
  calc(values): CalcOutput {
    const mode = toStr(values.mode, 'proportion');
    const amount = toNum(values.amount);
    const steps: StepRow[] = [];
    let total = 0;
    let mainLabel = '律师服务费';
    let blocks: ResultBlock[] = [];
    let basis = [
      {
        law: '《律师服务收费管理办法》',
        article: '第十三条',
        text: '实行风险代理收费，律师事务所应当与委托人签订风险代理收费合同，约定双方应承担的风险责任、收费方式、收费数额或比例。实行风险代理收费，最高收费金额不得高于收费合同约定标的额的30%。',
      },
      {
        law: '《律师服务收费管理办法》',
        article: '第四条',
        text: '律师服务收费实行政府指导价和市场调节价。',
      },
    ];

    if (mode === 'proportion') {
      const lr = lawyerFee(amount, toStr(values.jurisdiction));
      const ruleName = lr.province ? provinceLabel(lr.province) : '全国通行参考档';
      total = lr.fee;
      mainLabel = `律师费（按${ruleName}规则）`;
      steps.push({ label: '标的额', value: `${money(amount)} 元` });
      steps.push({ label: '适用规则', value: briefBasis(lr), note: lr.rule.caveat });
      if (lr.rule.base) {
        steps.push({ label: '基础服务费', value: `${money(lr.rule.base)} 元` });
      }
      steps.push({
        label: `分段累进（${lr.rule.tiers.length} 档）`,
        value: `${money(total)} 元`,
        emphasis: true,
      });
      if (total === lr.rule.min) {
        steps.push({ label: '低于规则最低收费，按最低收费', value: `${money(lr.rule.min)} 元` });
      }
      blocks = [
        {
          label: '规则档位',
          value: lr.level === 'province' ? `${ruleName}参考档` : '全国参考档',
          sub: lr.rule.status === 'released' ? '已放开为市场调节价，档位仅作参照' : undefined,
        },
        { label: '折合比例', value: `${((total / Math.max(amount, 1)) * 100).toFixed(2)}%` },
      ];
      basis = [
        {
          law: lr.rule.doc.split('；')[0] || '律师服务收费参考规则',
          article: lr.province ? `${ruleName}档位` : '全国参考档',
          text: lr.basis,
        },
        {
          law: '《律师服务收费管理办法》',
          article: '第四条',
          text: '律师服务收费实行政府指导价和市场调节价。',
        },
      ];
    } else if (mode === 'fixed') {
      total = toNum(values.fixedFee);
      mainLabel = '律师费（计件）';
      steps.push({ label: '每件固定收费', value: `${money(total)} 元` });
    } else if (mode === 'hourly') {
      const h = toNum(values.hours);
      const r = toNum(values.hourlyRate);
      total = round(h * r, 2);
      mainLabel = '律师费（计时）';
      steps.push({ label: '工作小时 × 小时费率', value: `${h} 小时 × ${money(r)} 元 = ${money(total)} 元` });
      blocks = [{ label: '折合工作日', value: `${(h / 8).toFixed(1)} 天`, sub: '按 8 小时/工作日' }];
    } else {
      const base = toNum(values.baseFee);
      const cr = toNum(values.contingencyRate) / 100;
      const recovery = amount * (toNum(values.recoveryRate) / 100);
      const contingent = round(recovery * cr, 2);
      total = round(base + contingent, 2);
      mainLabel = '律师费（风险代理）';
      steps.push({ label: '预计回款', value: `${money(amount)} × ${toNum(values.recoveryRate)}% = ${money(recovery)} 元` });
      steps.push({ label: '风险提成', value: `${money(recovery)} × ${toNum(values.contingencyRate)}% = ${money(contingent)} 元` });
      steps.push({ label: '合计（基础费 + 提成）', value: `${money(base)} + ${money(contingent)} = ${money(total)} 元`, emphasis: true });

      const cap = round(amount * 0.3, 2);
      const share = round((total / Math.max(recovery, 1)) * 100, 2);
      blocks = [
        { label: '法定上限（标的额 30%）', value: money(cap), unit: '元', sub: total > cap ? '⚠ 已超出上限' : '未超上限' },
        { label: '占实际回款比例', value: `${share}%` },
      ];
    }

    return {
      main: { label: mainLabel, value: money(total), unit: '元', sub: moneyToChinese(total) },
      blocks,
      steps,
      basis,
      tips: [
        '下列案件不得实行风险代理：婚姻继承、请求社保待遇、赡养抚养抚养、请求支付劳动报酬、刑事诉讼、行政诉讼、国家赔偿、群体性诉讼等。',
        '风险代理 30% 的上限以"合同约定标的额"为基数，不是以实际回款为基数，签约时应明确表述。',
        '律师费由败诉方承担需以合同约定或法律特别规定为前提（如知识产权、不正当竞争案件）。',
      ],
    };
  },
};
