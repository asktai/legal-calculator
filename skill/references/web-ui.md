# 网页版：功能模块与界面设计

> 面向维护者与想了解界面的人，按需加载；使用者只要用计算器，不必读本文件。
> 网页版是技能内核之上的界面层：计算口径全部来自 `src/core/`（与技能包 `lib/` 同一份源码），
> 界面只负责「填、看、导出、分享」。网页版版本号（`WEB_VERSION`）与技能内核版本号（`VERSION`）各自独立升版。

---

## 一、三套产物与入口

| 产物 | 命令 | 输出 | 用途 |
| --- | --- | --- | --- |
| 主站 | `npm run build` | `dist/` | 主入口：H5 顶栏 + 单视图 + 底部 tab（宽屏底栏转左侧竖栏），功能最全；2026-12-21 起即手机 / 微信入口，不再另分随身版 |
| 移动端（本地构建） | `npm run build:mobile` | `dist-mobile/` | 手机专版构建能力（`mobile.html`）：**与主站同一个 App**，只差 HTML 标题；不再单独对外部署（原随身版应用已下线） |
| 单文件版 | `npm run build:single` | `dist-single/index.html` | 一个 HTML 自带 JS/CSS/数据，双击即用；随四件套的 `.html` 发布 |

三套共用**同一个 `App` 与同一批组件**（2.0.0 起主站/移动端合一，`mobile.tsx` 直接渲染 `App`，不再有独立 `MobileLanding`）；共用 `src/core/` 引擎；界面框架用 Preact 兼容层（`vite.config.ts` 的 alias），不是 React 直连。2026-12-21 起云环境也统一（不再按构建变体隔离）。

### 主站页面地图（`src/App.tsx`）

| 路由 | 页面 | 内容 |
| --- | --- | --- |
| `__calc__` 算（默认） | `HomeTopCards` + `HomeHub` + `HomePage` + `DesktopCalc` | **3.10.0 起最顶两张首屏卡**：① 案件标的额工具条 → ② 一键测算卡片（`HomeTopCards` 放在 `HomeHub` 之前；原先分别在 HomePage 首部与「查一下」之后）。下方接首屏 `HomeHub`（2.0.1 起按旧版侧栏那一屏复刻）：品牌印章「法」+ 名称 + 工具数 + 版本胶囊 → WorkBuddy 登录条与云同步提示 → 搜索框（输入即出匹配计算器）→ 报告中心高亮入口（带条数）→ 7 大类折叠计算器树（默认只展开第一组，点名称直接进详情）；再下方接关于、查一下、选择分类、汇报与导出、声明、下载（双码）、分享本技能、7 大类可折叠速算列表（DesktopCalc）、页尾 |
| `__ai__` 问AI | `AiAskPanel`（独立页） | 大白话提问 → 流式回答 + 计划卡片（选计算器、预填校验过的参数）；渠道优先：用户自己的 API ＞ 站长共享 API 池（配置了地址才启用，不占平台次数；不可用静默回退）＞ 平台免费通道（每日 3 次，用完/不可用时提示并可展开「我的 API」配置自己的 OpenAI 兼容接口） |
| `__search__` 查 | `DesktopSearch` | 搜索 + 分类筛选的计算器索引，点开即算 |
| `__nav__` 导航 | `SiteNav` | 6 组 24 个外部实用站点（官方法源 / 案例 / 立案诉讼服务 / 执行主体 / 办案计算工具 / 通用计算数据）；搜索 + 按场景筛选（上排：立案起诉 / 查法条与案例 / 开庭与举证 / 申请执行 / 查企业主体 / 算钱与算期限 / 调解与法援，带条数，一条可归多场景；场景按钮按命中条数从多到少排，同数按流程原序，条数固定不随搜索变）+ 按分组筛选（下排，在所选场景内收窄，0 条分组置灰禁用，可叠加）；每条带「官方 / 工具 / 免费」标签与域名；每组可挂「本站直达」计算器 chip；外链新窗口打开 |
| `__teach__` 教程 | `DesktopTeach` | 五步入门、装法三步、微信内需切浏览器的提示 |
| `__about__` 关于 | `DesktopAbout` ＋ `AboutShare` | 声明 → 分享本作品（**3.9.0 起**照知薇技能精灵关于页横卡 1:1 复刻结构、色与文案用本站自己的：WorkBuddy 邀请条 → 技能包信息行 → 提示语 → 两张横排 QR 卡（网页版／技能包各含主站＋备用站两枚码，每行 打开／复制链接／复制二维码）→ 分享范围（技能版／网页版）与记录 → 上排 3 主键（做分享图／分享文案／技能包 zip）→ 下排 4 快捷（复制文本／复制分享链接／存长图卡片 9:16／海报+二维码 1:1）→ 两段说明；「做分享图」弹层并入原一键打包与二维码卡）→ 更多作品（占位，链接待补）→ 双版本号与许可（2.0.2 起按主次位序重排） |
| `__report__` 报告 | `ReportBuilder` | 报告中心：多选、排序、标题/结论备注、实时预览、多格式导出 |
| `__share__` 享·分享 | `SharePage`（独立页；底部分享弹层 `ShareSheet` 由顶栏「享 分享」唤起） | 三步卡片：分享图＋文案、网页版扫码即开、导出与归档（MD / CSV / JSON / HTML / 打印 PDF） |
| `__pool-admin__` 站长池管理台 | `PoolAdmin`（隐藏页：地址带 `?admin=pool` 或 `#pool-admin` 才进入，不在导航露出） | 口令登录 → 总开关与「一键全部关闭」、多厂商 × 多把 Key 池（换 API / 换 Key / 连通测试）、分时段、分次数（每 IP 每日 / 全站每日）、分地区（34 省白名单）、今日用量；接口在 `server/pool`（不进任何交付包） |
| `<calcId>` 计算器 | `CalcPage` | 单算 / 多方案比对切换、动态表单、结果、法律依据折叠、加入报告、分享测算单 |

