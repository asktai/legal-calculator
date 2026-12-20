/**
 * 网址导航 —— 精选外部实用站点（24 条，2026-12-20 逐条联网核验可访问）。
 *
 * 设计取舍（就地写全）：
 * - 两种筛选维度并存：按「办事场景」（立案起诉 / 查法条与案例 / 开庭与举证 / 申请执行 /
 *   查企业主体 / 算钱与算期限 / 调解与法援，一条链接可归多个场景）＋ 按「资源分组」6 组；
 * - 每条只写「名称 + 一句用途 + 属性」，说清什么场景点它，不抄网站简介；
 * - 每组可挂「本站直达」计算器 id，外链与站内计算器同场景互相带路；
 * - 纯静态数据，无接口、无埋点；外链由组件统一加 target=_blank + noopener noreferrer。
 * - 只收经核验返回 200 的地址；核验失败的（如需 WAF 挑战或本机证书异常）宁缺毋滥不收录。
 */

export type NavTag = '官方' | '免费' | '工具';

/** 办事场景（按办案流程；与资源分组是两个维度，可叠加筛选） */
export type NavScene =
  | 'filing'    // 立案起诉
  | 'research'  // 查法条与案例
  | 'trial'     // 开庭与举证
  | 'enforce'   // 申请执行
  | 'entity'    // 查企业主体
  | 'compute'   // 算钱与算期限
  | 'mediation'; // 调解与法援

export const NAV_SCENES: { id: NavScene; label: string }[] = [
  { id: 'filing', label: '立案起诉' },
  { id: 'research', label: '查法条与案例' },
  { id: 'trial', label: '开庭与举证' },
  { id: 'enforce', label: '申请执行' },
  { id: 'entity', label: '查企业主体' },
  { id: 'compute', label: '算钱与算期限' },
  { id: 'mediation', label: '调解与法援' },
];

export interface NavLink {
  name: string;
  url: string;
  desc: string;
  tag: NavTag;
  /** 归属的办事场景（可多个，至少一个） */
  scenes: NavScene[];
}

export interface NavGroup {
  id: string;
  title: string;
  sub: string;
  glyph: string;
  links: NavLink[];
  /** 本站直达：同场景的计算器 id（点击进详情页测算） */
  calcIds?: string[];
}

/** 外链核验日期（改链接时同步更新） */
export const NAV_VERIFIED_AT = '2026-12-20';

