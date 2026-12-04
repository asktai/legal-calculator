/**
 * 技能入口菜单（scripts/menu.ts）
 * ========================================================
 * 为什么有菜单：用户打开技能时**还没有任何指令**。此时最该做的是把「能算什么」
 * 摆出来让他挑，而不是反问「你想计算什么」——问题本身会让人停下来想，
 * 而菜单是扫一眼就能对上号的东西。
 *
 * 菜单内容**从计算器注册表现取**，不另写一份名单。理由和横幅图防漂移一样：
 * 手抄的清单迟早和真实注册表对不上（新增计算器忘了加菜单、上个分类改名）。
 * 注册表是唯一真源，菜单跟着走，不存在「漂移」这个状态。
 *
 * 三条触发规则（CLI 与技能行为共用同一套判定）：
 *   1. 打开技能、没有指令        → 菜单
 *   2. 输入仅为空白 / 仅为 ? ？  → 菜单
 *   3. 输入无法识别（乱码、无关字符）→ 菜单
 * 另有主动索要的词：`菜单` `menu` `交互` `interaction`。
 *
 * 用法：
 *   npx tsx scripts/menu.ts          打印菜单
 *   （被 cli.ts 导入时只导出函数，不自己打印）
 */
import { loadFirst, CORE_CANDIDATES } from './core-loader';

/* 菜单数据源：与 cli.ts 同一个装载器，开发侧读 src/core、包内读 lib/calculators.mjs */
const CORE = loadFirst<typeof import('../../src/core/calculators')>(CORE_CANDIDATES('calculators'));
const { ALL_CALCULATORS, CATEGORIES } = CORE;

/**
 * 菜单唤醒词。
 *
 * 为什么「交互 / interaction」也算：使用者未必知道自己想要什么，
 * 只知道「我想跟它交互一下看看能做什么」——这跟「菜单」是同一个意思。
 */
export const MENU_WORDS = ['菜单', 'menu', '交互', 'interaction'];

/** 仅由空白组成的输入（空串、全空格、全制表符、全角空格） */
export function isBlank(input: string): boolean {
  return input.trim().length === 0;
}

/**
 * 仅由「?」「？」组成（可有前后空白）。
 *
 * 注意：单独的 `?` 走菜单而不是帮助——问号在聊天语境里是「我不太确定你能不能做」
 * 的手势，答案就是那份「能做什么」的清单。完整的帮助说明另有 `帮助`/`help`/`说明`
 * 与 `HELP.md`，没被削弱。
 */
export function isBareQuestion(input: string): boolean {
  const t = input.trim();
  return t === '?' || t === '？';
}

/** 是否为显式的菜单索要词 */
export function isMenuWord(input: string): boolean {
  const t = input.trim().toLowerCase();
  return MENU_WORDS.includes(t);
}

/** 右对齐补空格（按显示宽度，中文按 2 宽计） */
function padWide(s: string, width: number): string {
  let w = 0;
  for (const ch of s) w += /[\u3000-\u9fff\uff00-\uffef]/.test(ch) ? 2 : 1;
  return s + ' '.repeat(Math.max(0, width - w));
}

/**
 * 生成菜单正文。
 *
 * 编号用「类别-序号」（如 3-2），使用者报编号即可，不必背 id；
 * 同时保留 id，方便命令行直接调用。两者都给，是给两种人看的。
 */
export function buildMenu(): string {
  const L: string[] = [];
  L.push('法律计算器大全 · 一站式诉讼测算');
  L.push(`${ALL_CALCULATORS.length} 个计算器 / ${CATEGORIES.length} 大类`);
  L.push('');
  L.push('直接说要算什么就行（例：「1000 万标的的保全费」「月薪 2 万工作 3 年的经济补偿金」）；');
  L.push('也可以报编号（例：「3-2」）或计算器 id（例：「civil-fee」）。');
  L.push('');

  CATEGORIES.forEach((cat, ci) => {
    const list = ALL_CALCULATORS.filter((c) => c.category === cat.id);
    L.push(`【${ci + 1} ${cat.name}】${list.length} 项`);
    list.forEach((c, i) => {
      L.push(`  ${padWide(`${ci + 1}-${i + 1}`, 7)}${padWide(c.name, 24)}${c.id}`);
    });
    L.push('');
  });

  L.push('【怎么给参数】缺什么会追问；能按默认值算的，结果里会写明用了什么默认值');
  L.push('  金额  标的额 / 本金 / 欠款 / 月薪');
  L.push('  时间  起算日、截止日，或「至今」');
  L.push('  期间  工作年限、入职离职日、伤残等级（1—10 级）、竞业限制月数');
  L.push('  地区  律师费、差旅、社保基数的地方标准');
  L.push('  程序  简易 / 普通、一审 / 二审、小额诉讼');
  L.push('');
  L.push('【几个现成的问法】');
  L.push('  100 万标的的买卖合同纠纷，一审受理费多少？走简易程序能省多少？');
  L.push('  申请保全 500 万，保函 2.5‰/年保 1 年，保全费加担保费一共多少？');
  L.push('  月薪 2 万、2019 年 3 月入职，月底被违法辞退，2N 能主张多少？');
  L.push('  本金 300 万、日万分之五，从 2025-01-01 拖到今天，违约金多少？会被调减吗？');
  L.push('');
  L.push('【再往下挖】');
  L.push('  完整说明  说「帮助」/「说明」，或看包内 HELP.md');
  L.push('  参数细节  npx tsx scripts/cli.ts --help=full');
  L.push('  查更新装新版  说「升包」（这是动作，不是唤醒词）');
  return L.join('\n');
}

/** 打印菜单到标准输出 */
export function printMenu(): void {
  console.log(buildMenu());
}

/**
 * Markdown 版菜单（供 SKILL.md 内嵌，AI 复述时直接用这份）。
 *
 * 为什么另出一版而不是把终端版塞进 md：终端版是空格对齐的等宽文本，
 * 塞进文档里在编辑器里看是一团；但 AI 复述到聊天窗口时，等宽块又比表格更整齐。
 * 两版**内容同源**（都从注册表遍历），check.ts 会比对二者与 SKILL.md 内嵌块，
 * 任何一边漂移都报错——这是横幅图防漂移用过的同一套路。
 */
export function buildMenuMarkdown(): string {
  const L: string[] = [];
  L.push('| 编号 | 计算器 | id | 用途 |');
  L.push('| --- | --- | --- | --- |');
  CATEGORIES.forEach((cat, ci) => {
    const list = ALL_CALCULATORS.filter((c) => c.category === cat.id);
    L.push(`| **${ci + 1} ${cat.name}** | ${list.length} 项 | | ${cat.desc} |`);
    list.forEach((c, i) => {
      L.push(`| ${ci + 1}-${i + 1} | ${c.name} | \`${c.id}\` | ${c.summary} |`);
    });
  });
  return L.join('\n');
}

/* 直接运行时自己打印（被 cli.ts 导入时不打印）
   `--md` 输出 Markdown 版（供 maint/tools/sync-menu.mjs 注入 SKILL.md） */
if (process.argv[1] && /menu\.ts$/.test(process.argv[1])) {
  if (process.argv.includes('--md')) {
    console.log(buildMenuMarkdown());
  } else {
    printMenu();
  }
}