固定层（`src/App.tsx` 的 H5 壳）：顶栏 `.topbar`（2.0.1 起简化为小印章「法」+ 名称 + 四主题把手；版本胶囊与登录位移到「算」页首屏 `HomeHub`）；底部 `.tabbar` 6 列——5 个主 tab「算 / 报告（带条数徽标）/ 问AI / 查 / 导航」+「更多」浮层（教程、关于），点浮层项自动收起（2.0.3 起按主次位序把报告提到第二位）；tab 图标 21px 加粗、文字 12px 加粗、未选中用 `--text-2`、项间细分隔线、选中态金色短线＋浅色胶囊底，底栏 64px；宽屏 ≥900px 时底栏整条移到左侧变竖栏、顶栏横跨、内容居中；切 tab 只换单视图，问AI 面板实例与会话不丢。计算器详情页归「算」高亮，教程/关于归「更多」高亮。右下角两个悬浮球（问AI / 报告）与手机汉堡抽屉已取消。toast 与分享/二维码弹层（`.share-toast`、`.share-modal`）保留。

### 移动端页面地图（本地构建）

与主站**同一套页面地图**（上表）。2.0.0 起 `mobile.tsx` 直接渲染 `App`，不再维护独立的 `MobileLanding.tsx` 双份界面；2026-12-21 起云环境也统一，`mobile.tsx` 入口只差 HTML 标题。原移动端专属的 `.ml-*` 样式（`mobile.css`）不再挂载；该构建不再单独对外部署（原随身版应用已下线）。

---

## 二、功能模块清单

