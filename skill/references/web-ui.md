# 网页版：功能模块与界面设计

> 面向维护者与想了解界面的人，按需加载；使用者只要用计算器，不必读本文件。
> 网页版是技能内核之上的界面层：计算口径全部来自 `src/core/`（与技能包 `lib/` 同一份源码），
> 界面只负责「填、看、导出、分享」。网页版版本号（`WEB_VERSION`）与技能内核版本号（`VERSION`）各自独立升版。

---

## 一、三套产物与入口

| 产物 | 命令 | 输出 | 用途 |
| --- | --- | --- | --- |
| 主站（PC 完整站） | `npm run build` | `dist/` | 桌面浏览器主入口：侧栏 + 主内容区，功能最全 |
| 随身版（手机竖屏） | `npm run build:mobile` | `dist-mobile/` | 手机入口（`mobile.html`）：底部六 tab，微信里转发打开 |
| 单文件版 | `npm run build:single` | `dist-single/index.html` | 一个 HTML 自带 JS/CSS/数据，双击即用；随四件套的 `.html` 发布 |

三套共用同一批组件与 `src/core/` 引擎；界面框架用 Preact 兼容层（`vite.config.ts` 的 alias），不是 React 直连。

### 主站页面地图（`src/App.tsx`）

| 路由 | 页面 | 内容 |
| --- | --- | --- |
| `__calc__` 算（默认） | `HomePage` + `DesktopCalc` | 顶部英雄区（品牌 + 案件标的额 + 报告入口）、关于、查一下、一键测算、7 大类可折叠计算器列表、汇报与导出入口、声明、下载（双码）、分享本技能、页尾 |
| `__ai__` 问AI | `AiAskPanel`（独立页） | 大白话提问 → 流式回答 + 计划卡片（选计算器、预填校验过的参数）；免费通道每日 3 次，用完/不可用时提示并可展开「我的 API」配置自己的 OpenAI 兼容接口 |
| `__search__` 查 | `DesktopSearch` | 搜索 + 分类筛选的计算器索引，点开即算 |
| `__nav__` 导航 | `SiteNav` | 6 组 24 个外部实用站点（官方法源 / 案例 / 立案诉讼服务 / 执行主体 / 办案计算工具 / 通用计算数据）；搜索 + 按场景筛选（上排：立案起诉 / 查法条与案例 / 开庭与举证 / 申请执行 / 查企业主体 / 算钱与算期限 / 调解与法援，带条数，一条可归多场景；场景按钮按命中条数从多到少排，同数按流程原序，条数固定不随搜索变）+ 按分组筛选（下排，在所选场景内收窄，0 条分组置灰禁用，可叠加）；每条带「官方 / 工具 / 免费」标签与域名；每组可挂「本站直达」计算器 chip；外链新窗口打开 |
| `__teach__` 教程 | `DesktopTeach` | 五步入门、装法三步、微信内需切浏览器的提示 |
| `__about__` 关于 | `DesktopAbout` | 声明、下载双码、分享本技能、双版本号与许可 |
| `__report__` 报告 | `ReportBuilder` | 报告中心：多选、排序、标题/结论备注、实时预览、多格式导出 |
| `<calcId>` 计算器 | `CalcPage` | 单算 / 多方案比对切换、动态表单、结果、法律依据折叠、加入报告、分享测算单 |

固定层：左侧 `Sidebar`（品牌、搜索、主入口 算/问AI/查/导航/教程/关于、分类列表、报告入口带条数徽标、登录位）＋右侧边缘 `ThemeSwitcher` 四主题把手＋右下角「✦ 问AI」悬浮按钮（任何页可唤起右侧抽屉，与独立页共用同一面板实例与会话）；toast 与分享/二维码弹层（`.share-toast`、`.share-modal`）。

### 随身版页面地图（`src/components/MobileLanding.tsx`）

