/**
 * 构建侧适配 · 通用扁平包
 *
 * 包形态：SKILL.md 在包根，最小 compat frontmatter（name 为 ASCII 技术标识，
 * 展示名顶层与 metadata 双写），WorkBuddy / 豆包 / 千问都能装。
 * 对外文件：release/<base>.zip，以及下载页 -通用版.zip 按钮。
 */
const SHORT_DESC =
  '45 个法律计算器：诉讼费、律师费、保全费与担保费、利息违约金、劳动争议、税务与法务成本，可汇总为可导出报告。';
const REQUIRED_META_KEYS = ['display_name', 'display_description', 'icon'];
const FORBIDDEN_TOP_KEYS = ['slug', 'banner', 'tags', 'allowed-tools'];

/** 生成平台通用的最小 frontmatter；正文与其余文件逐字节不变 */
function compatSkillMd(raw, ctx) {
  if (!raw.startsWith('---')) throw new Error('SKILL.md 未以 frontmatter 开头');
  const end = raw.indexOf('\n---', 3);
  if (end < 0) throw new Error('SKILL.md frontmatter 未闭合');
  const fm = raw.slice(3, end);
  const body = raw.slice(end + 4).replace(/^\n+/, '');
  const get = (k) => (fm.match(new RegExp(`^${k}:\\s*(.+)$`, 'm')) ?? [])[1]?.trim() ?? '';
  const desc = get('description');
  const license = get('license');
  if (!desc) throw new Error('SKILL.md frontmatter 缺少 description（平台必填）');
  const displayName = get('display_name') || ctx.product;
  const head = [
    '---',
    `name: ${ctx.slug}`,
    `display_name: ${displayName}`,
    `description: ${desc}`,
    `version: "${ctx.version}"`,
    ...(license ? [`license: ${license}`] : []),
    'metadata:',
    `  display_name: ${displayName}`,
    `  display_description: ${SHORT_DESC}`,
    `  version: "${ctx.version}"`,
    `  author: ${get('author') || ''}`,
    '  icon: ./assets/icon.png',
    '---',
  ].join('\n');
  return `${head}\n\n${body}`;
}

export default {
  id: 'universal',
  label: '通用扁平包（.zip / -通用版.zip）',
  layout: 'flat',

  frontmatterOf(raw, ctx) {
    return compatSkillMd(raw, ctx);
  },

  verify(md, ctx) {
    const fm = md.slice(0, md.indexOf('\n---', 3));
    const name = (fm.match(/^name:\s*(.+)$/m) ?? [])[1]?.trim();
    if (name !== ctx.slug) throw new Error(`通用包 name=${name}，应为 ${ctx.slug}`);
    for (const k of REQUIRED_META_KEYS) {
      if (!new RegExp(`^\\s+${k}:\\s*\\S`, 'm').test(fm)) throw new Error(`通用包 metadata 缺 ${k}（豆包必填）`);
    }
    const top = (fm.match(/^display_name:\s*(.+)$/m) ?? [])[1]?.trim() ?? '';
    const meta = (fm.match(/^\s+display_name:\s*(.+)$/m) ?? [])[1]?.trim() ?? '';
    if (!top) throw new Error('通用包缺顶层 display_name：WorkBuddy 面板会显示英文标识');
    if (!/[\u4e00-\u9fa5]/.test(top)) throw new Error(`通用包 display_name「${top}」不含中文`);
    if (meta && meta !== top) throw new Error(`通用包顶层与 metadata 的 display_name 不一致：「${top}」vs「${meta}」`);
    const bad = FORBIDDEN_TOP_KEYS.filter((k) => new RegExp(`^${k}:`, 'm').test(fm));
    if (bad.length) throw new Error(`通用包 frontmatter 仍有顶层扩展键：${bad.join('、')}`);
    return { name, displayName: top };
  },
};