| 模块 | 主要源码 | 职责与要点 |
| --- | --- | --- |
| 计算引擎 | `core/calculators/*`、`core/types.ts`、`core/format.ts`、`core/progressive.ts`、`core/dateUtils.ts` | 45 个计算器 / 7 大类（诉讼费用、利息与违约金、劳动争议、时效与期限、税务、差旅费用、法务成本）；纯函数、按字段定义动态出表单；网页 / CLI / 技能包共用 |
| 案件标的额共用 | `components/AmountBar.tsx`、`isCaseAmount` 字段 | 顶部常驻工具条，填一次同步到全部带标的额字段的计算器；持久化键 `legal-calculator.shared-amount` |
| 一键测算 | `components/QuickCalcCard.tsx`、`core/quickCalc.ts`、`core/costSheet.ts` | 四套场景模板（普通财产纠纷 / 劳动争议 / 交通事故 / 买卖合同·借贷）；标的额与管辖地必填；细项可手动改金额（键 `legal-calculator.line-overrides`，与独立计算器双向同步）；分享条出四规格分享图 / A4 单页 PDF，或一键加入报告 |
| 独立计算器 | `components/CalcPage.tsx`、`CalcForm.tsx`、`ResultView.tsx` | 动态表单、必填校验、主参数红字加粗、快捷档位；结果先合计后明细；法律依据默认折叠（显示偏好键 `legal-calculator.show-basis`，与「是否写进报告」互不牵连）；加入报告 |
| 多方案比对 | `core/compare.ts`、`CalcPage.tsx` 对比模式 | 同一计算器下并列多套方案：共用参数只填一次，方案可增删/复制；对比表标最低/最高，单列最大差额；可整组加入报告；带 `compare` 载荷的分享链接打开即还原并直接进比对模式 |
| 报告中心 | `components/ReportBuilder.tsx`、`core/report.ts`、`core/reportFormats.ts`、`core/xlsxLite.ts` | 勾选项目、上下排序、可编辑报告标题与结论备注、实时预览；7 种导出（Markdown / Word `.doc` / Excel `.xlsx` / HTML / PDF（打印另存）/ 纯文本 / PNG 长图）可多选批量，导出后自动做结构校验 |
| 分享测算单 | `components/ShareBar.tsx`、`components/ShareModals.tsx`、`core/share.ts`、`core/shareKit.ts` | 学知薇分享模块：一键打包（系统分享图＋文案＋链接，不支持时复制文案并下载图）、复制文本、分享图（四规格：方图 1:1 / 竖图 3:4 / 长图 9:16 / A4 单，随当前主题配色，可下载 PNG 或 A4 PDF）、下载 PDF（自写单页真 PDF）、发送链接（压缩链接）、二维码卡（独立一码一卡带标题/域名/落款，纯白底黑码、静区 ≥4 模块）、打印 A4；落款统一「网页版 V· 技能内核 V · 测算日期 ·（署名）」＋免责声明；可选本机署名（键 `legal-calculator.share-signer`，不进链接）；右上「记录」看本机分享历史（最多 12 条，可复制链接/删/清空） |
| 分享本技能 | `components/SkillShare.tsx`、`core/skillPromo.ts` | 三处下载区下方各一个推广位；先选分享范围（技能版 / 网页版，二选一，链接、二维码、分享图、文案排序跟着变；2026-12-21 起不再分随身版，网页版即手机入口）；4 个出口：一键打包、推广文案（卖点 + 两个链接，主推项排第一）、推广图（四规格分享图 + A4 PDF）、二维码卡（当前范围）；右上「记录」看本机分享历史 |
| 问AI | `components/AiAskPanel.tsx`、`core/aiAsk.ts`、`core/apiPool.ts`、`core/aiFiles.ts`、`core/aiVoice.ts`、`cloud/client.ts`（`cloud.llm`） | 大白话提问 → 选计算器、抽参数、答法律计算问题。**渠道优先级（3.8.0 起）**：用户自己的 API ＞ 站长共享 API 池（`apiPool.ts` 连 `server/pool`；可用时不占平台次数，任何原因不可用——关闭/时段/地区/次数/连不上——静默回退）＞ 平台免费通道（走应用云服务大模型，匿名可用，本机每日限 3 次，防刷计入 `legal-calculator.ai-quota`；计数在 `askAi` 真正走平台分支时扣）；用完、账号额度受限或校验不通过时，就地提示并展开「我的 API」配置面板（Base URL / API Key / 模型名 / 转写模型，OpenAI 兼容，存本机 `legal-calculator.ai-api`，不占免费次数）；模型输出按字段表白名单校验，精确数字只由计算器引擎算；会话存 sessionStorage（键 `legal-calculator.ai-chat`）。**输入方式**：打字；📷 拍照（`capture=environment` 手机调相机）；🖼 本地图片或文件；拖拽文件到面板；输入框粘贴截图；🎤 浏览器语音识别（Web Speech，边说边进输入框可改再发）；配了 API 后出现 ⏺ 录音（MediaRecorder 录音 → `POST {baseUrl}/audio/transcriptions`，默认模型 whisper-1，可填「转写模型」）。**附件**每次最多 5 个（图片与文件合计）：图片 canvas 压到长边 1280px JPEG（白底）+ 160px 缩略图随消息存；文本文件（.txt/.md/.csv/.json/.log）与 PDF 各读前 2000 字；PDF 用自写轻量提取器（DecompressionStream 解 FlateDecode + ASCII85、合并 ToUnicode CMap、按 /Length 精确切流、扫全部字符串）在本机提字，扫描件/加密 PDF 读不出时提示改拍照/截图；图片以 OpenAI 兼容 `image_url` 多模态内容发给 AI，免费通道自动挑 `supportsImages` 的模型（无看图模型报 `AI_NO_VISION` 提示配视觉 API），附件文字拼进用户消息；附件只存本机、不上传本站 |
| 网址导航 | `components/SiteNav.tsx`、`core/siteNav.ts` | 6 组 24 条外部实用站点（2026-12-20 逐条联网核验返回 200 才收；核验不通的宁缺毋滥）：法源与法规、案例与裁判、立案与诉讼服务、执行、资产与主体、办案计算与法律工具、通用计算与公开数据；每条含名称 / 网址 / 一句用途 / 属性标签（官方 / 工具 / 免费）/ 办案场景标签 `scenes`（`NAV_SCENES` 7 个场景，可多个）；搜索 + 按场景筛选（上排，chip 带条数；按钮按命中条数从多到少排 `NAV_SCENES_BY_COUNT`，同数按流程原序，条数固定不随搜索变）+ 按分组筛选（下排，按所选场景计数，0 条置灰，切换场景自动退回「全部分组」）；外链一律 `target="_blank" rel="noopener noreferrer"`，不埋点；每组可挂「本站直达」计算器 id，点开进详情页（移动端切回「算」并展开） |
| 登录与云同步 | `components/AuthBar.tsx`、`cloud/api.ts`、`cloud/client.ts`、`cloud/config.ts` | WorkBuddy 登录后报告按账号保存（数据库 RLS 隔离，前端不传 owner_id）；未登录照常计算，报告仅本次会话；2026-12-21 起所有入口统一连同一套云环境（不再按构建变体隔离），报告按同一账号互通；登录条收进顶栏右侧，隐藏长同步文案只留按钮与用户名 |
| 下载与二维码 | `assets/qrDataUrl.ts`、下载区、`AboutShare`、`SkillShare` | 网页版／技能包各「主站＋备用站」两枚二维码（**3.9.0 起**加 `QR_TOOL_BACKUP`／`QR_SKILL_BACKUP`）、主站/备用站链接、技能下载落地页；**3.8.1 起**站内二维码（含 WorkBuddy 邀请）由 `qrDataUrl.ts` 运行时用包内 `qrcode` 同步生成 SVG data URL（不再内联 PNG base64）；推广位物料由 `skillPromo.ts` 现拼 |
| 四主题 | `components/ThemeSwitcher.tsx`、`index.css` | 知薇色卡系（v2.2.0）：纸金（默认）/ 青花 / 竹影 / 夜金；四套取自形象物知薇自己的推广色卡（references/14 色轴），有出处合人设；把手从右侧竖排改为顶栏胶囊，选择写入 `lc-theme`，首屏内联脚本先还原防闪白；键名沿用旧值，老用户无需清缓存 |