| 底部 tab | 内容 |
| --- | --- |
| 算（默认） | 英雄区（标的额工具条、登录条、我的报告入口）→ 一键测算四套场景 → 7 大类折叠列表（一次只展开一个计算器：表单 / 结果 / 法律依据 / 分享条） |
| 查 | 搜索 + 筛选索引，点开即算 |
| 问AI | `AiAskPanel`（占满底栏以上区域）；计划卡片跳转 → 切回「算」并展开对应计算器、预填参数（必填齐全直接出结果）；其他 tab 右下角有「✦ 问AI」悬浮入口 |
| 导航 | `SiteNav`（单列卡片，搜索 + 场景 / 分组两排 chips 可叠加；每组「本站直达」切回「算」并展开对应计算器）；底栏 6 列均分（算 / 查 / 问AI / 导航 / 教程 / 关于） |
| 教程 | 五步入门、装法三步、微信内切浏览器提示 |
| 关于 | 关于信息与声明、下载双码、分享本技能、版本与作者 |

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
| 分享本技能 | `components/SkillShare.tsx`、`core/skillPromo.ts` | 三处下载区下方各一个推广位；先选分享范围（技能版 / 网页版 / 随身版，链接、二维码、分享图、文案排序跟着变）；4 个出口：一键打包、推广文案（卖点 + 三个链接，主推项排第一）、推广图（四规格分享图 + A4 PDF）、二维码卡（当前范围）；右上「记录」看本机分享历史 |
| 问AI | `components/AiAskPanel.tsx`、`core/aiAsk.ts`、`core/aiFiles.ts`、`core/aiVoice.ts`、`cloud/client.ts`（`cloud.llm`） | 大白话提问 → 选计算器、抽参数、答法律计算问题。免费通道走应用云服务大模型（匿名可用，本机每日限 3 次，防刷计入 `legal-calculator.ai-quota`）；用完、账号额度受限或校验不通过时，就地提示并展开「我的 API」配置面板（Base URL / API Key / 模型名 / 转写模型，OpenAI 兼容，存本机 `legal-calculator.ai-api`，不占免费次数）；模型输出按字段表白名单校验，精确数字只由计算器引擎算；会话存 sessionStorage（键 `legal-calculator.ai-chat`）。**输入方式**：打字；📷 拍照（`capture=environment` 手机调相机）；🖼 本地图片或文件；拖拽文件到面板；输入框粘贴截图；🎤 浏览器语音识别（Web Speech，边说边进输入框可改再发）；配了 API 后出现 ⏺ 录音（MediaRecorder 录音 → `POST {baseUrl}/audio/transcriptions`，默认模型 whisper-1，可填「转写模型」）。**附件**每次最多 5 个（图片与文件合计）：图片 canvas 压到长边 1280px JPEG（白底）+ 160px 缩略图随消息存；文本文件（.txt/.md/.csv/.json/.log）与 PDF 各读前 2000 字；PDF 用自写轻量提取器（DecompressionStream 解 FlateDecode + ASCII85、合并 ToUnicode CMap、按 /Length 精确切流、扫全部字符串）在本机提字，扫描件/加密 PDF 读不出时提示改拍照/截图；图片以 OpenAI 兼容 `image_url` 多模态内容发给 AI，免费通道自动挑 `supportsImages` 的模型（无看图模型报 `AI_NO_VISION` 提示配视觉 API），附件文字拼进用户消息；附件只存本机、不上传本站 |
| 网址导航 | `components/SiteNav.tsx`、`core/siteNav.ts` | 6 组 24 条外部实用站点（2026-12-20 逐条联网核验返回 200 才收；核验不通的宁缺毋滥）：法源与法规、案例与裁判、立案与诉讼服务、执行、资产与主体、办案计算与法律工具、通用计算与公开数据；每条含名称 / 网址 / 一句用途 / 属性标签（官方 / 工具 / 免费）/ 办案场景标签 `scenes`（`NAV_SCENES` 7 个场景，可多个）；搜索 + 按场景筛选（上排，chip 带条数；按钮按命中条数从多到少排 `NAV_SCENES_BY_COUNT`，同数按流程原序，条数固定不随搜索变）+ 按分组筛选（下排，按所选场景计数，0 条置灰，切换场景自动退回「全部分组」）；外链一律 `target="_blank" rel="noopener noreferrer"`，不埋点；每组可挂「本站直达」计算器 id，点开进详情页（随身版切回「算」并展开） |
| 登录与云同步 | `components/AuthBar.tsx`、`cloud/api.ts`、`cloud/client.ts`、`cloud/config.ts` | WorkBuddy 登录后报告按账号保存（数据库 RLS 隔离，前端不传 owner_id）；未登录照常计算，报告仅本次会话；主站/单文件与随身版走两套云环境（`VITE_CLOUD_VARIANT` 切换）；随身版本地另存键 `legal-calculator.mobile-report` |
| 下载与二维码 | `assets/qrDataUrl.ts`、下载区、`SkillShare` | 网页版与技能包两枚原生二维码、主站/备用站链接、技能下载落地页；推广位物料由 `skillPromo.ts` 现拼 |
| 四主题 | `components/ThemeSwitcher.tsx`、`index.css` | 墨绿（默认）/ 紫 / 红 / 灰金夜间；右侧边缘固定把手，选择写入 `lc-theme`，首屏内联脚本先还原防闪白 |

