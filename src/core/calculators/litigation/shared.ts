/**
 * 诉讼费用类共享常量：减半选项、通用法条依据。
 * 由 ./litigation/*.ts 各计算器文件共用。
 */

export const HALF_OPTIONS = [
  { label: '不适用减半', value: 'none' },
  { label: '适用简易程序（减半交纳）', value: 'simple' },
  { label: '调解结案或撤诉（减半交纳）', value: 'mediate' },
  { label: '反诉/有独立请求权第三人（减半交纳）', value: 'counterclaim' },
];

export const COMMON_BASIS = [
  {
    law: '《诉讼费用交纳办法》',
    article: '第十三条',
    text: '案件受理费分别按照财产案件与非财产案件的标准分段累计交纳。',
  },
  {
    law: '《诉讼费用交纳办法》',
    article: '第十六条',
    text: '适用简易程序审理的案件减半交纳案件受理费。',
  },
  {
    law: '《诉讼费用交纳办法》',
    article: '第十五条',
    text: '以调解方式结案或者当事人申请撤诉的，减半交纳案件受理费。',
  },
];