### 分享链接的数据约定（`core/share.ts`）

- 链接查询参数 `s` 只放**输入**（一键测算模板 id + 字段 / 计算器 id + 参数，可选 `compare`），不放结果；打开时用当前规则重算。
- 载荷先序列化再 `deflate-raw` 压缩（`CompressionStream`）转 base64url，加 `z.` 前缀；压不短则退回明文；旧明文链接照常可读。
- 入口渲染前 `initSharePayload()` 异步解压并读完即清地址栏参数，路由与参数由启动快照一次定好；无数据链接照常打开默认页。
- 移动端没有多方案比对界面，带 `compare` 的链接按首个方案单算兜底。

### 本地存储键一览

| 键 | 存什么 |
| --- | --- |
| `lc-theme` | 主题（teal 不写 `data-theme`；violet / crimson / gold 写入） |
| `legal-calculator.shared-amount` | 全站共用的案件标的额 |
| `legal-calculator.line-overrides` | 一键测算细项手工金额（按计算器 id） |
| `legal-calculator.show-basis` | 结果页是否显示法律依据（显示偏好） |
| `legal-calculator.share-signer` | 分享署名（律所 / 团队 / 经办人） |
| `legal-calculator.share-history` | 本机分享历史（最多 12 条：时间 / 方式 / 主题 / 链接） |
| `legal-calculator.ai-quota` | 问AI 免费通道当日已用次数（跨日自动清零） |
| `legal-calculator.ai-api` | 用户自己的 API 配置（接口地址 / API Key / 模型名；只存本机，不上传） |
| `legal-calculator.ai-chat`（sessionStorage） | 问AI 本次会话对话记录（关标签页即清） |
| `legal-calculator.pool-endpoint` | 站长共享 API 池服务地址（本机覆盖用；正式地址写 `src/core/apiPool.ts` 的 `POOL_API_BASE`，调试也可用地址栏 `?pool=` 仅本次生效） |
| `legal-calculator.pool-admin-token`（sessionStorage） | 隐藏管理页登录令牌（12 小时；关标签页即失效） |
| `legal-calculator.mobile-report` | 移动端报告清单（key 沿用历史命名，数据随云环境统一已并入主站账号） |