### 分享链接的数据约定（`core/share.ts`）

- 链接查询参数 `s` 只放**输入**（一键测算模板 id + 字段 / 计算器 id + 参数，可选 `compare`），不放结果；打开时用当前规则重算。
- 载荷先序列化再 `deflate-raw` 压缩（`CompressionStream`）转 base64url，加 `z.` 前缀；压不短则退回明文；旧明文链接照常可读。
- 入口渲染前 `initSharePayload()` 异步解压并读完即清地址栏参数，路由与参数由启动快照一次定好；无数据链接照常打开默认页。
- 随身版没有多方案比对界面，带 `compare` 的链接按首个方案单算兜底。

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
| `legal-calculator.mobile-report` | 随身版报告清单 |

---

## 三、界面设计

### 1. 布局与栅格

- **主站**：左侧固定侧栏（`--sidebar-w: 288px`）＋右侧主内容；静态页用 `.pc-page` / `.pc-panel` 圆角卡片与 `.promo-*` 体系（关于 / 查一下 / 声明 / 下载 / 推广位同一套骨架）；右侧边缘固定主题把手；分享条、推广位等强调块用浅粉底 + 玫红细边（`--rose-*`），与主题主色不打架。
- **随身版**：独立竖屏布局（不是主站简单缩窄）：单列纵向滚动 + 顶部 hero + 底部固定 `.ml-tabbar`（算/查/问AI/导航/教程/关于，6 列均分）；卡片更大圆角、按钮更高，触控优先；样式在 `mobile.css` 按 `.ml-*` 覆盖（如分享按钮同样 4 列，导航页 `.ml-nav` 单列卡片）。
- **断点**：主站 1000px / 860px / 720px 三档，多列网格逐级折成单列；随身版为独立入口，不依赖主站断点。

### 2. 视觉体系（四主题 CSS 变量）

- **变量分层**：基底 8（`--bg` / `--surface` / `--border` / `--text*`）＋主色 6（`--primary` 底色 / `--primary-ink` 文字 / `--on-primary` 底上字 / `--primary-soft` 浅底）＋品牌 10（`--brand-1…3` 渐变、`--brand-light/deep/wash/unit/ink`）＋语义状态 11（danger / success / warn / rose-*），另加 `--gold`（报告中心金边）、圆角（12 / 8）、三档阴影。
- **四主题**：
  | 主题 | 键值 | 主色 | 备注 |
  | --- | --- | --- | --- |
  | 墨绿（默认） | `teal`（不写属性） | `#0f766e` | `:root` 默认值 |
  | 紫 | `violet` | `#5b3df5` | 原设计值 |
  | 红 | `crimson` | `#b42318` | 克制版：红只在实底块出现，渐变两端压深 |
  | 灰金夜间 | `gold` | `#b8934f` | 暖深灰底 + 金；全部变量含语义色一起翻转，不靠纯黑 |
- **柔红系** `--rose-bg/--rose-border/--rose-line/--rose-ink`：合计金额、分享条、推广位共用，暗色主题下同步翻转。
- **字体**：系统栈（-apple-system / Segoe UI / PingFang SC / 微软雅黑 / 思源黑体），不引外部字体。

### 3. 组件与交互约定

