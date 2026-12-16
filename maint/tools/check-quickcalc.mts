/**
 * 一键测算单一致性校验：模板引用的计算器与 inQuickCalc 标记必须对得上。
 * 用法：npx tsx maint/tools/check-quickcalc.mts
 * 退出码 0 = 通过；1 = 有问题（会打印清单）。
 */
import { validateQuickCalcConsistency } from '../../src/core/quickCalc';

const problems = validateQuickCalcConsistency();
if (problems.length) {
  console.error(`❌ 一键测算单与计算器标记不一致，共 ${problems.length} 项：`);
  for (const p of problems) console.error('  -', p);
  process.exit(1);
}
console.log('✅ 一键测算单模板与 inQuickCalc 标记一致');
