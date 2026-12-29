/**
 * 构建侧适配 · WorkBuddy 原生目录包
 *
 * 包形态：顶层 <SLUG>/ 套住 skill/，SKILL.md 保留真源完整 frontmatter
 * （display_name / slug / tags / icon / banner / allowed-tools 原样保留）。
 * 对外文件：release/<base>.skill，以及下载页 .skill 与 .zip 两个按钮。
 */
export default {
  id: 'workbuddy',
  label: 'WorkBuddy 原生技能包（.skill）',
  layout: 'dir',

  frontmatterOf(raw) {
    if (!raw.startsWith('---')) throw new Error('SKILL.md 未以 frontmatter 开头');
    return raw;
  },

  verify(md, ctx) {
    const end = md.indexOf('\n---', 3);
    if (end < 0) throw new Error('SKILL.md frontmatter 未闭合');
    const fm = md.slice(0, end);
    const name = (fm.match(/^name:\s*(.+)$/m) ?? [])[1]?.trim();
    if (name !== ctx.slug) throw new Error(`workbuddy 包 name=${name}，应为 ${ctx.slug}`);
    if (!/^display_name:\s*(.+)$/m.test(fm)) throw new Error('workbuddy 包缺 display_name');
    return { name };
  },
};