- **表单**：由字段定义动态生成，新增计算器不改 UI；主参数红字加粗并跨计算器复用共享标的额；必填未填就地提示；快捷档位一键填常见金额；结果区先给合计、再列明细、最后法律依据（默认折叠）。
- **分享条 / 推广位按钮**：数据驱动（`acts` 数组），4 列网格；增删出口只改数组；点击防重入（`disabled`），结果用底部居中 toast 提示（2.6–3 秒）。
- **分享弹层**：`.share-modal` 居中卡片（`.share-modal-wide` 470 宽、可滚动），点遮罩关闭、点卡片不冒泡；分享图弹层切规格即时重画，二维码卡弹层直出卡面图，历史弹层列最近 12 条。
- **问AI 对话面板**：独立页、抽屉、随身版 tab 共用 `AiAskPanel`；流式逐字渲染，可随时「停止」；计划卡片显示已填参数与缺口，一键跳计算器预填（必填齐全直接出结果）；头部「我的 API」展开配置面板（接口地址 / API Key / 模型名 / 转写模型），免费次数用完时底部黄条也带「配置我的 API」直达；输入区上方工具条为「📷 拍照 / 🖼 图片/文件 / 🎤 语音」三个按钮（配置了自己的 API 后多一个「⏺ 录音」），再上一行是附件预览条（图片缩略图 / 文件字数 / ✕ 移除）；整个面板支持拖拽文件（`.ai-drop` 虚线覆盖层）与输入框粘贴截图；用户消息里图片显示缩略图、文本/PDF 显示文件名与字数；不改主题变量、不引外部 UI 库。
- **图片模板**：
  - 通用结果卡 `resultCardHtml()`——900 宽内联样式 HTML，经 `composePng()`（iframe + SVG foreignObject → canvas，2 倍清晰度）出 PNG；
  - A4 测算单 `costSheetHtml()`——一页 A4 版式，另出可复制 MD；
  - 分享图 `composeFigure()` / 独立二维码卡 `composeQrCard()`——`core/shareKit.ts` 按当前主题读 CSS 变量取色，四规格（1080 宽）canvas 直绘；二维码纯白底黑码、静区 ≥4 模块；A4 单经 JPEG 内嵌自写单页 PDF（`composeFigurePdf()`）；打印走隐藏 iframe（`printA4Image()`）；不引图表库。
- **文案口径**：中文口语短句、讲人话；免责声明与版本落款固定话术；落款一律写「网页版 V{WEB_VERSION} · 技能内核 V{VERSION}」。

### 4. 体积与依赖门禁（`skill/scripts/check.ts`）

- 单文件网页版 gzip 上限 **210 KB**（Node zlib 口径，含全部 JS/CSS/数据）；改大文件后先看门禁输出。沿革：1.16.6 放宽 160→165；1.16.8 新增「问AI」后实测 173.4 KB，放宽 165→175；1.16.9 分享强化（四规格分享图/二维码卡/PDF/历史，删除旧海报与结果卡 HTML 出图）实测 173.3 KB，经用户确认放宽 175→185 留余量；1.23.0 新增网址导航页后实测 176.6 KB（仍在 185 KB 内）；1.24.1 场景排序后 177.4 KB；1.25.0 问AI 多模态输入（图片压缩 / 文本 / 自写 PDF 提字 / 拖拽粘贴 / 语音识别 / 录音转写）实测 185.7 KB，经用户确认放宽 185→210。
- Preact 兼容层 alias 必须保留（防 React 直连把单文件体积拉回 130 KB 量级）；外部依赖白名单仅 `qrcode`、`xlsxLite` 等必需项，新增依赖须先量体积并同步改白名单。
- 分享图、二维码卡、PDF、海报全部本机绘制，不加载远程图片或字体；问AI 的免费通道走云 SDK，自配 API 由浏览器直接 `fetch` 用户填的服务商（不新增依赖）。

---

## 四、与技能内核的边界

- `src/core/` 是计算与报告能力的真源；`skill/lib/*.mjs` 由 `skill/scripts/build-skill-bundles.mjs` 从源码打包，供 CLI 与技能包使用。
- 技能包只带 `scripts/`、`lib/`、`references/`、`assets/`、`templates/` 与说明文档，**不含前端源码与组件**（`src/components/` 仅开发仓库有）。
- 改网页界面只升 `WEB_VERSION` 并重建三产物；改 `src/core/` 中进包的模块或 `skill/` 内容要按规则升技能内核并重出四件套。
