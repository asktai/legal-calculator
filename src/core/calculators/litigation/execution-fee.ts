import type { CalculatorDef, CalcOutput, StepRow, ResultBlock } from '../../types';
import { moneyToChinese, money, round, toNum } from '../../format';
import { progressive, EXECUTION_TIERS } from '../../progressive';

/* ── 执行申请费 ── */
export const executionFeeCalculator: CalculatorDef = {
  id: 'execution-fee',
    inQuickCalc: true,
  name: '执行申请费',
  category: 'litigation',
  glyph: '执',
  summary: '按执行金额计算申请强制执行应交费用（执行后由被执行人负担）',
  keywords: ['执行费', '强制执行', '申请执行'],
  fields: [
    {
      key: 'amount',
      label: '申请执行金额',
      type: 'money',
      unit: '元',
      defaultValue: 1000000,
      hint: '含本金、已确定利息及迟延履行利息',
    },
    {
      key: 'hasAmount',
      label: '是否有明确执行金额',
      type: 'switch',
      defaultValue: true,
      hint: '行为给付类执行无金额，按件收取 50—500 元',
    },
    {
      key: 'recovered',
      label: '预计实际执行到位金额',
      type: 'money',
      unit: '元',
      defaultValue: 0,
      hint: '用于估算实际回收率，填 0 表示不计',
    },
  ],
  calc(values): CalcOutput {
    const hasAmount = values.hasAmount !== false && values.hasAmount !== 'false';
    const amount = toNum(values.amount);
    const recovered = toNum(values.recovered);
    const steps: StepRow[] = [];
    let total = 0;

    if (hasAmount) {
      const { total: t, lines } = progressive(amount, EXECUTION_TIERS);
      total = t;
      lines.forEach((l) =>
        steps.push({ label: l.desc, value: `${money(l.base)} ${l.rateText} = ${money(l.amount)} 元` }),
      );
      steps.push({ label: '分段累计合计', value: `${money(total)} 元`, emphasis: true });
    } else {
      total = 200;
      steps.push({ label: '无执行金额', value: '每件 50 ~ 500 元（按中位值 200 元估算）' });
    }

    steps.push({
      label: '费用负担',
      value: '无需申请人预交，执行后由被执行人负担',
      note: '《诉讼费用交纳办法》第二十条',
    });

    const blocks: ResultBlock[] = [{ label: '申请执行金额', value: money(amount), unit: '元' }];
    if (recovered > 0) {
      blocks.push({
        label: '扣除执行费后实得',
        value: money(round(recovered - Math.min(total, recovered), 2)),
        unit: '元',
        sub: `执行费率 ${((total / Math.max(recovered, 1)) * 100).toFixed(2)}%`,
      });
    }

    return {
      main: { label: '执行申请费', value: money(total), unit: '元', sub: moneyToChinese(total) },
      blocks,
      steps,
      basis: [
        {
          law: '《诉讼费用交纳办法》',
          article: '第十四条第（一）项',
          text: '依法申请执行人民法院发生法律效力的判决、裁定、调解书，仲裁机构依法作出的裁决和调解书，公证机构依法赋予强制执行效力的债权文书，按下列标准交纳：没有执行金额或者价额的，每件交纳50元至500元。执行金额或者价额不超过1万元的，每件交纳50元；超过1万元至50万元的部分，按照1.5%交纳；超过50万元至500万元的部分，按照1%交纳；超过500万元至1000万元的部分，按照0.5%交纳；超过1000万元的部分，按照0.1%交纳。',
        },
        {
          law: '《诉讼费用交纳办法》',
          article: '第二十条',
          text: '执行申请费执行后交纳，由被执行人负担。',
        },
      ],
      tips: [
        '执行申请费最大的实务优势是"执行后交纳"，申请人无需垫付，大幅降低维权门槛。',
        '申请执行的期间为二年，适用诉讼时效中止、中断的规定。',
      ],
    };
  },
};
