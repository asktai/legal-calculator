import type { CalculatorDef, CalcOutput, StepRow } from '../../types';
import { moneyToChinese, money, round, toNum, toStr } from '../../format';
import { progressive, CIVIL_FEE_TIERS, PRESERVATION_TIERS, PRESERVATION_CAP } from '../../progressive';
import { COMMON_BASIS } from './shared';

/* ── 诉讼成本总览 ── */
export const litigationTotalCalculator: CalculatorDef = {
  id: 'litigation-total',
  name: '诉讼成本总览',
  category: 'litigation',
  glyph: '总',
  summary: '一次性汇总受理费、保全费与保全担保费、律师费与公告费、公证费、鉴定费、评估费等全部投入',
  keywords: ['诉讼成本', '总成本', '起诉预算', '公告费', '公证费', '鉴定费', '评估费'],
  fields: [
    { key: 'amount', label: '争议标的额', type: 'money', unit: '元', emphasis: true, defaultValue: 2000000, isCaseAmount: true },
    { key: 'lawyerFee', label: '律师费', type: 'money', unit: '元', defaultValue: 100000 },
    { key: 'preserve', label: '是否申请财产保全', type: 'switch', defaultValue: true },
    {
      key: 'preserveAmount',
      label: '保全财产数额',
      type: 'money',
      unit: '元',
      defaultValue: 2000000,
      visibleWhen: (v) => v.preserve === true || v.preserve === 'true',
    },
    {
      key: 'guarantee',
      label: '保全担保方式',
      type: 'select',
      defaultValue: 'insurance',
      options: [
        { label: '保险公司保函', value: 'insurance' },
        { label: '现金担保（全额冻结）', value: 'cash' },
        { label: '银行保函', value: 'bank' },
        { label: '无需担保', value: 'none' },
      ],
      visibleWhen: (v) => v.preserve === true || v.preserve === 'true',
    },
    {
      key: 'guaranteeRate',
      label: '保函费率',
      type: 'number',
      unit: '‰/年',
      defaultValue: 2.5,
      step: 0.1,
      hint: '市场常见 1‰—3‰/年（即 0.1%—0.3%），默认按 2.5‰ 计，按保险公司实际报价填写',
      visibleWhen: (v) => (v.preserve === true || v.preserve === 'true') && toStr(v.guarantee) !== 'cash' && toStr(v.guarantee) !== 'none',
    },
    {
      key: 'minPremium',
      label: '保函最低保费',
      type: 'money',
      unit: '元',
      defaultValue: 500,
      hint: '多数保险公司设单笔最低保费，填 0 表示不设下限',
      visibleWhen: (v) => (v.preserve === true || v.preserve === 'true') && toStr(v.guarantee) !== 'cash' && toStr(v.guarantee) !== 'none',
    },
    {
      key: 'announcementFee',
      label: '公告费',
      type: 'money',
      unit: '元',
      defaultValue: 0,
      hint: '送达、开庭、执行、破产等公告的刊登费，按实际次数 × 单价填',
      group: '其他诉讼费用',
    },
    {
      key: 'notarizationFee',
      label: '公证费',
      type: 'money',
      unit: '元',
      defaultValue: 0,
      hint: '强制执行公证、继承赠与、保全证据等公证事项费用',
      group: '其他诉讼费用',
    },
    {
      key: 'appraisalFee',
      label: '鉴定费',
      type: 'money',
      unit: '元',
      defaultValue: 0,
      hint: '笔迹、医疗损害、工程造价、司法会计等司法鉴定费用',
      group: '其他诉讼费用',
    },
    {
      key: 'valuationFee',
      label: '评估费',
      type: 'money',
      unit: '元',
      defaultValue: 0,
      hint: '资产评估、房地产估价、土地估价费用',
      group: '其他诉讼费用',
    },
    {
      key: 'winRate',
      label: '预估胜诉及执行到位率',
      type: 'percent',
      unit: '%',
      defaultValue: 60,
    },
  ],
  calc(values): CalcOutput {
    const amount = toNum(values.amount);
    const lawyerFee = toNum(values.lawyerFee);
    const preserve = values.preserve === true || values.preserve === 'true';
    const preserveAmount = toNum(values.preserveAmount);
    const guarantee = toStr(values.guarantee, 'insurance');
    const gr = toNum(values.guaranteeRate, 2.5) / 1000;
    const minPremium = toNum(values.minPremium);
    // 其他诉讼费用：公告费 / 公证费 / 鉴定费 / 评估费（appraisal 为旧版鉴定费字段，保留兼容）
    const announcementFee = toNum(values.announcementFee);
    const notarizationFee = toNum(values.notarizationFee);
    const appraisalFee = toNum(values.appraisalFee, toNum(values.appraisal));
    const valuationFee = toNum(values.valuationFee);
    const otherFee = round(announcementFee + notarizationFee + appraisalFee + valuationFee, 2);
    const winRate = toNum(values.winRate) / 100;

    const { total: acceptFee } = progressive(amount, CIVIL_FEE_TIERS);
    const steps: StepRow[] = [
      { label: '案件受理费', value: `${money(acceptFee)} 元`, note: `标的额 ${money(amount)} 元分段累计` },
      { label: '律师费', value: `${money(lawyerFee)} 元` },
    ];

    let preserveFee = 0;
    if (preserve) {
      const p = progressive(preserveAmount, PRESERVATION_TIERS);
      preserveFee = Math.min(p.total, PRESERVATION_CAP);
      steps.push({ label: '保全申请费', value: `${money(preserveFee)} 元`, note: '5,000 元封顶' });

      let gCost = 0;
      if (guarantee === 'cash') {
        gCost = 0;
        steps.push({
          label: '现金担保',
          value: `${money(preserveAmount)} 元全额冻结`,
          note: '不产生费用但全额冻结，机会成本按同期 LPR 估算',
        });
      } else if (guarantee !== 'none') {
        const rawPremium = round(preserveAmount * gr, 2);
        gCost = Math.max(rawPremium, minPremium);
        steps.push({
          label: guarantee === 'bank' ? '银行保函手续费' : '保全保险费',
          value: `${money(preserveAmount)} × ${toNum(values.guaranteeRate, 2.5)}‰ = ${money(rawPremium)} 元${
            gCost > rawPremium ? `，低于最低保费，按 ${money(minPremium)} 元计收` : ''
          }`,
        });
      }
      preserveFee = round(preserveFee + gCost, 2);
    }

    if (announcementFee > 0) steps.push({ label: '公告费', value: `${money(announcementFee)} 元`, note: '由当事人直接支付给法院指定媒体' });
    if (notarizationFee > 0) steps.push({ label: '公证费', value: `${money(notarizationFee)} 元` });
    if (appraisalFee > 0) steps.push({ label: '鉴定费', value: `${money(appraisalFee)} 元` });
    if (valuationFee > 0) steps.push({ label: '评估费', value: `${money(valuationFee)} 元` });
    if (otherFee > 0) {
      steps.push({
        label: '其他诉讼费用小计',
        value: `${money(otherFee)} 元`,
        emphasis: true,
        note: '《诉讼费用交纳办法》第十二条：由当事人直接支付，法院不代收代付',
      });
    }

    const total = round(acceptFee + lawyerFee + preserveFee + otherFee, 2);
    steps.push({ label: '前期投入合计', value: `${money(total)} 元`, emphasis: true });

    const expected = round(amount * winRate, 2);
    const net = round(expected - total, 2);
    const roi = round((net / Math.max(total, 1)) * 100, 2);

    steps.push({
      label: '预期回收',
      value: `${money(amount)} × ${toNum(values.winRate)}% = ${money(expected)} 元`,
    });
    steps.push({
      label: '投入产出比',
      value: `净收益 ${money(net)} 元 / 投入 ${money(total)} 元 = ${roi}%`,
      emphasis: true,
      note: net < 0 ? '⚠ 预期亏损，建议优先考虑调解或债权转让' : '预期为正，具备诉讼经济性',
    });

    return {
      main: { label: '诉讼前期总投入', value: money(total), unit: '元', sub: moneyToChinese(total) },
      blocks: [
        { label: '占标的额比例', value: `${((total / Math.max(amount, 1)) * 100).toFixed(2)}%` },
        { label: '其他诉讼费用', value: money(otherFee), unit: '元', sub: '公告 + 公证 + 鉴定 + 评估' },
        { label: '预期回收金额', value: money(expected), unit: '元' },
        {
          label: '净收益',
          value: money(net),
          unit: '元',
          sub: `投入产出比 ${roi}%`,
        },
      ],
      steps,
      basis: [
        ...COMMON_BASIS,
        {
          law: '《诉讼费用交纳办法》',
          article: '第十二条',
          text: '诉讼过程中因鉴定、公告、勘验、翻译、评估、拍卖、变卖、仓储、保管、运输、船舶监管等发生的依法应当由当事人负担的费用，人民法院根据谁主张、谁负担的原则，决定由当事人直接支付给有关机构或者单位，人民法院不得代收代付。',
        },
      ],
      tips: [
        '受理费与保全费由败诉方负担，胜诉后可申请退还，实际净支出通常低于测算值。',
        '公告费、公证费、鉴定费、评估费不属于案件受理费，法院不代收代付，需由当事人直接支付给第三方机构，做预算时必须单独列支——这几项往往是诉讼中最大的现金流出。',
        '律师费除非有约定或法定情形，否则各自承担，是诉讼中最难回收的成本。',
        '净收益为负时，调解、债权转让或商业止损往往比硬打到底更划算。',
      ],
    };
  },
}
