import type { CalculatorDef, CalcOutput, StepRow } from '../../types';
import { moneyToChinese, money, round, toNum, toStr } from '../../format';
import { progressive, CIVIL_FEE_TIERS } from '../../progressive';

/* ── 非财产案件受理费 ── */
export const nonPropertyFeeCalculator: CalculatorDef = {
  id: 'non-property-fee',
    inQuickCalc: true,
  name: '非财产案件受理费',
  category: 'litigation',
  glyph: '非',
  summary: '离婚、人格权、劳动争议等非财产案件的受理费标准',
  keywords: ['离婚', '名誉权', '劳动争议', '非财产'],
  fields: [
    {
      key: 'caseType',
      label: '案件类型',
      type: 'select',
      defaultValue: 'divorce',
      options: [
        { label: '离婚案件', value: 'divorce' },
        { label: '侵害人格权案件', value: 'personality' },
        { label: '知识产权民事案件（无争议金额）', value: 'ip' },
        { label: '劳动争议案件', value: 'labor' },
        { label: '其他非财产案件', value: 'other' },
      ],
    },
    {
      key: 'propertyAmount',
      label: '涉及财产争议金额',
      type: 'money',
      unit: '元',
      defaultValue: 0,
      hint: '离婚案件为待分割财产总额；人格权案件为赔偿请求额',
      // 与顶部「案件标的额」双向同步：填这里会回写全局标的额，
      // 全局改了也会带到这里。离婚/人格权案件的分割财产额就是本案标的额。
      isCaseAmount: true,
      visibleWhen: (v) => toStr(v.caseType) === 'divorce' || toStr(v.caseType) === 'personality',
    },
    {
      key: 'ipAmount',
      label: '知识产权争议金额',
      type: 'money',
      unit: '元',
      defaultValue: 0,
      hint: '有争议金额的按财产案件标准交纳；无争议金额填 0',
      visibleWhen: (v) => toStr(v.caseType) === 'ip',
    },
  ],
  calc(values): CalcOutput {
    const type = toStr(values.caseType, 'divorce');
    const pa = toNum(values.propertyAmount);
    const ipa = toNum(values.ipAmount);
    const steps: StepRow[] = [];
    let total = 0;
    let mainLabel = '应交纳案件受理费';

    if (type === 'divorce') {
      total = 200; // 实践常用中位值：50—300 元区间
      steps.push({ label: '基础受理费', value: '50 ~ 300 元（各省在此幅度内确定）', note: '本工具按中位值 200 元估算' });
      if (pa > 200000) {
        const extra = round((pa - 200000) * 0.005, 2);
        total = round(total + extra, 2);
        steps.push({
          label: '财产分割超过 20 万元部分',
          value: `${money(pa - 200000)} × 0.5% = ${money(extra)} 元`,
        });
      } else if (pa > 0) {
        steps.push({ label: '财产分割未超 20 万元', value: '不另行加收', note: '仍按件收取基础受理费' });
      }
      mainLabel = '离婚案件受理费（估算）';
    } else if (type === 'personality') {
      total = 300;
      steps.push({ label: '基础受理费', value: '100 ~ 500 元（各省在此幅度内确定）', note: '本工具按中位值 300 元估算' });
      if (pa > 100000) {
        const s1 = round(50000 * 0.01, 2);
        const s2 = round((pa - 100000) * 0.005, 2);
        total = round(total + s1 + s2, 2);
        steps.push({ label: '损害赔偿 5 万—10 万元部分', value: `50,000 × 1% = ${money(s1)} 元` });
        steps.push({ label: '损害赔偿超过 10 万元部分', value: `${money(pa - 100000)} × 0.5% = ${money(s2)} 元` });
      } else if (pa > 50000) {
        const s1 = round((pa - 50000) * 0.01, 2);
        total = round(total + s1, 2);
        steps.push({ label: '损害赔偿超过 5 万元部分', value: `${money(pa - 50000)} × 1% = ${money(s1)} 元` });
      }
      mainLabel = '人格权案件受理费（估算）';
    } else if (type === 'labor') {
      total = 10;
      steps.push({ label: '劳动争议案件', value: '每件 10 元', note: '《诉讼费用交纳办法》第十三条第（四）项' });
      mainLabel = '劳动争议案件受理费';
    } else if (type === 'ip') {
      if (ipa > 0) {
        const r = progressive(ipa, CIVIL_FEE_TIERS);
        total = r.total;
        steps.push({ label: '有争议金额，按财产案件标准', value: `标的 ${money(ipa)} 元 → ${money(total)} 元` });
        r.lines.forEach((l) =>
          steps.push({ label: l.desc, value: `${money(l.base)} ${l.rateText} = ${money(l.amount)} 元` }),
        );
      } else {
        total = 750;
        steps.push({ label: '无争议金额', value: '500 ~ 1000 元（按中位值 750 元估算）' });
      }
      mainLabel = '知识产权案件受理费（估算）';
    } else {
      total = 75;
      steps.push({ label: '其他非财产案件', value: '50 ~ 100 元（按中位值 75 元估算）' });
      mainLabel = '其他非财产案件受理费（估算）';
    }

    return {
      main: { label: mainLabel, value: money(total), unit: '元', sub: moneyToChinese(total) },
      steps,
      basis: [
        {
          law: '《诉讼费用交纳办法》',
          article: '第十三条第（二）项',
          text: '非财产案件按照下列标准交纳：离婚案件每件交纳50元至300元。涉及财产分割，财产总额不超过20万元的，不另行交纳；超过20万元的部分，按照0.5%交纳。',
        },
        {
          law: '《诉讼费用交纳办法》',
          article: '第十三条第（三）项',
          text: '侵害姓名权、名称权、肖像权、名誉权、荣誉权以及其他人格权的案件，每件交纳100元至500元。涉及损害赔偿，赔偿金额不超过5万元的，不另行交纳；超过5万元至10万元的部分，按照1%交纳；超过10万元的部分，按照0.5%交纳。',
        },
        {
          law: '《诉讼费用交纳办法》',
          article: '第十三条第（四）项',
          text: '劳动争议案件每件交纳10元。',
        },
      ],
      tips: [
        '按件收取的具体数额由各省、自治区、直辖市人民政府在法定幅度内确定，办理前请核对当地标准。',
        '劳动争议案件每件仅 10 元，仲裁阶段不收费，维权成本极低。',
      ],
    };
  },
};
