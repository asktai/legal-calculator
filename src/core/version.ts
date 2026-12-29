/**
 * 版本信息（单一来源）
 *
 * **两个版本号，各自升版（2026-12-19 起）**：
 *   - `VERSION` / `RELEASE_DATE` —— **技能包（技能内核）版本**。
 *     技能 CLI、技能包文档（SKILL.md / VERSION.md / LICENSE.md / CARD.md）、
 *     package.json 的 version、测算单落款（costSheet）都读它。
 *   - `WEB_VERSION` —— **网页版（界面）版本**。
 *     网页界面的三处——首页页脚（HomePage）、关于 tab（MobileLanding）、侧栏（Sidebar）——读它。
 *
 * 网页版是基于技能内核的界面层：内核换代时网页版可以跟着出，但不是必须；
 * 改网页界面时也只升网页版版本，不动技能包版本号。不要再把两者锚在一起。
 *
 * 修改版本号时同步更新：
 *   1. package.json 的 version（技能版本）
 *   2. skill/SKILL.md 的 frontmatter version
 *   3. skill/VERSION.md 的 版本沿革 表
 *   4. skill/LICENSE.md 头部的版本行
 */
export const VERSION = '1.18.4';

/** 发布日期（YYYY-MM-DD） */
export const RELEASE_DATE = '2026-12-24';

/**
 * 网页版（界面）版本号 —— 独立于技能包版本。
 * 现状保留：与技能包同值起步，之后各自 bump。
 * 2026-12-21：不再分随身版（分享口径二选一、云环境统一），改结构升主位 → 3.0.0。
 * 2026-12-22：案件标的额卡片加折叠/展开按钮（状态记 localStorage），加功能升次位 → 3.1.0。
 * 2026-12-22：非财产案件「涉及财产争议金额」并入标的额双向同步；卡片整体缩小、折叠态藏说明行，加功能升次位 → 3.2.0。
 * 2026-12-22：「算」首页拿掉登录卡片（用户要求首页不露出登录入口），功能调整升次位 → 3.3.0。
 * 2026-12-22：教程页重写为手把手主线＋六 tab 速查，删技能安装说明，改结构升次位 → 3.4.0。
 * 2026-12-23：关于页把下载双码并入分享卡，去掉「下载本网页」独立标题，界面调整升次位 → 3.5.0。
 * 2026-12-23：关于页分享卡内追加 WorkBuddy 邀请注册推广（二维码＋邀请链接＋复制链接），加功能升次位 → 3.6.0。
 * 2026-12-23：推广块底色与边框统一为分享卡配色（浅粉底＋玫红细边），视觉修正升修订位 → 3.6.1。
 * 2026-12-24：1:1 复刻底部分享弹层（8 行分享／3 种分享图／5 种导出）＋独立「享 · 分享」页＋二维码码卡＋微信指引，加功能升次位 → 3.7.0。
 * 2026-12-26：站长共享 API 池接入（问AI 渠道 自有 API ＞ 站长池 ＞ 平台免费）＋隐藏管理页（?admin=pool），加功能升次位 → 3.8.0。
 * 2026-12-26：单文件精简——站内三枚二维码由内联 PNG base64 改为运行时现生成 SVG，升修订位 → 3.8.1。
 * 2026-12-28：下载页与关于页分享卡照知薇技能精灵 1:1 复刻结构（色与文案用本站自己的），关于页补
 *   主站＋备用站双码、复制二维码、存长图卡片、海报+二维码、分享文案弹层，加功能升次位 → 3.9.0。
 * 2026-12-29：「算」页排布调整——案件标的额提到第一顺序、一键测算第二顺序（两张首屏卡置于最顶，品牌/搜索/分类树后移），升次位 → 3.10.0。
 */
export const WEB_VERSION = '3.10.0';

/** 版本状态：Stable / Beta / RC / Draft */
export const RELEASE_CHANNEL = 'Stable';

/** 兼容的最低技能运行时版本 */
export const MIN_RUNTIME = '1.0.0';

/** 许可类型标识（完整条款见 skill/LICENSE.md） */
export const LICENSE = '专有许可';

/** 一句话许可摘要 */
export const LICENSE_SUMMARY = '专有作品、非开源；个人自用授权，商业使用须事先取得作者书面授权';

/** 作者 / 版权主体 */
export const AUTHOR = '胡皓';

/** 产品全称 */
export const PRODUCT_NAME = '法律计算器大全';

/**
 * 技能标识（技术名）：包内顶层目录、四段式包名第三段、各平台 frontmatter 的 `name`。
 *
 * 2026-12-03 起统一为 `legal-calculator-suite`：平台把 `name` 当全局唯一的技能身份，
 * 同名再传会被 `17416` 拒绝，而 zip 上传只能新建、不能覆盖。旧的 `legal-calculator`
 * 在技能库里已被占位，`legal-calculator-suite` 经实测可在千问安装，故全线改用它。
 * 中文名见 PRODUCT_NAME，只作展示与文件名的第一段。
 */
export const SLUG = 'legal-calculator-suite';

/** 中文显示名（技能卡片用） */
export const DISPLAY_NAME = '法律计算器大全 · 一站式诉讼测算';

/** 卡片一句话简介 */
export const CARD_TAGLINE = '45 个计算器 · 7 大类 · 输入参数即出结果，可导出 MD/Excel/Word/HTML';

/** 单行版本串，供 --version 输出 */
export const VERSION_LINE = `${PRODUCT_NAME} V${VERSION}（${RELEASE_DATE}，${RELEASE_CHANNEL}）· ${LICENSE}`;
