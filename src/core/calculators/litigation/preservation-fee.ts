import type { CalculatorDef, CalcOutput, StepRow } from '../../types';
import { moneyToChinese, money, round, toNum, toStr } from '../../format';
import { progressive, PRESERVATION_TIERS, PRESERVATION_CAP } from '../../progressive';

/* ── 财产保全申请费（法院收） ── */
export const preservationFeeCalculator: CalculatorDef = {
  id: 'preservation-fee',
    inQuickCalc: true,
  name: '财产保全费',
  category: 'litigation',
  glyph: '保',
  summary: '向法院申请查封、扣押、冻结应交的保全申请费，按实际保全财产数额累进，5,000 元封顶',
  keywords: ['保全费', '保全申请费', '查封', '冻结', '诉前保全', '诉中保全'],
  fields: [
    {
      key: 'amount',
      label: '请求保全的财产数额',
      type: 'money',
      unit: '元',
      defaultValue: 1000000,
      hint: '以申请保全的财产价值或请求金额为限',
      shared: true,
    },
    {
      key: 'type',
      label: '保全类型',
      type: 'select',
      defaultValue: 'normal',
      options: [
        { label: '一般财产保全', value: 'normal' },
        { label: '诉前行为保全（如禁令）', value: 'conduct' },
        { label: '证据保全', value: 'evidence' },
      ],
      hint: '行为保全与证据保全无财产数额，实务中按件收费，以法院通知为准',
    },
  ],
  calc(values): CalcOutput {
    const amount = toNum(values.amount);
    const type = toStr(values.type, 'normal');

    const { total, lines } = progressive(amount, PRESERVATION_TIERS);
    const capped = Math.min(total, PRESERVATION_CAP);
    const steps: StepRow[] = lines.map((l) => ({
      label: l.desc,
      value: `${money(l.base)} ${l.rateText} = ${money(l.amount)} 元`,
    }));
    steps.push({ label: '分段累计', value: `${money(total)} 元`, emphasis: true });
    if (total > PRESERVATION_CAP) {
      steps.push({
        label: '适用封顶',
        value: `超出 ${money(PRESERVATION_CAP)} 元，按 ${money(PRESERVATION_CAP)} 元交纳`,
        note: '《诉讼费用交纳办法》第十四条第（三）项',
        emphasis: true,
      });
      steps.push({
        label: '封顶减负',
        value: `${money(total)} − ${money(PRESERVATION_CAP)} = 少交 ${money(round(total - PRESERVATION_CAP, 2))} 元`,
      });
    }
    if (type !== 'normal') {
      steps.push({
        label: type === 'evidence' ? '证据保全' : '行为保全',
        value: '无财产数额可比，实务中按件收取，以法院通知为准',
        note: '如法院按件收费，本结果仅供参考',
      });
    }

    return {
      main: {
        label: '保全申请费（法院）',
        value: money(capped),
        unit: '元',
        sub: moneyToChinese(capped),
      },
      blocks: [
        { label: '保全财产数额', value: money(amount), unit: '元' },
        { label: '分段累计（未封顶）', value: money(total), unit: '元' },
        {
          label: '是否需要担保',
          value: '需要',
          sub: '担保费用另计，见「财产保全担保费」',
        },
      ],
      steps,
      basis: [
        {
          law: '《诉讼费用交纳办法》',
          article: '第十四条第（三）项',
          text: '申请保全措施的，根据实际保全的财产数额按照下列标准交纳：财产数额不超过1000元或者不涉及财产数额的，每件交纳30元；超过1000元至10万元的部分，按照1%交纳；超过10万元的部分，按照0.5%交纳。但是，当事人申请保全措施交纳的费用最多不超过5000元。',
        },
        {
          law: '《民事诉讼法》',
          article: '第一百零三条',
          text: '人民法院对于可能因当事人一方的行为或者其他原因，使判决难以执行或者造成当事人其他损害的案件，根据对方当事人的申请，可以裁定对其财产进行保全、责令其作出一定行为或者禁止其作出一定行为；当事人没有提出申请的，人民法院在必要时也可以裁定采取保全措施。人民法院采取保全措施，可以责令申请人提供担保，申请人不提供担保的，裁定驳回申请。',
        },
      ],
      tips: [
        '保全申请费 5,000 元封顶：标的额超过约 89 万元后即封顶，此后增加标的额不再多交申请费。',
        '申请费由申请人在提出申请时预交，最终由败诉方负担；部分撤诉或保全错误的情形按实际情况分担。',
        '超标的保全可能被认定为保全错误，需承担赔偿责任，请求保全的数额应与债权额相当。',
        '保全的实际成本大头往往是担保费而非申请费——担保费请用「财产保全担保费」单独测算。',
      ],
    };
  },
};
