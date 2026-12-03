#!/usr/bin/env node
/**
 * 卡片横幅用的「事实导出器」
 * =============================
 * 输出：JSON（stdout），含版本号、计算器数量、分类数量、分类名。
 *
 * 用途：让 skill/scripts/make-assets.py（Python）能拿到**真源**里的数字，
 * 而不是把「44 个计算器」「7 大类」写死在图上。
 *
 * 为什么需要这么一个小东西：
 * 横幅图是位图，出错时不会报错——图上写着「44 个计算器」，实际已经有 45 个，
 * 没有任何机制会提示。等到有人拿这张图对外介绍，才发现自己宣传的是旧数字。
 * 所以数字必须**每次出图时从真源现取**，不能缓存、不能手写。
 *
 * 用法：npx tsx maint/tools/asset-meta.mjs
 */
import { VERSION } from '../../src/core/version';
import { ALL_CALCULATORS, CATEGORIES } from '../../src/core/calculators/index';

const meta = {
  version: VERSION,
  calcCount: ALL_CALCULATORS.length,
  categoryCount: CATEGORIES.length,
  categoryNames: CATEGORIES.map((c) => c.name),
};

process.stdout.write(JSON.stringify(meta, null, 2));