---

## 三、界面设计

### 1. 布局与栅格

- **统一 H5 壳**：`.app-shell` 三行网格（顶栏 56px / 单视图 1fr / 底栏 64px+安全区，2.0.3 起加高），`height:100dvh`；顶栏 `.topbar` 放小印章「法」+ 名称 + 主题胶囊（2.0.1 起版本胶囊与登录条下移首屏）；「算」页首屏 `.hub` 白卡片：46px 金渐变方章 + 大标题 + 工具数与版本胶囊 → 登录条（主色实底按钮）→ 搜索框 → 报告中心柔红卡 → 7 大类折叠树（`.hub-group-head` / `.hub-item`，点项进计算器详情），类名统一 `.hub-*` 不与侧栏 `.nav-*` 冲突；底栏 `.tabbar` 6 列等分、64px 高、项间细分隔线，5 主 tab（算 / 报告 / 问AI / 查 / 导航）+「更多」（贴底向上浮层），带条数徽标；图标 21px 加粗、文字 12px，选中项金色短线 + 浅底胶囊；宽屏 ≥900px 时整体切两列网格：顶栏横跨，底栏变左侧 215px 竖栏（图标+文字横排，52px 行高，选中左侧金线 + 浅底），内容 `.main-inner` 居中 max-width 920px。分享条、推广位等强调块用 `--rose-*` 柔红系，与金青主色不打架。
- **断点**：H5 壳只有 900px 一个断点（手机底栏 / 桌面竖栏）；页面内部网格仍保留 1000 / 860 / 720 三档逐级折单列。
- **移动端**：2.0.0 起不再有独立竖屏布局与 `mobile.css`，与主站同构；`mobile.html` 只换标题与 `theme-color`，该本地构建不再单独对外部署。

