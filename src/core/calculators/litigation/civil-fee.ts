import type { CalculatorDef, CalcOutput, StepRow } from '../../types';
import { moneyToChinese, money, round, toNum, toStr } from '../../format';
import { progressive, CIVIL_FEE_TIERS } from '../../progressive';
import { HALF_OPTIONS, COMMON_BASIS } from './shared';

/* ── 财产案件受理费 ── */
export const civilFeeCalculator: CalculatorDef = {
  id: 'civil-fee',
    inQuickCalc: true,
  name: '财产案件受理费',
  category: 'litigation',
  glyph: '诉',
  summary: '按诉讼请求金额超额累进计算一、二审案件受理费',
  keywords: ['受理费', '诉讼费', '标的额', '财产案件'],
  fields: [
    {
      key: 'amount',
      label: '诉讼请求金额',
      type: 'money',
      unit: '元',
      defaultValue: 500000,
      placeholder: '如 500000',
      hint: '以起诉状主张的金钱给付总额为准',
      shared: true,
      isCaseAmount: true,
    },
    { key: 'half', label: '减半情形', type: 'select', options: HALF_OPTIONS, defaultValue: 'none' },
    {
      key: 'instance',
      label: '审级',
      type: 'select',
      defaultValue: 'first',
      options: [
        { label: '一审', value: 'first' },
        { label: '二审（上诉，按一审标准交纳）', value: 'second' },
      ],
    },
  ],
  calc(values): CalcOutput {
    const amount = toNum(values.amount);
    const half = toStr(values.half, 'none');
    const instance = toStr(values.instance, 'first');

    const { total, lines } = progressive(amount, CIVIL_FEE_TIERS);
    const discounted = half !== 'none' ? round(total / 2, 2) : total;

    const steps: StepRow[] = lines.map((l) => ({
      label: l.desc,
      value: `${money(l.base)} × ${l.rateText.replace('× ', '')} = ${money(l.amount)} 元`,
    }));
    steps.push({
      label: '分段累计合计',
      value: `${money(total)} 元`,
      emphasis: true,
    });
    if (half !== 'none') {
      const reason =
        half === 'simple'
          ? '适用简易程序'
          : half === 'mediate'
            ? '调解结案 / 撤诉'
            : '反诉或第三人提出独立请求';
      steps.push({
        label: `减半（${reason}）`,
        value: `${money(total)} ÷ 2 = ${money(discounted)} 元`,
        note: '《诉讼费用交纳办法》第十五条、第十六条',
      });
    }
    if (instance === 'second') {
      steps.push({
        label: '审级说明',
        value: '上诉案件受理费按一审标准交纳',
        note: '对不予受理、驳回起诉、管辖权异议裁定上诉的，不交纳受理费',
      });
    }

    return {
      main: {
        label: half !== 'none' ? '应交纳案件受理费（已减半）' : '应交纳案件受理费',
        value: money(discounted),
        unit: '元',
        sub: moneyToChinese(discounted),
      },
      blocks: [
        { label: '原始标准金额', value: money(total), unit: '元' },
        { label: '有效费率', value: `${((discounted / Math.max(amount, 1)) * 100).toFixed(3)}%`, sub: '占标的额比例' },
      ],
      steps,
      basis: COMMON_BASIS,
      tips: [
        '原告自接到缴费通知次日起 7 日内交纳；逾期按自动撤诉处理。',
        '案件审理中增加诉讼请求金额的，按增加后的金额补交差额。',
        '标的额跨档时务必按"分段累计"计算，切勿用总额乘单一费率。',
      ],
    };
  },
};
