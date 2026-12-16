import type { CalculatorDef, CalcOutput, StepRow } from '../../types';
import { moneyToChinese, money, round, toNum, toStr } from '../../format';

/* ── 财产保全担保费（保险公司 / 银行收） ── */
export const preservationGuaranteeFeeCalculator: CalculatorDef = {
  id: 'preservation-guarantee-fee',
    inQuickCalc: true,
  name: '财产保全担保费',
  category: 'litigation',
  glyph: '担',
  summary: '法院要求提供担保时，购买保全责任保险或银行保函所付的费用（非法院收取）',
  keywords: ['保全担保费', '保全保险费', '保函费', '保全责任保险', '担保'],
  fields: [
    {
      key: 'amount',
      label: '需担保的保全财产数额',
      type: 'money',
      unit: '元',
      defaultValue: 1000000,
      shared: true,
      isCaseAmount: true,
    },
    {
      key: 'guarantee',
      label: '担保方式',
      type: 'select',
      defaultValue: 'insurance',
      options: [
        { label: '保险公司保全责任保险（最常见）', value: 'insurance' },
        { label: '银行保函（需付手续费）', value: 'bank' },
        { label: '现金担保（全额冻结，无费用）', value: 'cash' },
        { label: '无需担保（如法院准许免担保）', value: 'none' },
      ],
    },
    {
      key: 'guaranteeRate',
      label: '保函费率',
      type: 'number',
      unit: '‰/年',
      defaultValue: 2.5,
      step: 0.1,
      hint: '市场常见 1‰—3‰/年（即 0.1%—0.3%），默认按 2.5‰ 计，按保险公司实际报价填写',
      visibleWhen: (v) => ['insurance', 'bank'].includes(toStr(v.guarantee)),
    },
    {
      key: 'years',
      label: '担保期限',
      type: 'number',
      unit: '年',
      defaultValue: 1,
      step: 0.5,
      hint: '诉前保全 30 日内须起诉；诉中保全一般至判决生效，按实际需要出具保函的年限填写',
      visibleWhen: (v) => ['insurance', 'bank'].includes(toStr(v.guarantee)),
    },
    {
      key: 'minPremium',
      label: '最低保费',
      type: 'money',
      unit: '元',
      defaultValue: 500,
      hint: '多数保险公司设有单笔最低保费，填 0 表示不设下限',
      visibleWhen: (v) => ['insurance', 'bank'].includes(toStr(v.guarantee)),
    },
    {
      key: 'lpr',
      label: '现金担保的资金成本利率',
      type: 'percent',
      unit: '%',
      defaultValue: 3.1,
      step: 0.05,
      hint: '现金被全额冻结的机会成本，按同期一年期 LPR 估算；非现金担保时不生效',
      visibleWhen: (v) => toStr(v.guarantee) === 'cash',
    },
  ],
  calc(values): CalcOutput {
    const amount = toNum(values.amount);
    const guarantee = toStr(values.guarantee, 'insurance');
    const rate = toNum(values.guaranteeRate, 2.5);
    const years = Math.max(0, toNum(values.years, 1));
    const minPremium = toNum(values.minPremium);
    const lpr = toNum(values.lpr, 3.1) / 100;

    const label = guarantee === 'bank' ? '银行保函手续费' : '保全保险费';
    const steps: StepRow[] = [
      { label: '需担保的保全财产数额', value: `${money(amount)} 元` },
    ];

    if (guarantee === 'insurance' || guarantee === 'bank') {
      const raw = round((amount * rate * years) / 1000, 2);
      const premium = Math.max(raw, minPremium);
      steps.push({
        label: `${label}（按 ${rate}‰/年 × ${years} 年）`,
        value: `${money(amount)} × ${rate}‰ × ${years} 年 = ${money(raw)} 元`,
        note: '费率以承保机构实际报价为准',
      });
      if (minPremium > 0 && raw < minPremium) {
        steps.push({
          label: '低于最低保费，按最低保费计收',
          value: `${money(minPremium)} 元`,
          emphasis: true,
        });
      }
      steps.push({
        label: '折算费率',
        value: `占保全数额 ${round((premium / Math.max(amount, 1)) * 100, 3)}%`,
        emphasis: true,
      });
      return {
        main: { label, value: money(premium), unit: '元', sub: moneyToChinese(premium) },
        blocks: [
          { label: '按费率计算', value: money(raw), unit: '元' },
          { label: '需担保的保全财产数额', value: money(amount), unit: '元' },
          { label: '折算费率', value: `${round((premium / Math.max(amount, 1)) * 100, 3)}%`, sub: '占保全数额' },
        ],
        steps,
        basis: [
          {
            law: '《民事诉讼法》',
            article: '第一百零三条',
            text: '人民法院采取保全措施，可以责令申请人提供担保，申请人不提供担保的，裁定驳回申请。',
          },
          {
            law: '《最高人民法院关于人民法院办理财产保全案件若干问题的规定》',
            article: '第五条',
            text: '人民法院依照民事诉讼法第一百条、第一百零一条规定责令申请保全人提供财产保全担保的，担保数额不超过请求保全数额的百分之三十；申请保全的财产系争议标的的，担保数额不超过争议标的价值的百分之三十。',
          },
          {
            law: '《最高人民法院关于人民法院办理财产保全案件若干问题的规定》',
            article: '第八条',
            text: '金融监管部门批准设立的金融机构以独立保函形式为财产保全提供担保的，人民法院应当依法准许。',
          },
        ],
        tips: [
          '担保费不是法院收取的诉讼费，而是付给保险公司或银行的费用，一般不列入案件受理费。',
          '担保数额法定上限为请求保全数额的 30%（争议标的为标的价值的 30%），保函按实际担保数额出具即可，不必按全额。',
          '保全责任保险费属为实现债权支出的合理费用，部分法院支持由败诉方负担，但口径不一，主张时应一并列入诉讼请求。',
          '诉前保全须在采取措施后 30 日内起诉，逾期解除保全且保费一般不退，投保前先确认起诉时点。',
        ],
      };
    }

    if (guarantee === 'cash') {
      const cost = round(amount * lpr * years, 2);
      steps.push({
        label: '现金担保',
        value: `${money(amount)} 元全额冻结`,
        note: '不产生外部费用，但占用资金',
      });
      steps.push({
        label: '资金占用成本（机会成本）',
        value: `${money(amount)} × ${round(lpr * 100, 2)}% × ${years} 年 = ${money(cost)} 元`,
        note: '按同期 LPR 估算，非实际支出',
        emphasis: true,
      });
      return {
        main: { label: '现金担保（外部费用 0 元）', value: '0.00', unit: '元', sub: `冻结 ${money(amount)} 元，占用成本约 ${money(cost)} 元` },
        blocks: [
          { label: '冻结金额', value: money(amount), unit: '元' },
          { label: '资金占用成本', value: money(cost), unit: '元', sub: `按 LPR ${round(lpr * 100, 2)}% 估算` },
        ],
        steps,
        basis: [
          {
            law: '《民事诉讼法》',
            article: '第一百零三条',
            text: '人民法院采取保全措施，可以责令申请人提供担保，申请人不提供担保的，裁定驳回申请。',
          },
        ],
        tips: [
          '现金担保不产生支付给外部的费用，但资金被全额冻结，机会成本往往高于买保函。',
          '资金占用成本按同期 LPR 估算，仅作决策参考，不是实际支出。',
          '现金担保解保后可全额退回，保函费则不予退还。',
        ],
      };
    }

    steps.push({ label: '担保方式', value: '无需担保，不产生费用' });
    return {
      main: { label: '担保费', value: '0.00', unit: '元', sub: '法院准许免担保' },
      blocks: [{ label: '需担保的保全财产数额', value: money(amount), unit: '元' }],
      steps,
      basis: [
        {
          law: '《民事诉讼法》',
          article: '第一百零三条',
          text: '人民法院采取保全措施，可以责令申请人提供担保——即担保并非一律强制，法院可裁量免除。',
        },
      ],
      tips: ['免担保多为追索赡养费、抚养费、抚恤金、医疗费用、劳动报酬等情形，是否准许由法院裁量。'],
    };
  },
};