### 2. 视觉体系（四主题 CSS 变量）

- **变量分层**：基底 8（`--bg` / `--surface` / `--border` / `--text*`）＋主色 6（`--primary` 底色 / `--primary-ink` 文字 / `--on-primary` 底上字 / `--primary-soft` 浅底）＋品牌 10（`--brand-1…3` 渐变、`--brand-light/deep/wash/unit/ink`）＋语义状态 11（danger / success / warn / rose-*），另加 `--gold`（选中金线 / 报告中心点缀，取主题主色）、圆角（12 / 9）、三档阴影。
- **四主题（v2.2.0 知薇色卡）**：四套配色全部取自形象物「知薇」自己的推广色卡（`references/14` 色轴），有出处合人设，不套通用公式；键名沿用旧值不改，老用户 `lc-theme` 继续有效。写在 `index.css` 末尾统一覆盖旧变量。
  | 主题 | 键值 | 底 | 主色 | 出处 |
  | --- | --- | --- | --- | --- |
  | 纸金（默认） | `teal`（不写属性） | `#FBF8F2` 米白 | `#B8894A` 金 | 色轴 1 主题色，知薇自己网页那张脸 |
  | 青花 | `violet` | `#F1F6FA` 白 | `#2E5E8C` 钴蓝 | 色轴 3 青花瓷，知性、法律教育偏正式 |
  | 竹影 | `crimson` | `#F2F7F1` 浅绿 | `#4E7C5E` 竹青 | 色轴 6 竹影，温和、自然 |
  | 夜金 | `gold` | `#111C2E` navy | `#E3B25E` 金 | 色轴 2 深底金，夜里刷不刺眼 |
- **柔色系** `--rose-bg/--rose-border/--rose-line/--rose-ink`：合计金额、分享条、推广位共用，取主题主色的浅底浅线，暗色主题同步翻转。
- **字体**：系统栈（-apple-system / Segoe UI / PingFang SC / 微软雅黑 / 思源黑体），不引外部字体；印章用宋体（配纸金/夜金的传统知性），标题/正文加字距、输入框数字统一 `tabular-nums` 等宽对齐。
- **质感（v2.1.0 起）**：圆角 14→12 / 10→9 更收敛，阴影减轻，首屏与内容区左右留白 12→14px、卡片间距 16→18px。

### 3. 组件与交互约定

- **表单**：由字段定义动态生成，新增计算器不改 UI；主参数红字加粗并跨计算器复用共享标的额；必填未填就地提示；快捷档位一键填常见金额；结果区先给合计、再列明细、最后法律依据（默认折叠）。
- **分享条 / 推广位按钮**：数据驱动（`acts` 数组），4 列网格；增删出口只改数组；点击防重入（`disabled`），结果用底部居中 toast 提示（2.6–3 秒）。
- **分享弹层**：`.share-modal` 居中卡片（`.share-modal-wide` 470 宽、可滚动），点遮罩关闭、点卡片不冒泡；分享图弹层切规格即时重画，二维码卡弹层直出卡面图，历史弹层列最近 12 条。
- **问AI 对话面板**：底部 tab「问AI」进入独立页，共用 `AiAskPanel`（H5 化后取消右侧抽屉与悬浮球入口）；流式逐字渲染，可随时「停止」；计划卡片显示已填参数与缺口，一键跳计算器预填（必填齐全直接出结果）；头部「我的 API」展开配置面板（接口地址 / API Key / 模型名 / 转写模型），免费次数用完时底部黄条也带「配置我的 API」直达；输入区上方工具条为「📷 拍照 / 🖼 图片/文件 / 🎤 语音」三个按钮（配置了自己的 API 后多一个「⏺ 录音」），再上一行是附件预览条（图片缩略图 / 文件字数 / ✕ 移除）；整个面板支持拖拽文件（`.ai-drop` 虚线覆盖层）与输入框粘贴截图；用户消息里图片显示缩略图、文本/PDF 显示文件名与字数；**站长共享池**（3.8.0 起）：挂载时查 `/pool/status`，可用时页脚显示「站长共享通道 · 今日还可问 N 次」（不限次显示「不限次数」）并隐藏免费通道黄条，不可用时页脚仍显示免费通道余量并附原因（如「共享通道当前不在开放时段」）；不改主题变量、不引外部 UI 库。
- **图片模板**：
  - 通用结果卡 `resultCardHtml()`——900 宽内联样式 HTML，经 `composePng()`（iframe + SVG foreignObject → canvas，2 倍清晰度）出 PNG；
  - A4 测算单 `costSheetHtml()`——一页 A4 版式，另出可复制 MD；
  - 分享图 `composeFigure()` / 独立二维码卡 `composeQrCard()`——`core/shareKit.ts` 按当前主题读 CSS 变量取色，四规格（1080 宽）canvas 直绘；二维码纯白底黑码、静区 ≥4 模块；A4 单经 JPEG 内嵌自写单页 PDF（`composeFigurePdf()`）；打印走隐藏 iframe（`printA4Image()`）；不引图表库。