export const SITE_NAV: NavGroup[] = [
  {
    id: 'law',
    title: '法源与法规',
    sub: '法律、司法解释与政策文件原文',
    glyph: '法',
    links: [
      {
        name: '国家法律法规数据库',
        url: 'https://flk.npc.gov.cn/',
        desc: '全国人大维护：法律、行政法规、地方性法规、司法解释原文与现行有效状态。',
        tag: '官方',
        scenes: ['research', 'filing'],
      },
      {
        name: '最高人民法院',
        url: 'https://www.court.gov.cn/',
        desc: '司法解释、指导性案例、司法政策与法院工作动态。',
        tag: '官方',
        scenes: ['research', 'filing'],
      },
      {
        name: '最高人民检察院',
        url: 'https://www.spp.gov.cn/',
        desc: '检察解释、刑事政策、典型案例与检察工作动态。',
        tag: '官方',
        scenes: ['research'],
      },
      {
        name: '司法部',
        url: 'https://www.moj.gov.cn/',
        desc: '律师、公证、司法鉴定、法律援助与行政复议政策。',
        tag: '官方',
        scenes: ['mediation', 'research'],
      },
      {
        name: '中国政府网',
        url: 'https://www.gov.cn/',
        desc: '国务院文件、行政法规、政策解读与政务服务入口。',
        tag: '官方',
        scenes: ['research'],
      },
    ],
  },
  {
    id: 'cases',
    title: '案例与裁判',
    sub: '裁判文书、入库案例与庭审公开',
    glyph: '案',
    links: [
      {
        name: '中国裁判文书网',
        url: 'https://wenshu.court.gov.cn/',
        desc: '全国法院生效裁判文书公开查询，看本地同类案口径。',
        tag: '官方',
        scenes: ['research', 'trial', 'entity'],
      },
      {
        name: '人民法院案例库',
        url: 'https://rmfyalk.court.gov.cn/',
        desc: '最高法入库参考案例与指导性案例，找裁判要旨与思路。',
        tag: '官方',
        scenes: ['research', 'trial'],
      },
      {
        name: '中国庭审公开网',
        url: 'https://tingshen.court.gov.cn/',
        desc: '全国法院庭审直播与视频回放，看真实庭审攻防。',
        tag: '官方',
        scenes: ['trial'],
      },
    ],
  },
  {
    id: 'filing',
    title: '立案与诉讼服务',
    sub: '在线立案、调解、法援与智能咨询',
    glyph: '诉',
    calcIds: ['civil-fee', 'limitation-period'],
    links: [
      {
        name: '人民法院在线服务',
        url: 'https://zxfw.court.gov.cn/',
        desc: '全国统一在线立案、调解、执行、缴费等诉讼服务平台。',
        tag: '官方',
        scenes: ['filing', 'trial', 'enforce', 'mediation'],
      },
      {
        name: '中国法律服务网（12348）',
        url: 'https://www.12348.gov.cn/',
        desc: '公共法律服务：找律师、法律援助、公证、调解、司法鉴定。',
        tag: '官方',
        scenes: ['mediation', 'filing'],
      },
      {
        name: '12348 智能法律咨询',
        url: 'https://ai.12348.gov.cn/pc/',
        desc: '司法部智能法律问答，24 小时自动应答并生成法律意见书。',
        tag: '官方',
        scenes: ['mediation', 'filing'],
      },
      {
        name: '人民法院调解平台',
        url: 'https://tiaojie.court.gov.cn/',
        desc: '在线申请调解、音视频调解与调解协议司法确认。',
        tag: '官方',
        scenes: ['mediation'],
      },
    ],
  },
  {
    id: 'enforce',
    title: '执行、资产与主体',
    sub: '执行信息、司法拍卖与机构核查',
    glyph: '执',
    calcIds: ['delay-interest', 'execution-apply'],
    links: [
      {
        name: '中国执行信息公开网',
        url: 'https://zxgk.court.gov.cn/',
        desc: '被执行人、失信名单、限制消费令与执行案件信息查询。',
        tag: '官方',
        scenes: ['enforce', 'entity'],
      },
      {
        name: '全国组织机构统一社会信用代码公示查询',
        url: 'https://www.cods.org.cn/',
        desc: '机构统一社会信用代码公示与核验。',
        tag: '官方',
        scenes: ['entity'],
      },
      {
        name: '人民法院诉讼资产网',
        url: 'https://www.rmfysszc.gov.cn/',
        desc: '法院司法拍卖公告与涉诉资产处置信息。',
        tag: '官方',
        scenes: ['enforce'],
      },
      {
        name: '国家市场监督管理总局',
        url: 'https://www.samr.gov.cn/',
        desc: '企业登记注册、反垄断、广告与市场监管法规。',
        tag: '官方',
        scenes: ['entity'],
      },
    ],
  },
  {
    id: 'tools',
    title: '办案计算与法律工具',
    sub: '外部法律计算器与法律人导航',
    glyph: '算',
    calcIds: ['litigation-total', 'lpr-interest', 'work-injury', 'personal-income-tax', 'case-cost'],
    links: [
      {
        name: '大律师网·办案工具箱',
        url: 'https://www.maxlaw.cn/tools',
        desc: '交通/人身损害赔偿、律师费、诉讼费、利息、工伤、天数等计算器。',
        tag: '工具',
        scenes: ['compute'],
      },
      {
        name: '法律家',
        url: 'http://www.fae.cn/',
        desc: '法律工具与法律人才查询：诉讼费用、机构信息、司法鉴定等。',
        tag: '工具',
        scenes: ['compute', 'entity'],
      },
      {
        name: '法之易·法律人导航',
        url: 'https://www.fazhiyi.com/',
        desc: '律师常用网站与计算工具导航，按审判实体、程序与通用工具分类。',
        tag: '工具',
        scenes: ['compute', 'research'],
      },
    ],
  },
  {
    id: 'general',
    title: '通用计算与公开数据',
    sub: '利率、税率、统计与科学计算',
    glyph: '数',
    calcIds: ['lpr-interest', 'stamp-duty', 'personal-income-tax', 'travel-allowance'],
    links: [
      {
        name: '中国人民银行',
        url: 'http://www.pbc.gov.cn/',
        desc: 'LPR 贷款市场报价利率公告与货币政策文件。',
        tag: '官方',
        scenes: ['compute'],
      },
      {
        name: '中国货币网',
        url: 'https://www.chinamoney.com.cn/',
        desc: '每月 20 日 LPR 公布、Shibor 利率与汇率行情。',
        tag: '官方',
        scenes: ['compute'],
      },
      {
        name: '国家税务总局',
        url: 'https://www.chinatax.gov.cn/',
        desc: '税收政策、办税指南与个税、印花税最新口径。',
        tag: '官方',
        scenes: ['compute'],
      },
      {
        name: '国家统计局',
        url: 'https://www.stats.gov.cn/',
        desc: '平均工资、居民收支等统计数据（赔偿与时效测算常用）。',
        tag: '官方',
        scenes: ['compute'],
      },
      {
        name: 'Wolfram|Alpha',
        url: 'https://www.wolframalpha.com/',
        desc: '科学计算、单位换算与公式求解（英文界面）。',
        tag: '免费',
        scenes: ['compute'],
      },
    ],
  },
];

/** 全部外链条数（首页/说明引用，避免两处手写数字） */
export const NAV_LINK_COUNT = SITE_NAV.reduce((n, g) => n + g.links.length, 0);

/** 每个场景命中的站点总数（按归属数据静态统计，不随搜索/分组变化） */
function sceneLinkCount(id: NavScene): number {
  return SITE_NAV.reduce((n, g) => n + g.links.filter((l) => l.scenes.includes(id)).length, 0);
}

/**
 * 场景筛选按钮的展示顺序：按命中条数从多到少（同数保持 NAV_SCENES 的办案流程原序）。
 * 条数固定，按钮位置不随搜索/分组跳动。
 */
export const NAV_SCENES_BY_COUNT: { id: NavScene; label: string }[] = [...NAV_SCENES].sort(
  (a, b) => sceneLinkCount(b.id) - sceneLinkCount(a.id),
);
