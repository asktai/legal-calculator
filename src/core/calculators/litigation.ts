/**
 * 一、诉讼费用类计算器（汇总入口）
 * 依据：《诉讼费用交纳办法》（国务院令第481号，2007年4月1日施行）
 *      《律师服务收费管理办法》（发改价格〔2006〕611号）
 *
 * 各计算器定义已拆到 ./litigation/*.ts，本文件只做汇总，导出数组接口不变。
 */
import type { CalculatorDef } from '../types';
import { civilFeeCalculator } from './litigation/civil-fee';
import { nonPropertyFeeCalculator } from './litigation/non-property-fee';
import { preservationFeeCalculator } from './litigation/preservation-fee';
import { preservationGuaranteeFeeCalculator } from './litigation/preservation-guarantee-fee';
import { executionFeeCalculator } from './litigation/execution-fee';
import { applicationFeeCalculator } from './litigation/application-fee';
import { lawyerFeeCalculator } from './litigation/lawyer-fee';
import { litigationTotalCalculator } from './litigation/litigation-total';

export const litigationCalculators: CalculatorDef[] = [
  civilFeeCalculator,
  nonPropertyFeeCalculator,
  preservationFeeCalculator,
  preservationGuaranteeFeeCalculator,
  executionFeeCalculator,
  applicationFeeCalculator,
  lawyerFeeCalculator,
  litigationTotalCalculator,
];
