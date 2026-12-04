/**
 * xlsxLite 自研写出器的正确性验证（Node 侧）
 * 生成样例 xlsx → 由 Python openpyxl 反向读取比对
 * 用法：npx tsx maint/tools/test-xlsx.mts
 */
import { writeFileSync } from 'node:fs';
import { buildXlsx } from '../../src/core/xlsxLite';

const sheets = [
  {
    sheet: '测算概览',
    rows: [
      ['项目', '金额'],
      ['诉讼标的额', '1,650,000'],
      ['受理费', 16500],
      ['律师费', '132,000'],
      ['占比', '8%'],
      ['含 & < > " \' 符号'],
      ['空值', ''],
    ],
  },
  {
    sheet: '1-财产案件受理费',
    rows: [
      ['项目', '数值', '单位'],
      ['标的额', '1,650,000', '元'],
      ['受理费', 16500, '元'],
      ['比例', 0.01, ''],
    ],
  },
  {
    sheet: '含/特殊:字符*名',   // 必须被清洗
    rows: [['说明', '值'], ['x', 'y']],
  },
];

const buf = await buildXlsx(sheets, '测试文档标题 & <转义>');
writeFileSync('/tmp/xlsx-lite-test.xlsx', buf);
console.log(`已生成 /tmp/xlsx-lite-test.xlsx  ${buf.length} B  ${buf.slice(0, 2).toString('latin1')}`);
