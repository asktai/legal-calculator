import type { CalculatorDef, CalcOutput, StepRow } from '../../types';
import { moneyToChinese, money, round, toNum, toStr } from '../../format';
import { progressive, CIVIL_FEE_TIERS, BANKRUPTCY_CAP } from '../../progressive';

/* ── 支付令 / 其他申请费 ── */
export const applicationFeeCalculator: CalculatorDef = {
  id: 'application-fee',
  name: '支付令及其他申请费',
  category: 'litigation',
  glyph: '申',
  summary: '支付令、公示催告、撤销仲裁裁决等申请的收费标准',
  keywords: ['支付令', '公示催告', '仲裁', '申请费'],
  fields: [
    {
      key: 'appType',
      label: '申请事项',
      type: 'select',
      defaultValue: 'payment',
      options: [
        { label: '申请支付令', value: 'payment' },
        { label: '申请公示催告', value: 'public' },
        { label: '申请撤销仲裁裁决 / 认定仲裁协议效力', value: 'arbitration' },
        { label: '申请承认与执行外国判决、仲裁裁决', value: 'foreign' },
        { label: '申请破产', value: 'bankruptcy' },
      ],
    },
    {
      key: 'amount',
      label: '涉及金额',
      type: 'money',
      unit: '元',
      defaultValue: 200000,
      hint: '支付令按财产案件标准的 1/3；破产按财产总额减半，30 万封顶',
      visibleWhen: (v) => ['payment', 'bankruptcy'].includes(toStr(v.appType)),
    },
  ],
  calc(values): CalcOutput {
    const t = toStr(values.appType, 'payment');
    const amount = toNum(values.amount);
    const steps: StepRow[] = [];
    let total = 0;
    let label = '';

    if (t === 'payment') {
      const { total: full } = progressive(amount, CIVIL_FEE_TIERS);
      total = round(full / 3, 2);
      label = '支付令申请费';
      steps.push({ label: '比照财产案件受理费', value: `标准费用 ${money(full)} 元` });
      steps.push({ label: '按三分之一交纳', value: `${money(full)} ÷ 3 = ${money(total)} 元`, emphasis: true });
    } else if (t === 'public') {
      total = 100;
      label = '公示催告申请费';
      steps.push({ label: '按件收取', value: '每件 100 元' });
    } else if (t === 'arbitration') {
      total = 400;
      label = '申请撤销仲裁裁决 / 认定仲裁协议效力';
      steps.push({ label: '按件收取', value: '每件 400 元', note: '申请认定仲裁协议效力同样为每件 400 元' });
    } else if (t === 'foreign') {
      total = 500;
      label = '承认与执行外国判决、仲裁裁决';
      steps.push({ label: '按件收取', value: '每件 500 元' });
    } else {
      const { total: full } = progressive(amount, CIVIL_FEE_TIERS);
      const half = round(full / 2, 2);
      total = Math.min(half, BANKRUPTCY_CAP);
      label = '破产案件申请费';
      steps.push({ label: '按财产案件受理费标准', value: `${money(full)} 元` });
      steps.push({ label: '减半交纳', value: `${money(full)} ÷ 2 = ${money(half)} 元` });
      if (half > BANKRUPTCY_CAP) {
        steps.push({ label: '适用 30 万元封顶', value: `按 ${money(BANKRUPTCY_CAP)} 元交纳`, emphasis: true });
      }
    }

    return {
      main: { label, value: money(total), unit: '元', sub: moneyToChinese(total) },
      steps,
      basis: [
        {
          law: '《诉讼费用交纳办法》',
          article: '第十四条',
          text: '申请费分别按照下列标准交纳：依法申请支付令的，比照财产案件受理费标准的三分之一交纳；依法申请公示催告的，每件交纳100元；申请撤销仲裁裁决或者认定仲裁协议效力的，每件交纳400元；申请承认和执行外国判决、仲裁裁决的，每件交纳500元。破产案件依据破产财产总额计算，按照财产案件受理费标准减半交纳，但是最高不超过30万元。',
        },
      ],
      tips: [
        '支付令是非诉催款的低成本路径：费用仅为普通诉讼的 1/3，且无需开庭。',
        '支付令发出后，债务人 15 日内提出书面异议即失效，转为诉讼程序，适合债权债务关系清晰无争议的案件。',
      ],
    };
  },
};