- **文案口径**：中文口语短句、讲人话；免责声明与版本落款固定话术；落款一律写「网页版 V{WEB_VERSION} · 技能内核 V{VERSION}」。

### 4. 体积与依赖门禁（`skill/scripts/check.ts`）

- 单文件网页版 gzip 上限 **210 KB**（Node zlib 口径，含全部 JS/CSS/数据）；改大文件后先看门禁输出。沿革：1.16.6 放宽 160→165；1.16.8 新增「问AI」后实测 173.4 KB，放宽 165→175；1.16.9 分享强化（四规格分享图/二维码卡/PDF/历史，删除旧海报与结果卡 HTML 出图）实测 173.3 KB，经用户确认放宽 175→185 留余量；1.23.0 新增网址导航页后实测 176.6 KB（仍在 185 KB 内）；1.24.1 场景排序后 177.4 KB；1.25.0 问AI 多模态输入（图片压缩 / 文本 / 自写 PDF 提字 / 拖拽粘贴 / 语音识别 / 录音转写）实测 185.7 KB，经用户确认放宽 185→210；2.0.0 H5 架构重构（顶栏+底栏壳、纸金青变量覆盖、随身版同源）实测 191.35 KB（≤210）；3.7.0 分享复刻后仍在 210 内；3.8.0 站长共享池接入＋隐藏管理页后实测 **209.7 KB**（仍 ≤210，余量约 0.3 KB；再长须经用户确认放宽）；3.8.1 站内二维码改运行时生成 SVG 后实测 **203.8 KB**（余量约 6.2 KB）；3.9.0 关于页分享卡复刻（新增 AboutShare、双码、分享文案弹层、弹层两项按钮）后实测 **208.3 KB**（≤210，余量约 1.7 KB）。
- Preact 兼容层 alias 必须保留（防 React 直连把单文件体积拉回 130 KB 量级）；外部依赖白名单仅 `qrcode`、`xlsxLite` 等必需项，新增依赖须先量体积并同步改白名单。
- 分享图、二维码卡、PDF、海报全部本机绘制，不加载远程图片或字体；问AI 的免费通道走云 SDK，自配 API 由浏览器直接 `fetch` 用户填的服务商（不新增依赖）。

---

## 四、与技能内核的边界

- `src/core/` 是计算与报告能力的真源；`skill/lib/*.mjs` 由 `skill/scripts/build-skill-bundles.mjs` 从源码打包，供 CLI 与技能包使用。
- 技能包只带 `scripts/`、`lib/`、`references/`、`assets/`、`templates/` 与说明文档，**不含前端源码与组件**（`src/components/` 仅开发仓库有）。
- 改网页界面只升 `WEB_VERSION` 并重建三产物；改 `src/core/` 中进包的模块或 `skill/` 内容要按规则升技能内核并重出四件套。
