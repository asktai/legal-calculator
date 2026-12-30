# 开发侧版本沿革 ｜ CHANGELOG

> 本文件属**开发侧**，不进技能包，**不随附于任何交付**。
> 记录**开发侧文档与工具**的版本变化（实现细节与踩坑）。
> **技能本体**（45 个计算器）的版本变化见 `skill/VERSION.md`（使用者视角）与
> `README.md` 的版本表（对外）。
>
> 铁律规范 `dev/DEV-RULES.md` 自身的版本沿革记在本文件与 `maint/DEVLOG.md`，
> **不在 `DEV-RULES.md` 内维护**（`DEV-RULES 19.4` 末段：避免两处各写一套）。

---

---

---

---

---

---

---

---

---

## 下载页复刻知薇技能精灵（2026-12-30）｜ 网页版 V3.16.0 ｜ 内核 V1.18.4 不动

- 用户口令：「下载页复刻知薇技能精灵的下载页」。
- 改动：`landing-skill/index.html` 照知薇技能精灵 `dl.html` 结构复刻：7 张卡（网页在线版置顶 → .skill → WorkBuddy zip → 通用版 zip → 平铺根目录版 zip → 豆包插件版 zip → 安卓 V1.0.0 预留位通栏垫底）、6 条安装方法（含平铺/豆包说明）、安卓预留位弹层（`androidMask`）、微信拦截改 `a.dl:not(.web):not(.android)`、桌面双列＋安卓通栏；色阶沿用本站墨绿→浅青→海蓝（不照搬红粉）；版本号/说明/页脚改为 网页版 V3.16.0 ｜ 内核 V1.18.4；同步 `_gh_FAJSQDQ/dl.html`。
- 如实说明：平铺根目录版 `legal-calculator-suite-flat.zip` 与豆包插件版 `legal-calculator-suite-doubao.zip` 的安装包**尚未制作上传**（页面已标注「预留地址」），目前只有 .skill / .zip / 通用版 zip 三包。
- 未发布；`dev/CHANGELOG.md` 与 `skill/references/web-ui.md` 同步。

---

## 网页版 v3.18.0｜ 技能内核 v1.18.4（不动）｜ 2026-12-31｜ 主题按钮照学习截图改版＋深色模式＋站长管理页按需加载

- 用户口令：「主题按钮学习」（附图）；四项选择：名字全站统一纯名字（绯笺/靛青/青竹/暮橘）／做「日（浅色）｜夜（深色）」深色模式／点选后弹层保持打开／去掉「配色主题」标题、选中行淡底不加粗。
- 主题弹层（`components/ThemeSwitcher.tsx`＋`index.css`）：无标题；实心色点＋纯名字；选中行淡底不加粗不描边；点选不收起（点外面/Esc/再点「主题」才收）；分隔线＋分段开关「日（浅色）｜夜（深色）」，深色写 `html[data-mode="dark"]` 存 `lc-mode`；首屏脚本（index.html / mobile.html）同步还原 `lc-mode` 防闪白。
- 深色变量：`index.css` 四块（`html[data-mode="dark"]` 红默认、`[data-mode="dark"][data-theme="violet|crimson|gold"]` 蓝/绿/橙）各一整套，只换变量不换类名；主色取白字压得住的饱和值、`--primary-ink` 单独提亮；对比度逐项校验通过（正文≥12.7、次级≥8.4、弱字≥5.6、主字≥8.5、白字压主色≥4.8）。分享页/分享弹层（暖纸金复刻）不随深色翻转。
- 全站纯名字：`shareKit THEME_NAMES` 改 { teal:'绯笺', violet:'靛青', crimson:'青竹', gold:'暮橘' }；分享历史主题记 `名字`（深色加「·夜」）；`curMode()` 读 `data-mode`。
- 体积：深色四套变量让单文件 gzip 涨到 213.1 KB（超 210 门禁 3.1 KB）。按用户选「A 按需加载站长管理页」：`App.tsx` 的 `PoolAdmin` 改 `lazy()`＋`Suspense`；普通站拆出 `PoolAdmin-*.js`（16 KB / gzip 6.2 KB，首屏不请求）；单文件版不再用 vite-plugin-singlefile，改 `vite.config.ts` 的 `inlineSinglePlugin()` 自拼——入口 JS/CSS 内联、按需 chunk 留 `dist-single/assets/`（入口导出壳＋importmap；`__VITE_PRELOAD__` 换 `void 0`）。**dist-single 要整目录部署（不能只搬 index.html）**。单文件 gzip 205.9 KB（≤210）。
- 升版：网页版 3.17.0→3.18.0（次位）；技能内核 1.18.4 不动，未重出技能包，未发布。
- 验证：typecheck、build、build:single 通过；check.ts 仅剩 1 条旧 FAIL（skill 包 references/web-ui.md 未随内核重出包，未发布不重出）；Edge 无头：主站四主题×日夜数据正确、点选不收起、点外面收起、刷新保持、?admin=pool 才请求 PoolAdmin；单文件版首屏无 assets 请求、主题切换正常、?admin=pool 管理页可开。

## 网页版 v3.17.0｜ 技能内核 v1.18.4（不动）｜ 2026-12-30｜ 四主题换色（红/蓝/绿/橙）＋下载页完全复刻最新知薇下载页

- 用户口令：「改主题按钮选项 从色卡编辑器中选四个区别大的颜色，要有红系 绿系 蓝系 橙系」＋「下载页完全复刻最新版知薇技能精灵的下载页」。
- 主题（`src/index.css`、`ThemeSwitcher.tsx`、`shareKit.ts`）：
  - 默认 teal → 红系「绯笺 · 红」（#C0392B，暖白底 #FBF6F4）
  - violet → 蓝系「靛青 · 蓝」（#1F5FA8，冷白底 #F3F7FB）
  - crimson → 绿系「青竹 · 绿」（#2F7A4D，淡青底 #F2F7F2）
  - gold → 橙系「暮橘 · 橙」（#C25A1B，米杏底 #FDF7EF）
  - 键名不变（teal/violet/crimson/gold），用户已存 lc-theme 继续有效；旧「纸金/青花/竹影/夜金」与旧设计值三块已删；`index.html`/`mobile.html` 首屏还原脚本的键名表无需改。
- 下载页（`landing-skill/index.html`，并同步 `_gh_FAJSQDQ/dl.html`）完全复刻最新知薇下载页（V16.7.0 / 网页版 V2.12.100）：
  - 下载卡改「中文正式包名 href ＋ data-en 英文原名兜底 ＋ download 中文名」——点击先 fetch 取件再以中文名另存（内嵌预览忽略 download 属性），失败退回浏览器直链下载；`data-busy`＋`.dl.busy` 防连点。
  - `网页在线版` 卡加 `data-self-open`：优先当前页打开，600ms 未导航降级新开页并弹提示。
  - 新增下载包（downloads/ 实文件）：平铺版 `…_平铺版.zip`（ZIP 根目录直接见 SKILL.md）、豆包插件版 `…_豆包插件版.zip`（plugin.json ＋ skills/legal-calculator-suite/）；三张中文名副本与原英文名原件同字节。
  - 说明块补「每份都带版别后缀」「安卓版出包后按同一规则命名」；安卓卡标题改「安卓版 V1.0.0」。
  - 与知薇原版的差异（有意的）：本站无知薇的统计上报（stats_events/云应用）与简繁 EN 语言脚本（既无语言入口亦不收集信息）；色阶为本站配色。
- 升版：网页版 3.16.0→3.17.0（次位）；技能内核 1.18.4 不动。
- 验证：typecheck、build、build:single 通过；单文件 gzip 209.46 KB（≤210）；Edge 无头实开四主题：主色分别 #C0392B/#1F5FA8/#2F7A4D/#C25A1B、底色对应、V3.17.0、无溢出；下载页 390/1100 实开 7 卡、五张包卡中文名 URL 均 200（697944/696727/694751/695552/698100 B）、fetch 另存 200、data-en 兜底 200。
- 未发布（待口令）；`dev/CHANGELOG.md` 与 `skill/references/web-ui.md` 同步。

## 网页版 v3.16.0｜ 技能内核 v1.18.4（不动）｜ 2026-12-29｜ 分享图二维码卡（「扫码打开这份测算单」）整体缩小约四成

- 用户口令（附分享图截图红框）：「红框的内容尺寸占比太大了，要缩小很多，不能在页面上喧宾夺主了」。
- 改动：`src/core/shareKit.ts` 四规格分享图的二维码卡尺寸参数整体缩小——竖图 qrBox 300→150、qrSize 236→104（qrTitle 34→24、qrSub 25→18、内距 22→18），方图 240→120 / 184→84，长图 380→190 / 314→132，A4 320→160 / 252→110；同一套 drawFigure 绘制，卡片仍在明细下方、仍可扫码。
- 升版：网页版 3.15.0→3.16.0（次位）；技能内核 1.18.4 不动。
- 验证：typecheck、build、build:single 通过；单文件 gzip 209.98 KB（≤210）；Edge 无头实开分享图弹层，竖图/长图出图正常；截图 `fig-qr-316-card.png`、`fig-qr-316-tall.png`；0 报错。
- 未发布；`dev/CHANGELOG.md` 与 `skill/references/web-ui.md` 同步。

## 网页版 v3.15.0｜ 技能内核 v1.18.4（不动）｜ 2026-12-29｜ 报告中心改为独立卡片，位置移到一键测算下方

- 用户口令（附截图）：「报告中心独立卡片，位置放到一键测算下面位置」。
- 改动：`HomePage.tsx` 的 `HomeTopCards` 在 `<QuickCalcCard />` 之后渲染报告中心按钮卡片（`.hub-report`，带 `reportCount` 徽标）；`HomeHub.tsx` 删除原报告中心卡片；`App.tsx` 给 `HomeTopCards` 传 `reportCount={reportItems.length}`；`index.css` 把 `.hub-report` 的缩进/宽度改为 `width:100%; margin:12px 0 0`（已不在 `.hub` 内使用）。
- 升版：网页版 3.14.1→3.15.0（次位）；技能内核 1.18.4 不动。
- 验证：typecheck、build、build:single 通过；单文件 gzip 209.98 KB（≤210）；Edge 无头实开 1100/390 两档：`.home-top` 子项顺序为 `hub-amount-wrap → quick-card → hub-report`（卡片 y=738 紧跟一键测算 y=294 之后、HomeHub 之前），`.hub` 内已无报告中心；版本胶囊 V3.15.0；0 报错、无溢出。截图 `reportcard-315-d.png`、`reportcard-315-m.png`。
- 未发布；`dev/CHANGELOG.md` 与 `skill/references/web-ui.md` 同步。

## 网页版 v3.14.1｜ 技能内核 v1.18.4（不动）｜ 2026-12-29｜ 首页「45 个专业计算工具」改「45 个计算项目」

- 用户口令（附截图红框）：「计算项目」。
- 改动：`HomeHub.tsx` 首屏品牌行 `{ALL_CALCULATORS.length} 个专业计算工具` → `{ALL_CALCULATORS.length} 个计算项目`；`Sidebar.tsx` 同处文案一并改。
- 升版：网页版 3.14.0→3.14.1（修订位）；技能内核 1.18.4 不动。
- 验证：typecheck、build、build:single 通过；单文件 gzip 210.0 KB（≤210 上限，余量 0 字节）；Edge 无头实开首屏 `45 个计算项目 V3.14.1`、旧文案已无、10 套模板按钮在、3 个操作按钮在、无溢出、0 报错。截图 `brand-3141.png`。
- 未发布；`dev/CHANGELOG.md` 与 `skill/references/web-ui.md` 同步。

---

## 网页版 v3.14.0｜ 技能内核 v1.18.4（不动）｜ 2026-12-29｜ 一键测算预设组合 4→10 套；标的额操作按钮加大；标的额默认展开；一键测算可收起

- 用户口令：「一键测算的组合是不是太少了」确认「扩到 10 套」；截图「要优化醒目点，要考虑在手机上手能点得到」「案件标的额默认展开」「一键测算加个收缩按钮，默认展开」。
- 一键测算预设组合（`src/core/quickCalc.ts`）由 4 套扩到 10 套，新增 6 套全部复用既有计算器默认参数、不新增费率规则：
  - 离婚家事（非财产受理费 caseType=divorce ＋律师费）
  - 人格权（名誉权）（caseType=personality ＋律师费）
  - 知识产权（无争议金额）（caseType=ip ＋律师费）
  - 劳动争议 · 经济补偿金（severance）
  - 民间借贷利息（lpr-interest）
  - 合同印花税（stamp-duty）
  - 新引用的 severance / lpr-interest / stamp-duty 标 `inQuickCalc: true`；`validateQuickCalcConsistency()` 通过（0 问题）；10 套逐套试算均成功。
- 案件标的额卡：`复制/粘贴/清除` 由 11px 小字改为 ≥44px 触控高度的胶囊按钮（手机窄屏三等分整行）；标题行占满一行（右侧给折叠按钮留位）；`amount-bar-toggle` 加高到 36px。
- 案件标的额：`AmountBar.tsx` 去掉 localStorage 恢复折叠态，默认始终展开。
- 一键测算卡：卡头加「收起／展开」按钮（默认展开、不记忆），收起时只留标题行。
- 升版：网页版 3.13.1→3.14.0（次位）；技能内核 1.18.4 不动。
- 验证：typecheck、build、build:single 通过；单文件 gzip 210.0 KB（贴 210 上限）；Edge 无头实开 1100/390 两档：10 套模板、3 个操作按钮 60×44（手机 93×44）、标的额默认展开、一键测算收起后卡高 90/112px、0 报错、无溢出。截图 `quick10-314-d.png`、`quick10-314-m.png`。
- 未发布；`dev/CHANGELOG.md` 与 `skill/references/web-ui.md` 同步。

## 网页版 v3.13.1｜ 技能内核 v1.18.4（不动）｜ 2026-12-29｜ 顶栏按钮「享 分享」改名「分享」

- 用户口令（附截图）：「就叫分享 不叫 享 分享」。
- 改动：`src/App.tsx` 顶栏 `.top-share` 按钮文案由 `<span>享</span> 分享` 改为「分享」；`src/components/SharePage.tsx` 独立分享页大标题 `<em>享</em> · 分享` 改为 `<em>分享</em>`（保持金色强调样式）。「更多」菜单里那项的图标「享」保留（图标位，非文案）。
- 升版：网页版 3.13.0→3.13.1（修订位）；技能内核 1.18.4 不动。
- 验证：typecheck、build、build:single 通过；单文件 gzip 209.0 KB（≤210）；Edge 无头实开：顶栏按钮文本 `分享`、aria「分享这一页」，版本胶囊 V3.13.1，0 报错，无溢出。截图 `share-name-3131-d.png`。
- 未发布、未重新出包；`dev/CHANGELOG.md` 与 `skill/references/web-ui.md` 同步。

## 网页版 v3.13.0｜ 技能内核 v1.18.4（不动）｜ 2026-12-29｜ 「查一下」默认只显示 3 条样例，其余折叠

- 用户口令（附「查一下」截图）：「查一下的内容不要全部显示，保留三个样例既可」。
- 改动：`HomePage.tsx` 的 `CalcIndex` 增加 `allShown` 状态，列表默认只渲染前 3 条（`SAMPLE_N = 3`），其余折叠；列表下方出现「还有 N 个，展开全部」按钮，展开后按钮变为「收起，只看 3 个样例」；切换分类或输入搜索时自动收回折叠状态（每次筛选仍只先给 3 条）。`index.css` 新增 `.promo-more` / `.promo-more-btn` 胶囊按钮样式（随主题变量）。
- 升版：网页版 3.12.0→3.13.0（次位）；技能内核 1.18.4 不动。
- 验证：typecheck、build、build:single 通过；单文件 gzip 209.0 KB（≤210）；Edge 无头实开 1100/390 两档：默认 3 条、按钮「还有 42 个，展开全部」→ 点开 45 条 → 点收起 3 条，切「诉讼费用」分类 3 条（还有 9 个），搜「费」3 条（还有 9 个），版本胶囊 V3.13.0，0 报错。截图 `cha-3.13.0-d.png`、`cha-3.13.0-m.png`。
- 未发布、未重新出包；`dev/CHANGELOG.md` 与 `skill/references/web-ui.md` 同步。

## 网页版 v3.12.0｜ 技能内核 v1.18.4（不动）｜ 2026-12-29｜ 详情页单一测算改单栏顺序：开始测算 → 计算结果 → 计算参数 → 操作/分享/档案

- 用户口令：「计算结果顺序应该跟在快速测算下面」；两问确认：① 两页都改（详情页＋首页）；② 详情页改单栏从上到下。
- 详情页：原为宽屏两栏（左：开始测算＋计算参数＋操作＋分享＋档案 / 右：计算结果面板 sticky）。本次给 `.calc-layout` 加 `-single` 变体（只在 `compare === false` 时挂上；多方案比对与报告中心仍两栏 .calc-layout 不变）：`display:flex; flex-direction:column`，第一栏 `display:contents` 摊平，用 `order` 重排 → `.inline-result`(0，≤1000px 吸顶结果条) → `.calc-run-wrap` 开始测算(1) → `.result-panel` 计算结果(2，position:static) → 其余块(3：计算参数/操作/分享/档案)。**未搬 DOM**，compare 分支保持原样。实测顺序（1100 宽）：开始测算 328 → 计算结果 391 → 计算参数 1352 → 操作 1743 → 分享 1809 → 档案 2007；对比模式「方案速览」仍在、两栏；报告中心仍 `420px 364px` 两栏。
- 首页：核对「一键测算」结果 `.quick-result` 本就在 `.quick-run` 按钮之后（57px 间距），无需改动。
- 升版：网页版 3.11.0→3.12.0（次位）；技能内核 1.18.4 不动。
- 验证：typecheck、build、build:single 通过；单文件 gzip 208.7 KB（≤210）；Edge 无头实开：1100/390 两档单栏顺序正确、结果面板 `position:static` 不吸顶；390 宽度标的额卡贴顶＋结果条 `--ir-top` 让位（折叠后 118px 同步）；多方案比对两栏＋方案速览在；报告中心两栏；首页顶卡与一键测算结果位置不变；版本胶囊 V3.12.0；0 报错、无横向溢出。截图 `detail-single-col-312-d.png`、`detail-single-col-312-m.png`。
- 未发布、未重新出包；`dev/CHANGELOG.md` 与 `skill/references/web-ui.md` 同步。

## 网页版 v3.11.0｜ 技能内核 v1.18.4（不动）｜ 2026-12-29｜ 详情页「案件标的额」卡固定贴视图最顶（全站详情页统一）

- 用户口令（附详情页截图）：「固定在最上面」；两问确认：① 只把「案件标的额」这一张卡做成随滚动停在视图最顶（标题滚走、卡常驻）；② 所有计算器详情页统一。
- 改动：
  - `src/index.css`：新增 `.app-view .amount-bar:has(+ .calc-layout)` 规则（只命中计算器详情页的标的额卡，首页 / 首页顶卡 `.home-top` 不受影响）：`position: sticky; top: 0; z-index: 12`，负边距铺满内容区左右、顶部 `-22px/-14px` 顶到视图边缘（宽屏 30px / 窄屏 12px 内边距补偿）；`border-radius: 0`、只留下边线、浅阴影；移动端原 `top: 60px`（给已取消的 `.mobile-head` 留的偏移）归 0；`.inline-result` 移动端 `top` 由 `--ir-top` 驱动（兜底 200px）。
  - `src/components/AmountBar.tsx`：新增可选 `barRef?: Ref<HTMLDivElement>` 挂到外壳节点（不改原有 props 与行为）。
  - `src/components/CalcPage.tsx`：`amountBarRef` ＋ `ResizeObserver` 量标的额卡实时高度（展开/收起、窗口宽度变化都会更新）→ 写进 `.inline-result` 的 `--ir-top`，单列（≤1000px）时吸顶结果条排在卡底沿之下，不被盖住。
- 升版：网页版 3.10.0→3.11.0（次位）；技能内核 1.18.4 不动。
- 验证：typecheck、build、build:single 通过；单文件 gzip 208.6 KB（≤210）；Edge 无头实开：1100 / 800 / 390 三档宽度滚到 400px 后标的额卡 `stuck:true`（1100: top 60、800/390: top 56）；单列结果条 `ir.top = 卡底+1`（298 / 266）不被盖；多方案比对模式不渲染此卡、切回单一测算法恢复贴顶；首页顶卡不吸顶（仍随滚动滚走）；抽 8 个跨分类计算器详情页全部 `stuck:true`；0 报错、无横向溢出。
- 未发布、未重新出包；`dev/CHANGELOG.md` 与 `skill/references/web-ui.md` 同步。

## 网页版 v3.10.0｜ 技能内核 v1.18.4（不动）｜ 2026-12-29｜ 「算」页排布调整：案件标的额第一顺序、一键测算第二顺序

- 用户口令：「案件标的额放到第一顺序，一键测算在第二顺序 调整在页面的排布顺序」；确认放在「算」页最顶部两张卡（品牌/搜索/报告中心/分类树后移）。
- 改动：`HomePage.tsx` 新增导出 `HomeTopCards`（案件标的额 `AmountBar` ＋ `QuickCalcCard`，props 不变）；`HomePage` 不再渲染这两块（保留接口兼容）；`App.tsx` 在 `HomeHub` 之前渲染 `HomeTopCards`；`index.css` 新增 `.home-top` 样式（两张卡间距收紧）。
- 排序结果：「算」页自上而下 = 案件标的额工具条 → 一键测算卡片 → 品牌/搜索/报告中心/分类树（HomeHub）→ 关于 → 查一下 → 选择分类 → 汇报与导出 → 声明 → 下载 → 速算（DesktopCalc）→ 页尾。
- 升版：网页版 3.9.0→3.10.0（次位）；技能内核 1.18.4 不动。
- 验证：typecheck、build、build:single 通过；单文件 gzip 208.3 KB（≤210）；Edge 无头实开：1100/390 宽度 `.home-top` 在 `.main-inner` 第一位、内序为标的额→一键测算，品牌区排在其后，版本 V3.10.0，0 报错、无横向溢出；双向同步（标的额条 123456 → 一键测算 123456；一键测算改 777 → 标的额条 777）通过；一键测算填管辖地后出结果。截图 `home-top-3.10.0-d.png`、`home-top-3.10.0-m.png`。
- 未发布、未重新出包；文档 `skill/references/web-ui.md` 与 `dev/CHANGELOG.md` 同步。

## 网页版 v3.9.0｜ 技能内核 v1.18.4（不动）｜ 2026-12-28｜ 下载页与关于页分享卡照知薇技能精灵 1:1 复刻结构（色与文案用本站自己的）

- 用户口令：「下载页读取知薇技能精灵，1:1复刻结构，除了色块颜色和文案保留自己的」「关于页面的分享卡，读取知薇技能精灵分享卡 1:1复刻结构，除了二维码文案保留自己的」；后续确认：下载页 4 张卡（网页在线版＋现有三包，不造没有的包）；关于页照搬 7 键（上排 3 主键＋下排 4 快捷，原一键打包/二维码卡并入「做分享图」弹层）；二维码区补齐主站＋备用站双码并新增「复制二维码」。
- 参照来源：知薇技能精灵线上版（网页版 V2.12.20 / 内核 V16.6.0）的 `dl.html` 与关于页「分享本技能」横卡；结构照搬，红粉/暖纸金色块与全部文案换成本站自己的。
- 下载页 `landing-skill/index.html` 重写（主站 `landing-skill` 与备用站 `_gh_FAJSQDQ/dl.html` 同一份）：
  - 固定顶栏（← 主页＋页名）、标题＋双版本行（网页版 V3.9.0 ｜ 基于技能内核 V1.18.4）＋副标题、「分享本页 · 发给朋友」（系统分享优先，不支持则复制链接并提示）、四张色块卡（网页在线版置顶深墨绿 → .skill → WorkBuddy zip 浅青 → 通用版 zip 浅蓝）、说明、安装方法 4 步、微信红框提示＋复制链接、页脚双版本号与固定地址、固定底栏「← 返回法律计算器大全主页」、微信内点下载的指引层（网页在线版卡不拦）。
  - 未照搬知薇的平铺/豆包卡与安卓预留位（本站没有这些包，不造）。
- 关于页 `DesktopAbout` 换用新组件 `src/components/AboutShare.tsx`：WorkBuddy 邀请条（码＋说明＋两按钮＋邀请链接行）→ 技能包信息行 → 提示语 → 两张横排 QR 卡（网页版／技能包各两枚码：主站＋备用站；每行 打开／复制链接／复制二维码）→ 分享范围（技能版／网页版）与记录 → 上排 3 主键（做分享图／分享文案／技能包 zip）→ 下排 4 快捷（复制文本／复制分享链接／存长图卡片 9:16／海报+二维码 1:1）→ 两段说明。
  - 「做分享图」弹层（`ShareModals.FigureModal`）新增「一键打包」「二维码卡」两个按钮，原 SkillShare 的两项功能不丢；新增「分享文案」弹层；`copyQrPng` 把 SVG 码画成 480px PNG 写剪贴板（不支持则落盘 PNG）。
  - `src/assets/qrDataUrl.ts` 新增 `QR_TOOL_BACKUP`、`QR_SKILL_BACKUP`（同源现生成 SVG）；`src/index.css` 新增 `.about-share` / `.as-*` 样式，颜色全走四主题变量。
- 升版：网页版 3.8.1→3.9.0（加功能升次位）；技能内核 1.18.4 不动。未发布、未重新出包。
- 验证：typecheck 通过；build / build:single 通过；单文件 gzip **208.3 KB**（≤210，余量约 1.7 KB）；`check.ts`：唯一 FAIL 为「skill 包 references/web-ui.md 与开发侧不一致」（包未重建，待内核升版出包时消除），WARN 0。Edge 无头实开：下载页 390/1100 宽度 4 卡、无溢出、0 报错（截图 `dl-3.9.0-m.png`、`dl-3.9.0-d.png`）；关于页 1100/390 宽度 5 图 2 卡 4 行 7 键、无横向溢出、点按各键出弹层/提示、0 报错（截图 `about-3.9.0-card-a.png`、`about-3.9.0-card-b.png`、`about-3.9.0-m1.png`、`about-3.9.0-m2.png`）。
- 文档：`skill/references/web-ui.md` 关于页行、下载与二维码行、单文件体积沿革同步。

---

## 网页版 v3.8.1｜ 技能内核 v1.18.4（不动）｜ 2026-12-26｜ 单文件精简（站内二维码改运行时现生成 SVG）

- 用户口令：「1.精简 2.暂时不搞了」——精简网页单文件体积；站长池部署与发布暂缓。
- `src/assets/qrDataUrl.ts`：三枚站内二维码（网页版主站／技能包下载页／WorkBuddy 邀请）由内联 PNG base64（base64 合计约 11.4 KB，gzip 约 6 KB）改为运行时用包内 `qrcode` 库同步取矩阵、自绘矢量 SVG（纠错 M、四模块静区、`#111`）；导出名与调用处不变，二维码内容由文件内链接常量直接生成（改地址不用再手换图）。
- 结果：`dist-single/index.html` zlib level 9 gzip 209.7 → **203.8 KB**（距 210 KB 上限余量由约 0.3 KB 扩到约 6.2 KB）；常规站 JS gzip 195.3 → 189.5 KB；`qr-svg-3.8.1.png` 目视二维码清晰、控制台 0 报错。
- 升版：网页版 3.8.0→3.8.1（修订位）；技能内核 1.18.4 不动。未发包、未部署、未发布（线上仍网页版 3.7.0 / 内核 1.18.4）。
- 文档：`skill/references/web-ui.md` 同步二维码说明与单文件体积沿革。

---

## 网页版 v3.8.0｜ 技能内核 v1.18.4（不动）｜ 2026-12-26｜ 站长共享 API 池接入＋隐藏管理页（仅写代码，未部署）

- 用户需求：除用户自行配 API 外，再增加站长（站长本人）提供的多个 API 供用户免费使用；支持站长换 API、分时段、分使用次数、分地区（按使用者 IP）、一键快速关闭全部自己提供的 API。
- 已确认口径（前序问答）：技术路线 CloudBase 云函数；管理方式 H5 内隐藏管理页；地区按省份白名单；池形态「多家厂商 × 多把 key 统一池」。2026-12-26 CloudBase 授权被取消，用户选「先写代码、暂不部署」。
- 服务端（新增 `server/pool/`，**不进技能包与任何交付件**；`-src.zip` 白名单只含 dist / examples / skill / src）：
  - `core.mjs`（零依赖 Node 18+ ESM）：规则引擎＋转发＋管理接口。配置：总开关、providers[厂商名/接口地址/模型/启用/keys(打码保存、单独启停)]、time(周几＋时段、北京时间、跨午夜)、quota(每 IP 每日 / 全站每日)、region(不限 / 34 省白名单 / 未知省份是否放行)、corsOrigins。
  - 转发：全局轮询分散到各家各 Key；单把 Key 失败（401/403/429/5xx/超时/网络）自动切下一把并冷却（401/403 10 分钟、429 60 秒、5xx/网络 30 秒）；成功后清错、指针后移、记一次用量；SSE 原样透传、客户端断开同步中止上游；服务端强制 model/stream，忽略客户端传的 model/地址/Key。
  - 省份解析：`pconline`（国内、GBK 解码）→ `ip-api`（境外/兜底），短名归一化到 34 省级；缓存（命中 12h、未知 30min）；私网 IP 直接按未知。
  - 管理接口：口令登录（scrypt 哈希、连错 5 次锁 60 秒）换 HMAC 令牌（12 小时）；`state` 只回打码 Key（`sk-••••abcd`）＋用量＋`keyErrors`；`PUT config` 时 Key 留空/打码＝沿用旧值；`kill` 一键全关；`test` 对某服务商现存的 Key 各发一次极小请求测连通。
  - `server.mjs`：自托管单进程（`--port/--host/--data/--set-password`；`POOL_ADMIN_PASSWORD` 首次初始化；没给则随机生成只在控制台打印一次）。
  - `cloudbase/`：CloudBase HTTP 云函数入口（`index.js`／`package.json`／`scf_bootstrap`；`cors:false` 由网关回显）；**代码已写、未联调**，授权后按 README 部署（建 `pool_state` 集合、复制 `core.mjs`、配 `TCB_ENV/CLOUDBASE_APIKEY/POOL_ADMIN_PASSWORD`、网关加匿名路由、主站域名入安全域名）。
  - `test.mjs`：16 组核心自测（假上游）全过；`smoke-browser.mjs`：真起池服务＋Edge 无头端到端 10 项全过（管理页登录/加厂商与 Key/打码保存/连通测试/一键全关再开/改次数/问AI 走共享池流式回复/余量 5→4/零脚本错误）。
- 网页端：
  - 新增 `src/core/apiPool.ts`：地址取值 `?pool=`（仅本次）＞本机覆盖＞`POOL_API_BASE`（**留空＝未接入**，本次即留空）；`fetchPoolInfo`（4 秒超时、失败记 offline）、`streamPoolChat`（SSE 解析、JSON 兜底、错误码 `pool_*`）、`poolReasonText`。
  - `src/core/aiAsk.ts`：渠道优先级改为 **用户自己的 API ＞ 站长共享池 ＞ 平台免费通道**；平台免费次数改为在 `askAi` 真正走平台分支时扣（新增 `free_quota_exhausted` 错误码与文案）；站长池任何不可用（关闭/时段/地区/次数/连不上/上游故障）静默回退平台通道；`pushPiece` 拆出 `showVisible` 复用。
  - `src/components/AiAskPanel.tsx`：挂载与每次提问后刷新池状态；池可用时页脚「站长共享通道 · 今日还可问 N 次」并隐藏免费通道黄条；不可用时页脚保持免费余量并附原因；预检改为 `!poolOk && !poolPending` 才按本地免费次数拦人。
  - 新增 `src/components/PoolAdmin.tsx` ＋ `src/index.css` 的 `.pa-*`：隐藏管理页（口令登录 → 总开关/一键全部关闭/重新开启、今日用量与 Top IP/各省、多厂商×多 Key 池增删改与上移下移、测试连通、分时段、分次数、34 省白名单与未知放行、保存/放弃修改条）；配色全走四主题变量。
  - `src/App.tsx`：新增保留路由 `__pool-admin__`，地址带 `?admin=pool` 或 `#pool-admin` 进入（不在任何导航露出），不占底栏高亮。
- 升版：网页版 3.7.0→3.8.0（加功能升次位）；技能内核 1.18.4 不动（本次无技能逻辑改动，未发包）。
- 文档：新增 `server/pool/README.md`；同步 `skill/references/web-ui.md`（路由表补 `__share__`/`__pool-admin__`、问AI 渠道与页脚、两个新存储键、单文件体积实测 209.7 KB）；README 版本表/内核沿革未动（内核号未变）。
- 验证：typecheck 通过；build / build:single 通过；`check.ts` FAIL 0 / WARN 0（单文件 gzip 209.7 KB ≤ 210，余量约 0.3 KB）；`node server/pool/test.mjs` 16 组全过；`node server/pool/smoke-browser.mjs` 10 项全过；管理页截图目视正常（上下两屏）。**未部署、未发布**（线上仍为网页版 3.7.0 / 内核 1.18.4）。

---

## 网页版 v3.7.0｜ 技能内核 v1.18.4｜ 2026-12-24｜ 1:1 复刻分享弹层与独立分享页（收尾 2026-12-25）

- 用户口令：学习 `https://zhiwei-legal-dd.app.workbuddy.host/?sharecode=CXGTI72IOR` 的分享并 1:1 复刻；确认两套全复刻（底部分享弹层＋独立「享 · 分享」页）、视觉 1:1 暖纸＋金、全功能真做、网页 3.7.0＋内核 1.18.4。
- 新增 `src/core/shareSheetData.ts`：分享上下文（按当前路由与报告条目现算）、四大图样式规格、CSV/JSON 文档、5 类导出（MD/CSV/JSON/HTML/打印 PDF）、文件基名。
- 新增 `src/core/sharePoster.ts`：三种分享图画布（深蓝报告卡 1080×1440、暖白速查卡 1080×1440、长图清单 1080×≥1920）、二维码码卡 PNG（760×900）、圆点模块＋中心「法」字标二维码绘制。
- 新增 `src/components/ShareSheet.tsx`：底部分享弹层（8 行分享：复制文本／存长图卡片／海报＋二维码／复制分享链接／二维码／发给微信好友／分享到朋友圈／系统分享；3 种图样式按钮；5 个导出按钮；取消与提示）、海报预览/保存弹层、二维码码卡弹层、微信右上角指引。
- 新增 `src/components/SharePage.tsx`：独立 `__share__` 页（大标题「享 · 分享」＋三步卡片：分享图＋文案／网页版扫码／导出与归档＋底部脚注），复用同套弹层与导出。
- 接线 `src/App.tsx`：顶栏新增「享 分享」按钮唤起弹层；底部「更多」菜单加「分享」入口；`__share__` 路由归「更多」高亮；`src/index.css` 新增 `.wb-share-scope` 局部暖纸＋金样式（不污染全站主题），桌面端居中模态，遮罩锁滚动。
- 缺陷修复：
  - `safeFilename` 扩展名为空时不再补尾点（此前导出出现 `…_0159..md`）；`ReportBuilder` 的 `download` 改传 `'html'`。
  - `drawQr` 保存并恢复画布状态：内部画中心字标曾把 `textAlign` 留成 `center`，导致二维码右侧文字以中线居中压回码面（弹层与三种海报共用根因）。
  - 深蓝报告卡二维码区固定贴底、汇总条不越过底部区；纸本卡明细按可用高度裁剪并提示剩余项；长图清单按行数抬高底部基准。
  - 非报告页（首页等）分享图点亮点的标签「·」改为短标签（规模／领域／输出／隐私）。
- 升版：内核 1.18.3→1.18.4（patch）；网页版 3.6.1→3.7.0；重建四件套并同步下载页三件。
- 验证：typecheck、build、build:single、release 全绿；check.ts FAIL 0 / WARN 0；puppeteer 冒烟通过（弹层 8 行／3 图／5 导出、海报 1080×1440×2＋1080×1920、二维码 224、MD 导出文件名无双点、分享页三步＋无横向溢出、0 报错）；三张海报全尺寸目视无重叠。未发布（线上仍为网页版 3.6.1／内核 1.18.2）。

---

## 技能内核 v1.18.3｜ 网页版 v3.6.1（不动）｜ 2026-12-24｜ 构建侧适配层

- 用户定口径（两轮确认）：对象为本技能包，结构选「构建侧适配」——内部一套通用源＋`adapters/<平台>/`，出包时合成现有三件对外交付；不做分发侧适配目录（单包内不放 `platforms/`）；仅重构构建，对外交付形态不变（`adapters/` 放项目根）。
- 理由：当前真实宿主差异仅 `SKILL.md` 的 `name` 一行（中文 `display_name` vs ASCII `name`），分发侧目录会与「name 安装前静态校验、单入口、只允许一个目录」冲突；构建侧消除三包重复维护且对外零影响。
- 新增 `adapters/index.mjs`（加载 spec、合成通用源、校验打包产物）、`adapters/workbuddy/spec.mjs`（顶层 `<SLUG>/`＋真源 frontmatter）、`adapters/universal/spec.mjs`（扁平＋compat frontmatter＋显示名双写）、`adapters/README.md`。
- `maint/tools/build-release.mjs`：移除内联 `compatSkillMd` / `SHORT_DESC` / `assertDisplayName` / `verifyFlat`，改由适配层合成 `.skill` 与 `.zip`，并新增同步 `landing-skill/downloads/` 三件（`.skill`、`.zip`、`-universal.zip`），消除三包重复维护；`copyDir` 统一从 `adapters/index.mjs` 引入。
- 对外交付不变：主包 `.skill`＋`.zip`（中文 `display_name`）＋`-通用版.zip`（英文 `name`），沿用《10-多平台接入.md》§1；下载页三按钮、中文四段式落盘名、埋点与 ZW_PACK 内嵌 37 文件精简包均不动。底线保留：开发侧与分发包分离、`.fp-manifest.json` 逐包指纹校验；等出现 3 个以上真实宿主差异再扩充适配层。
- 顺带修复构建环境缺陷：`skill/scripts/make-assets.py` 的 `vgrad` 在整机内存紧张时分配 1600×4800 float32 数组失败（29.3 MiB），改为按 128 行分块计算；实测三种尺寸与整块算法输出逐字节一致。
- 升版：内核 1.18.2→1.18.3（`bump-version.mjs patch` 30 锚点＋沿革表摘要），网页版 3.6.1 不动。
- 验证：typecheck、build、build:single、出包四件全绿；`check.ts` FAIL 0 / WARN 0；`SHA256SUMS.txt` 4/4 OK；新包与 1.18.2 两件条目清单均 42 项相同、frontmatter 键集合相同，仅 10 个版本相关/资产脚本文件变化；下载页 `.skill`／`.zip` 与 release `.skill` 同指纹，`-universal.zip` 与 release `.zip` 同指纹。`check-dev-rules.ts` 剩 3 处历史遗留禁用字符，本次 0 新违规。未发布。

---

## 网页版 v3.6.1｜ 技能内核 v1.18.2（不动）｜ 2026-12-23｜ 推广块底色与边框跟分享卡统一

- 用户要求「底色与分享卡底色一致」，两问确认后选「底色＋边框全统一」。
- 改动：`src/index.css` 的 `.wb-invite` 由 `background: var(--surface)`＋`1.5px solid #2f6bff`＋`border-radius: 10px` 改为与 `.share-bar` 完全一致的 `background: var(--rose-bg, #fff6f7)`＋`1px solid var(--rose-border, #f0aeb8)`＋`border-radius: var(--radius-sm)`，深浅色主题都跟随变量；二维码白底与蓝色按钮保持不动。
- 升版：视觉修正升修订位 3.6.0→3.6.1，内核 1.18.2 不动。未发布。

---

## 网页版 v3.6.0｜ 技能内核 v1.18.2（不动）｜ 2026-12-23｜ 关于页分享卡加 WorkBuddy 邀请推广

- 用户提供截图与邀请链接，要求把 WorkBuddy 推广合并到关于页分享卡中。
- 改动：新增 `QR_WORKBUDDY_INVITE` 二维码常量（`src/assets/qrDataUrl.ts`），`DesktopAbout.tsx` 在分享卡底部追加蓝色推广块「WorkBuddy · 注册领 2000 积分」＋说明＋「用邀请链接注册 →」＋「复制链接」（带复制反馈），指向 `https://www.workbuddy.cn/events/invite?inviteCode=0z6x30fz65`；`index.css` 新增 `.wb-invite` 样式。首页不动。
- 验证：typecheck、build、build:single 全绿；浏览器实测推广块在分享卡内、二维码与链接正确、复制按钮反馈正常、版本 V3.6.0。未发布。

---

## 网页版 v3.5.0｜ 技能内核 v1.18.2（不动）｜ 2026-12-23｜ 关于页下载卡并入分享卡

- 用户反馈「下载卡合并到分享卡中」（附关于页截图）。
- 改动：给 `SkillShare` 增加可选底部插槽 `children`，关于页 `DesktopAbout.tsx` 把下载说明与网页版／技能包两个二维码卡移入分享卡底部，用虚线分隔；去掉「下载本网页」独立标题。首页 `HomePage.tsx` 保持现状不动。
- 验证：typecheck、build、build:single 全绿；浏览器实测关于页分享卡内含两个二维码与主备站链接、「下载本网页」标题 0 残留，版本 V3.5.0。未发布。

---

## 网页版 v3.4.0｜ 技能内核 v1.18.2（不动）｜ 2026-12-22｜ 教程页重写为手把手实操

用户反馈「教程 tab 要优化，写清楚真正的怎么用」。四问确认方向：场景化手把手＋覆盖全部 tab＋删安装说明＋更新已变化功能；主线和细节追问定为：两个场景都要、一条主线＋tab 速查、下载入口留一句话＋链接。

- `DesktopTeach.tsx` 整体重写：删原「五步入门」（为什么/怎么做/最容易错理念式）与「装法三步」「微信提示」，改为两条手把手主线——主线一财产案件受理费（找到计算器→填标的额→开始测算→读懂结果→发出去），主线二离婚案件（选非财产案件受理费→选离婚→填涉及财产争议金额看顶部同步）；每步写清点哪、填什么、看什么，按钮名按界面真实文案。
- 新增「六个 tab 各能干嘛」速查（算/报告/问AI/查/导航/更多），报告写明只存本机、问AI 写明拍照传文件语音＋计划卡片跳转、导航写明 24 站点按场景分组筛选；末尾留技能版下载一句话＋下载页主站链接。
- `index.css`：删旧 `pc-teach-grid/step/no/tx/install` 样式，新增 `tc-steps/step/step-no/step-body/step-note/tabs/tab/cta`；宽屏双栏、窄屏单栏，沿用主题变量。未动废弃的 mobile.css（MobileLanding 不用）。
- 升版：网页版 3.3.0→3.4.0（改结构升次位），内核 1.18.2 不动。

## 网页版 v3.3.0｜ 技能内核 v1.18.2（不动）｜ 2026-12-22｜ 算页首页拿掉登录卡片

用户截图「算」首页，要求把这个登录卡片（「使用 WorkBuddy 登录」按钮＋「登录后报告自动上云」说明）从该页面拿掉。两问确认：范围选「只从这个页面拿掉」（非移走、非全站移除），并已知后果——全站不再有登录入口，报告只在本机、不再读取云端，云功能实际停用。

- `App.tsx`：`HomeHub` 的 `authSlot` 由 `<AuthBar…/>` 改为 `null`，首页不再渲染登录条；删除 `AuthBar` 组件 import（仅留 `SyncStatus` 类型供云逻辑用）。
- 账号恢复（`restoreAuth`）与报告云读写逻辑**保留在 App 层未删**，`setSignedIn/setAuthName/setAuthError/setSyncStatus/setSyncMessage` 写入侧照旧执行（从 `useState` 解构里忽略读取侧，规避 `noUnusedLocals`），只是不再在首页露出。要恢复入口：把 `authSlot` 传回 `AuthBar` 即可，改动可逆。
- 未动 `MobileLanding.tsx`：当前主站走 `App.tsx` 单架构，MobileLanding 为已弃用的双份界面（`mobile.tsx` 注释已说明）。
- 升版：功能调整升次位 3.2.0→3.3.0；只改 src，内核 1.18.2 不动。用户未发发布口令，本次只改本地不发布。

## 网页版 v3.2.0｜ 技能内核 v1.18.2（不动）｜ 2026-12-22｜ 涉及财产争议金额并入标的额双向同步＋卡片缩小

用户实测反馈两点：(1) 非财产案件（离婚）页填了「涉及财产争议金额」50，顶部「案件标的额」仍是 500000、没同步；(2) 折叠后的金额卡片还是太高。

- **双向同步**：`core/calculators/litigation/non-property-fee.ts` 的 `propertyAmount` 字段加 `isCaseAmount: true`。判定按字段自报家门（`caseAmountField` 找 `isCaseAmount`），此前该字段无标记，故与顶部各算各的。加标记后本页并入全标的额共用：填这里回写全局、全局改了带到这里，受理费/律师费/诉讼成本等共用页同步跟着变（用户已确认接受此副作用）。只改 src 计算器定义，技能内核 CLI 不用 UI 标的额共用概念、不受影响。
- **卡片缩小**：`index.css` 整体收紧 `.amount-bar` 内边距（14/18→10/14）、输入框字号（18→15）与宽度（260→220）、工具按钮 padding（3/10→2/8）；折叠态在原有隐藏快捷金额与说明块基础上，再把说明行 `.amount-bar-label span` 一并藏起（展开态显示），卡片压到约 110px。移动端/media、首页入口、桌面 hero 的同类 padding 同步收紧。sticky 逻辑未动。
- 升版：加功能升次位 3.1.0→3.2.0；只改 src，内核 1.18.2 不动。用户未发发布口令，本次只改本地不发布。

## 网页版 v3.1.0｜ 技能内核 v1.18.2（不动）｜ 2026-12-22｜ 案件标的额卡片加折叠按钮

用户发来视频（合同审查精灵 H5 里嵌法律计算器，快照 v1.18.1），指出「法律计算器中的那个快速测算挡住了」。核帧确认：`.amount-bar` 吸顶（`position: sticky; top: 0`）＋快捷金额两排＋说明把卡片撑高，小屏里压住下方「开始测算」与计算参数。用户选「加个折叠按钮」、默认状态「记住上次状态」。

- `components/AmountBar.tsx`：卡片右上角加「收起/展开」按钮（`aria-expanded`）；收起后隐藏快捷金额与说明、只留标题＋输入框＋复制粘贴清除＋操作反馈；展开/收起状态存 `localStorage` 键 `legal-calculator.amount-bar.collapsed`，默认展开，隐私模式禁用存储时本次仍生效。
- `index.css`：`.amount-bar-toggle` 绝对定位右上角；`.amount-bar.collapsed .amount-bar-presets/.amount-bar-note { display: none }`；首页入口 `.main-inner > .amount-bar` 由 `static` 改 `relative`（仍不吸顶，但提供按钮定位上下文）；`.amount-bar-main` 右留 46px 给按钮，避免窄屏说明文字被压。sticky 本身即绝对定位参照，未改动主吸顶逻辑。
- 升版：加功能升次位 3.0.0→3.1.0；只改 src 界面、未动包内文档，内核 1.18.2 不动。用户未发发布口令，本次只改本地不发布。

## 网页版 v3.0.0｜ 技能内核 v1.18.2｜ 2026-12-21｜ 不再分随身版，统一 H5 单产品

用户定调：「不分随身版了，法律计算器大全就是以适配 H5 为主，网页版能适配」。四层确认全选——口径 + 入口 + 云打通；随身版应用彻底取消发布；升版按改结构升主位（网页版 2.2.0→3.0.0）；内核因包内文档与代码随改、随包修订 1.18.1→1.18.2（计算逻辑与数据一字未动，门禁按「改了包内文件必升版」强制）；推广物料重出。

- **口径**：`core/skillPromo.ts` 分享范围由「技能版 / 网页版 / 随身版」三选一改「技能版 / 网页版」二选一，删 `PROMO_MOBILE`；推广文案「三种打开方式」→「两种」、三链接→两链接、①②③→①②、`SkillShare` 两处提示文案同步。网页版文案注明「H5 适配手机，即原随身版入口」。
- **入口**：随身版线上应用（legal-calc-mobile，sharecode XRDPVSG335）彻底取消发布；`dist-mobile` 仅为本地手机专版构建能力保留，不再单独对外部署。推广物料二维码改指主站：`make-grid.mjs` 网页版码 → H7T3ASDJM6、`make-poster.mjs` 手机门面页码重生成指向主站、sharecode 文本改 H7T3ASDJM6、九宫格脚注版本 v1.15.4→v3.0.0、海报输出改 v3.0.0。三张二维码解码验证均指向主站。
- **云打通**：`cloud/config.ts` 删 MOBILE 配置与 `VITE_CLOUD_VARIANT` 判断，只留一套云环境（主站 publishableKey），所有入口报告按同一账号互通；`vite.config.ts` 去掉变体注入；`mobile.tsx` 注释同步。代价：原随身版云环境历史报告不可再读（用户已确认接受）。
- **注释口径**：组件/CSS 注释里的「随身版」按「移动端」统一（描述性注释，非史实）；CHANGELOG / RELEASE_NOTES 历史条目里的「随身版」是当时记录，保留不改。
- 用户仍待拍板（不影响本次）：更多作品名称与链接、登录按钮颜色。

## 网页版 v2.2.0｜ 技能内核 v1.18.1｜ 2026-12-21｜ 主题改用知薇色卡四套

用户连说两版皮肤「很丑很丑」，明确「重新搞、再随机、不考虑谁用谁写的，只考虑知薇的心情和人设随机搞四套」。查知薇人设（知微甚小、知性温和、爱美学旅行太极摄影、上海姑娘）与她自己的推广色卡（`向导式技能开发助手/references/14` 色轴 10 套），从中选四套有出处合人设的：纸金（默认，色轴 1 主题色 `#FBF8F2`+`#B8894A`，知薇本命色）/ 青花（色轴 3 青花瓷 `#F1F6FA`+`#2E5E8C`）/ 竹影（色轴 6 竹影 `#F2F7F1`+`#4E7C5E`）/ 夜金（色轴 2 深底金 `#111C2E`+`#E3B25E`）。四套全量变量重写，印章改回宋体配传统知性，切换器名称/色标、`mobile.html` theme-color、web-ui.md 主题表同步。键名沿用 teal/violet/crimson/gold，老用户无需清缓存。次位升版 2.1.0→2.2.0，内核随包修订 1.18.0→1.18.1。

## 网页版 v2.1.0｜ 技能内核 v1.18.0｜ 2026-12-21｜ 主题皮肤重做：清雅现代四主题

用户指出皮肤「好丑」，四项确认：清雅现代方向、四套全改、字体字重 + 圆角阴影 + 间距留白一起调。四主题由纸金青系改为冷调高级灰底 + 单一沉稳主色：黛青（默认 `#2E6E72`）/ 靛蓝（`#3C628F`）/ 赭石（`#9A6047`）/ 墨夜（`#7BA9B0`），去掉土金棕印章与粉色底块；`--gold` 选中金线改取主题主色，`--rose-*` 改取主色浅底浅线。键名沿用 teal/violet/crimson/gold，老用户无需清缓存。质感：印章改无衬线字重 600、标题正文加字距、输入框数字 `tabular-nums`；圆角 14→12 / 10→9，阴影减轻，内容区左右留白 12→14px、卡片间距 16→18px。次位升版 2.0.3→2.1.0 / 1.17.3→1.18.0。

## 网页版 v2.0.3｜ 技能内核 v1.17.3｜ 2026-12-20｜ 底部 tab 顺序调整与醒目度强化

用户截图指出 tab 顺序应为「算 / 报告 / 问AI / 查 / 导航 / 更多」，且样式不够醒目；四项全选（图标更大更粗、底栏加高加分隔、选中态加强、文字加大加粗），两处都改。修订位升版 2.0.2→2.0.3 / 1.17.2→1.17.3。

### 改动
- `src/App.tsx`：`MAIN_TABS` 顺序由 算/问AI/查/导航/报告 改为 算/报告/问AI/查/导航；「更多」仍在末位。高亮映射 `activeTabOf` 未动。
- `src/index.css` 手机底栏：56→64px；图标 16→21px 加粗、标签 10.5→12px 加粗、未选中色 `--text-3`→`--text-2`；项间 1px 分隔线；选中态金色短线（`::before`）＋浅色胶囊底（`::after`，`z-index:0`，子元素相对定位 z-index:1 防盖）；徽标 14→16px；顶栏阴影轻微抬起；更多浮层底距同步 64px。
- 桌面 ≥900px 竖栏：行高 46→52px、图标 20px、列宽 236→215px（实测）；选中金线改左侧竖线，胶囊底关闭；与手机端风格统一。
- `skill/references/web-ui.md` 页面地图与界面设计同步。

### 验证
- typecheck 通过；三产物构建通过；puppeteer 手机 390×844 与桌面 1440×900 实测：两处顺序均为 算/报告/问AI/查/导航/更多、点报告高亮跟随、底栏 64px、图标 21px、文字 12px、0 页面错误、无横向溢出；两张截图目检醒目度达标。

## 网页版 v2.0.2｜ 技能内核 v1.17.2｜ 2026-12-20｜ 关于页按主次位序重排

用户根据截图指出分享应在下载之上，顺序应为「分享本网页 / 下载本网页 / 更多作品」。三项确认：更多作品先占位待链接、只改关于页、分享标题改「分享本作品」。修订位升版 2.0.1→2.0.2 / 1.17.1→1.17.2。

### 改动
- `src/components/DesktopAbout.tsx`：顺序由「声明 → 下载 → 分享」改为「声明 → 分享本作品 → 下载本网页 → 更多作品」。分享卡片从下载区里独立出来，标题传给 `SkillShare` 的 `label`；新增 `.about-more-works` 占位卡（文案固定「更多作品整理中，链接确定后补充」，不编造链接）。
- `src/components/SkillShare.tsx`：加可选 `label` 参数，默认仍是「分享本技能 · 推荐给同行」，故「算」页不受影响；关于页传「分享本作品 · 推荐给同行」。
- `skill/references/web-ui.md` 关于页条目同步。

### 验证
- typecheck 通过；三产物构建通过；puppeteer 手机 390×844 实测关于页四块顺序正确、分享标题与二维码正常、无横向溢出；算页分享标题仍为默认、首屏完好；0 页面错误。

## 网页版 v2.0.1｜ 技能内核 v1.17.1｜ 2026-12-20｜ 修正「算」页首屏：照旧版侧栏那一屏复刻

用户对照线上 V1.25.0 手机截图指出「这个才是主页」——圈出的是旧版侧栏滑出后的品牌 / 登录 / 搜索 / 报告中心 / 分类树。三项确认：主页照这屏内容做；顶栏简化 + 内容区完整；图标排只留底栏；其余块全保留挪下方。属缺陷修复，网页版 2.0.0→2.0.1、内核 1.17.0→1.17.1（均修订位）。

### 改动
- 新增 `src/components/HomeHub.tsx`：首屏白卡片，印章「法」+ 名称 + 工具数 + 版本胶囊 → WorkBuddy 登录条（App 单一真源 AuthBar 从顶栏移来）→ 搜索框（输入即出匹配项）→ 报告中心高亮入口（带条数）→ 7 大类折叠树（默认只开第一组，点项进详情）。类名一律 `.hub-*`，不与侧栏 `.nav-*` 冲突。
- `src/App.tsx`：顶栏去掉登录条与版本胶囊，只留小印章 + 名称 + 主题把手；「算」页首位挂 `HomeHub`。
- `src/components/HomePage.tsx`：删掉棕色渐变 `.pc-hero`（品牌与报告入口已由首屏接管），标的额 `AmountBar` 以 `.hub-amount-wrap` 原样保留在下方；关于 / 查一下 / 一键测算 / 分类 / 汇总 / 声明 / 下载与 `DesktopCalc` 全部未动。
- `src/index.css` 追加 `.hub-*` 首屏样式；`skill/references/web-ui.md` 页面地图与界面设计同步。

### 验证
- typecheck 通过；三产物构建通过；puppeteer 手机 390×844 实测：首屏元素齐全、搜索 4 命中、分类树进详情、下方块仍在、0 页面错误、无横向溢出；截图目检与旧版侧栏神似。

## 网页版 v2.0.0｜ 技能内核 v1.17.0｜ 2026-12-20｜ 页面架构重构：主站/随身版合一为知薇式 H5

按用户确认的三项决定实施：① 主站与随身版合一；② 视觉基调改知薇纸金青系；③ 底栏 5 主 tab + 更多浮层。参照物为知薇工坊 H5 源码（`C:/Users/ADME/WorkBuddy/2026-12-08-15-11-14/工作区/知薇工坊-H5/index.html`）与老皇历单文件（`E:/Downloads/SKILL技能/老皇历-2026-2027-单文件.html`）。网页版升主位（1.25.0→2.0.0，架构重构），技能内核升次位（1.16.14→1.17.0，四件套内的网页资源随包更新）。

### 改动
- `src/App.tsx`：弃用左侧 `Sidebar` + 手机汉堡抽屉 + 右下角两个悬浮球（`ai-fab`/`report-fab`），改为 H5 壳——顶栏 `.topbar`（印章「法」+ 品牌 + 版本胶囊 + 登录位 + 主题把手）+ 单视图 `.app-view` + 底栏 `.tabbar`（算 / 问AI / 查 / 导航 / 报告 + 更多浮层收纳教程、关于）。报告从悬浮球升为一级 tab 并带条数徽标；计算器详情页归「算」高亮，教程/关于归「更多」高亮；统一 `go()` 出口切页时收浮层。业务逻辑（45 计算器、报告、云同步、分享、问AI 预填、多方案比对）一行未删，只换壳。
- `src/main.tsx` / `src/mobile.tsx`：两入口都渲染同一个 `App`；`ThemeSwitcher` 从外层移到顶栏内（只渲染一次）；`mobile.tsx` 不再 import `mobile.css` 与 `MobileLanding`。`mobile.html` 只换 `theme-color`。
- `src/index.css`：末尾追加 H5 壳样式（`.app-shell` 三行 grid + 900px 两列断点、`.topbar/.brand/.seal/.tabbar/.tab/.more-menu/.more-backdrop`）与纸金青四主题变量覆盖（键名不变，只换值，老用户 `lc-theme` 继续有效）：水绿 `#FDFBF7/#B8894A/#4A7C74`、陈宣、海棠、墨竹夜间；主题把手从右侧竖排改顶栏胶囊；圆角 12→14。
- `src/components/ThemeSwitcher.tsx`：四主题显示名/色值改为水绿/陈宣/海棠/墨竹。
- 文档：`skill/references/web-ui.md` 三产物表、页面地图、固定层、主题表、断点、体积沿革同步；`dev/CHANGELOG.md` 本条；`release/RELEASE_NOTES-v1.17.0.md` 新建。

### 验证
- typecheck 0；三产物重建；单文件 gzip 191.35 KB（≤210）。
- puppeteer 轻量冒烟（主站手机 390×844 / 主站桌面 1440×900 / 随身版手机）：顶栏印章、6 个 tab、更多浮层开合、教程/问AI 切换、主题切墨竹均通过；无页面错误、横向溢出 0；桌面底栏实测 236px 宽、left 0、top 60（左侧竖栏生效）。
- 核心路径补测：计算器详情（搜索「诉讼费」→ 案件受理费，7 个输入框、22 个按钮）、报告 tab、导航 tab（24 张卡）均正常。
- `h5-smoke.mjs` / `h5-paths.mjs` 留在 `maint/tools/` 供后续回归。

---

## 网页版 v1.25.0｜ 技能内核 v1.16.14｜ 2026-12-20｜ 问AI 支持拍照 / 本地 / 拖拽 / 粘贴上传与语音输入

问AI 从纯打字升级为多模态输入：图片（看图）、文本文件与 PDF（本地提字）、语音（浏览器识别 + 录音转写）。网页版升次位（1.24.1→1.25.0），技能内核升修订位（1.16.13→1.16.14，参考文档同步）；单文件 gzip 上限按用户 2026-12-20 确认放宽 185→210 KB。

### 新增
- `src/core/aiFiles.ts`：附件处理（全在本机，不上传本站）——图片 canvas 压到长边 1280px JPEG（白底）+ 160px 缩略图；文本文件（.txt/.md/.csv/.json/.log）读前 2000 字；**自写轻量 PDF 提字器**（不引库）：`DecompressionStream` 解 FlateDecode / raw deflate、ASCII85 解码、按 `/Length` 精确切流（去尾部换行）、可打印比例过滤排除字体/图片二进制流、合并并择优匹配 ToUnicode CMap（每个字体一个 map 取命中率最高）、无 CMap 时按 UTF-16BE 启发式（控制字符判据）出中文、扫内容流全部字符串（支持 `[(字)-20(字)] TJ` 数组）、Td/TD/T* 补换行；扫描件/加密 PDF 抛 `PdfNoTextError` 提示改拍照/截图；同样 5 个上限与错误文案 `attachErrorText`；`recordAudio()`（MediaRecorder）+ `transcribeAudio()`（`POST {baseUrl}/audio/transcriptions`，whisper 兼容，默认 whisper-1，可配转写模型）。
- `src/core/aiVoice.ts`：Web Speech API（SpeechRecognition / webkitSpeechRecognition）中文识别封装：`speechSupported()` / `startSpeech()`（边说边回调、手动停或自然结束回调终稿）/ `speechErrorText()`（not-allowed / network / audio-capture / no-speech / language-not-supported 翻人话，并提示可改用录音转写或手机键盘语音）。
- `src/core/aiAsk.ts`：`AskAiParams.attachments`；`buildMessages` 支持多模态——图片以 OpenAI 兼容 `{type:'image_url', image_url:{url}}` 随用户消息发出，文本/PDF 文字拼进用户消息（`【附件 文件名】`）；`pickModel(signal, needVision)` 带图时只挑 `supportsImages` 或 `capabilities.vision` 的模型，没有抛 `AI_NO_VISION`（并计入 `isFreeChannelBlocked`，提示配视觉模型）；`CustomApiConfig.asrModel` 随 `legal-calculator.ai-api` 存取；自配 API 400/422 报 `custom_badreq`（提示换视觉模型或附件超长）。
- `src/components/AiAskPanel.tsx`：输入区工具条「📷 拍照（`capture=environment`）/ 🖼 图片/文件 / 🎤 语音（+ 已配 API 时「⏺ 录音」）」；附件预览条（缩略图 / 文件名·字数 / ✕）；整面板拖拽（`.ai-drop` 覆盖层）；输入框粘贴截图（ClipboardData items）；用户消息显示缩略图或文件 chip；会话恢复带缩略图；配置面板新增「转写模型」一行与说明；「我的 API」清空/保存兼容 asrModel；卸载时停语音与录音。
- 样式：`index.css` 追加 `.ai-compose / .ai-atts / .ai-att* / .ai-tools / .ai-tool / .ai-msg-att / .ai-msg-file / .ai-drop` 等（`.ai-panel` 加 `position: relative`）；`mobile.css` 随身版工具条换行与提示独占一行。
- 门禁：`check.ts` 单文件 gzip 上限 185→210 KB（沿革写明）；`web-ui.md` 问AI 模块、对话面板与体积沿革同步。

### 验证
- 自写 PDF 提字器：reportlab 生成的中文（无 CMap UTF-16BE）与英文 PDF 均提取成功；真实 PDF 按体积均匀抽检 16 个：15 个成功（含税务证明、合同文本，10~90ms），1 个失败（为正常提示），加密 PDF 正常拒绝。
- typecheck 0；三产物重建；单文件 gzip 185.7 KB（≤210）；`check.ts` FAIL 0 / WARN 0。

---

## 网页版 v1.24.1｜ 技能内核 v1.16.13｜ 2026-12-20｜ 网址导航场景按钮按命中条数从多到少排列

场景筛选按钮由固定流程序改为按命中条数降序（同数保持流程原序），条数固定不随搜索/分组变化。网页版升修订位（1.24.0→1.24.1），技能内核升修订位（1.16.12→1.16.13，参考文档同步）。

### 调整
- `src/core/siteNav.ts`：新增 `sceneLinkCount()` 与 `NAV_SCENES_BY_COUNT`（`NAV_SCENES` 按命中条数降序稳定排序：查法条与案例 8、算钱与算期限 8、立案起诉 5、查企业主体 5、调解与法援 5、开庭与举证 4、申请执行 3）；`NAV_SCENES` 保留流程原序。
- `src/components/SiteNav.tsx`：上排「按场景」按钮改渲染 `NAV_SCENES_BY_COUNT`；「全部场景」仍排最前；选中态、计数与联动逻辑不变。
- `skill/references/web-ui.md`：导航模块与随身版描述同步排序口径。

### 验证
- typecheck 0；三产物与四件套重建；`check.ts` FAIL 0 / WARN 0（单文件 gzip 在 185 KB 上限内）。

---

## 网页版 v1.24.0｜ 技能内核 v1.16.12｜ 2026-12-20｜ 网址导航新增按场景筛选（与分组并存可叠加）

在已上线的网址导航页（6 组 24 站）上，按办案流程加一维「场景」筛选；网页版升次位（1.23.0→1.24.0），技能内核升修订位（1.16.11→1.16.12，参考文档同步）。

### 新增 / 调整
- `src/core/siteNav.ts`：新增 `NavScene` 类型与 `NAV_SCENES`（7 个场景：立案起诉、查法条与案例、开庭与举证、申请执行、查企业主体、算钱与算期限、调解与法援）；24 条链接各加 `scenes` 数组（一条可归多场景；各场景命中数：立案 5 / 查法条案例 8 / 开庭举证 4 / 执行 3 / 查企业 5 / 算钱算期限 8 / 调解法援 5）。
- `src/components/SiteNav.tsx`：搜索下新增两排筛选——上排「按场景」（全部场景 + 7 个场景 chip，带命中条数），下排「按分组」（保留原 6 组，数量按当前场景计算，0 条置灰禁用）；两排与搜索三者可叠加；切场景时已选分组在该场景为 0 条自动退回「全部分组」；空态文案带当前场景名。
- `src/index.css`：新增 `.sitenav-scene-row/.sitenav-group-row/.sitenav-chip-label/.sitenav-chips/.sitenav-chip-n/.promo-chip.off`。`src/mobile.css`：随身版两排筛选收紧（`.ml-nav .sitenav-*`）。
- `skill/references/web-ui.md`：导航模块与随身版描述同步场景筛选。

### 验证
- typecheck 0；三产物重建；`check.ts` FAIL 0 / WARN 0（单文件 gzip 实测见发布记录，仍在 185 KB 上限内）。

---

## 网页版 v1.23.0｜ 技能内核 v1.16.11｜ 2026-12-20｜ 新增「网址导航」页（6 组 24 个外部实用站点）

参考聚法导航 / 法之易 / 诉讼在线导航 / 律站法律工具的共性（按办事场景分组、每条一句用途、标注属性、外链新窗），网页版升次位（1.22.1→1.23.0），技能内核升修订位（1.16.10→1.16.11，参考文档同步）。

### 新增
- `src/core/siteNav.ts`：6 组 24 条外部站点——法源与法规（5）、案例与裁判（3）、立案与诉讼服务（4）、执行、资产与主体（4）、办案计算与法律工具（3）、通用计算与公开数据（5）；每条含名称 / 网址 / 一句用途 / 标签（官方 20、工具 3、免费 1）；2026-12-20 用 curl + 无头浏览器逐条联网核验，返回 200 才收（gsxt / 信用中国 / 审判流程网等被 WAF 拦截或证书异常的一律不收）。
- `src/components/SiteNav.tsx`：搜索 + 分组 chips 筛选；卡片网格（名称 + 标签 + 用途 + 域名）；每组可挂「本站直达」计算器 chip（诉讼费用、利息、工伤、个税、印花税、差旅、法务成本等，点开进详情页）；外链统一 `target="_blank" rel="noopener noreferrer"`，无埋点；页脚注明核验日期与「以对方页面为准」。
- 入口：主站侧栏新增主入口「☰ 导航」（路由 `__nav__`，RESERVED_ROUTES 同步）；随身版底部 tab 加第 6 个「☰ 导航」（`.ml-tabbar` 5→6 列均分，`.ml-nav` 单列卡片 + 底部留白）。
- 样式：`index.css` 新增 `.sitenav-*` 一组（刻意不叫 `.nav-*`，避开侧栏已有 `.nav-group` 冲突）；标签色走 `--primary-soft / --success-soft / --warn-soft` 主题变量，四主题自适应。
- 文档：`skill/references/web-ui.md` 页面地图、随身版 tab 表、模块清单、布局说明与体积沿革同步。

### 未动
- 45 个计算器口径、分享模块、问AI、报告导出逻辑一字未动；无新增依赖、无新增本地存储键。

---

## 网页版 v1.22.1｜ 技能内核 v1.16.10｜ 2026-12-20｜ 文案：「问 AI」统一改称「问AI」

用户要求「AI问改为问AI」；界面各处原写作「问 AI」（带空格），本次统一为「问AI」。网页版升修订位（1.22.0→1.22.1），技能内核升修订位（1.16.9→1.16.10）。
- 界面 4 处出口：`Sidebar.tsx` 侧栏主入口、`MobileLanding.tsx` 底部 tab 与右下悬浮、`App.tsx` 右下悬浮（按钮文案 + aria-label）、`AiAskPanel.tsx` 面板标题，全部「问 AI」→「问AI」。
- 文档：`skill/references/web-ui.md` 同步；源码注释一并对齐。计算口径、分享模块、AI 逻辑一字未动。

---

## 网页版 v1.22.0｜ 技能内核 v1.16.9｜ 2026-12-20｜ 分享模块强化（学知薇工坊：四规格主题分享图 / 二维码卡 / 真 PDF / 一键打包 / 分享历史 / 范围选择）

学习知薇工坊分享模块的做法强化两处分享（测算单分享条 + 分享本技能推广位），网页版升次位（1.21.0→1.22.0），技能内核升修订位（1.16.8→1.16.9）。

### 一、学知薇的四件事与本应用落地

1. **四规格分享图（随当前主题配色）**
   - 新增 `src/core/shareKit.ts`：方图 1:1（1080×1080）、竖图 3:4（1080×1440）、长图 9:16（1080×1920）、A4 单（1080×1528），同一套内容按规格重排（标题 / 合计块或卖点 / 明细或链接 / 二维码卡 / 落款 / 免责声明）。
   - 取色直接读 `getComputedStyle(document.documentElement)` 的四主题 CSS 变量（墨绿 / 紫 / 红 / 灰金夜间），换主题后新出的图自动跟色；不写死四套色板。
   - 新增 `components/ShareModals.tsx` 的 `FigureModal`：规格 chip 切换即时重画，可下载当前规格 PNG 或 A4 PDF。
2. **独立二维码卡**
   - `composeQrCard()`：1080×1350，一码一卡——产品名、标题、二维码、域名、落款与免责声明都在卡上；测算单与推广位两处弹层均升级为卡面预览 + 下载。
   - `makeQrCode()` 改规范：**纯白底黑码、静区 4 模块**（原紫色码点、静区 2 模块），尺寸 640。
3. **A4 单页真 PDF + 打印**
   - `composeFigurePdf()`：A4 规格 canvas → JPEG（0.92）→ 自写单页 PDF（`buildA4Pdf()`，DCTDecode 内嵌，595.28×841.89pt）；新增「📕 下载 PDF」直接下载 `.pdf`，不再只能靠打印另存。
   - `printA4Image()`：隐藏 iframe 载 A4 图、`@page A4` 打印。
4. **一键打包 + 分享历史 + 分享范围**
   - 一键打包：系统分享带图 + 文案 + 链接（`systemShare(imageOnly)`）；手机不支持带图分享时自动复制文案并下载竖图；用户取消不记历史。
   - 分享历史：本机 `legal-calculator.share-history`，最多 12 条（时间 / 方式 / 主题 / 链接），可复制链接、删单条、清空；测算单与推广位共用。
   - 分享范围：分享本技能新增三范围 chips（技能版 / 网页版 / 随身版）——链接、二维码卡、推广图、文案排序都跟着当前范围变。
   - 必填五件沿用：名（产品名）/ 话（文案）/ 链 / 码或图 / 签（落款＋免责声明）；账号、API Key、测算参数与历史记录不进分享（链接仍只放输入，结果现算）。

### 二、两处界面改动

- **测算单分享条 `ShareBar.tsx`**：7 个按钮改为「一键打包 / 复制文本 / 分享图 / 下载 PDF / 发送链接 / 二维码卡 / 打印」；头部加「记录」小按钮（与署名并列）；不再使用旧 `resultCardHtml()` 与 `composePosterPng()`（已删除）。
- **分享本技能 `SkillShare.tsx`**：范围 chips + 当前链接展示 + 「一键打包 / 推广文案 / 推广图 / 二维码卡」；4 个出口与测算单共用弹层组件与历史。
- 一键测算卡片不再向 ShareBar 传 `imageHtml`（`costSheetHtml` 旧 A4 出图入口下线，A4 出图并入四规格分享图 / PDF）；`QuickCalcCard.tsx` 同步去掉引用。

### 三、体积、门禁与文档

- 单文件网页版 gzip 实测 **173.3 KB**（新增分享工具箱与旧海报/结果卡 HTML 出图删除相抵）；按用户 2026-12-20 确认「放宽到 185 KB」，`skill/scripts/check.ts` 上限 175→185 KB（留约 11 KB 余量）；无新增依赖。
- `skill/references/web-ui.md` 同步：分享测算单 / 分享本技能两行重写、补 `legal-calculator.share-history` 键、分享弹层与图片模板约定、体积沿革；未新增功能模块数（仍 13 个）。
- 文件：新增 `core/shareKit.ts`、`components/ShareModals.tsx`；改 `core/share.ts`、`core/skillPromo.ts`、`components/ShareBar.tsx`、`components/SkillShare.tsx`、`components/QuickCalcCard.tsx`、`src/index.css`、`src/mobile.css`。

### 四、本地实测（主站 1440×1000 + 随身版 390×844，puppeteer）

- 四规格图尺寸 1080×1080 / 1080×1440 / 1080×1920 / 1080×1528；竖图、A4 截图目检排版正常、数值完整不截断；紫色主题下重出图变紫色。
- 下载 A4 PNG、二维码卡 PNG 成功；A4 PDF 199,309 B、`%PDF-1.4`、xref 5 个对象偏移逐一核对、`%%EOF` 收尾。
- 一键打包（桌面端兜底）：复制文案 + 下载竖图，toast 正确；历史记 4 条（一键打包 / 二维码卡 / PDF / 分享图）。
- 推广位范围切「网页版」：链接变为网页版链接；推广图弹层标题「推广图 · 网页版」、下载 `法律计算器大全_网页版_竖图.png`；二维码卡标题「网页版 · 二维码卡」。
- 随身版：测算单分享条 7 按钮、分享图 1080×1440、推广位 3 范围与 4 按钮均正常；两站页面错误 0。

---

## 网页版 v1.21.0｜ 技能内核 v1.16.8｜ 2026-12-20｜ 新增「问 AI」对话模块（云 LLM 匿名每日 3 次 + 可配自己的 API + 用完引导）

本轮新增 AI 问答入口，帮不会选计算器/不会填参数的人用大白话直接问；网页版升次位（1.20.0→1.21.0），技能内核升修订位（1.16.7→1.16.8，单文件体积门禁随之调整）。

### 一、免费通道（应用云服务大模型）
- 已为完整站（`wbapp_qPDnMvzwxMWwhinJvDe1wy`）与随身版（`wbapp_nmfG2xH2OJJOdzSpVOcYza`）开启云 LLM（`enable_llm`，`reuse` + `anonymous`）：用户免登录、免填 Key 即可问，消耗账号主积分。
- `src/core/aiAsk.ts`：`cloud.llm.models.list` 选优先模型 → `cloud.llm.chat.completions.create({ stream:true })` 流式；系统提示词由注册表现算目录（45 个计算器 / 字段 / 选项），要求模型只选 `calcId`、抽参数、解释思路，**不自己报精确数字**；回答后的 `<<<CALC>>>{...}<<<END>>>` 指令块由前端解析，参数按字段类型逐项校验（select 只认选项值、date 必须 YYYY-MM-DD、数值有限非负），非法值丢弃。
- 免费次数：匿名 + 本机每日 **3 次**（键 `legal-calculator.ai-quota`，跨日清零）；输入清洗（去伪造标记、限 500 字）。

### 二、支持用户配置自己的 API（OpenAI 兼容）
- `getCustomApi / saveCustomApi / clearCustomApi`：接口地址（Base URL，自动补 `/chat/completions`）、API Key、模型名，存本机 `legal-calculator.ai-api`，只保存在浏览器、不上传本站；配置后不再走免费通道、不占每日 3 次。
- 直连 `fetch` + SSE 流式解析（`data:` 行、`[DONE]`），个别服务商忽略 `stream` 时按整段 JSON 兜底；401/403、404、429、网络/跨域、格式错误各有对应人话提示（`aiErrorText`）。
- `AiAskPanel` 头部加「我的 API」按钮（已配置显示 ✓）；展开配置面板（接口地址 / API Key / 模型名 / 保存并使用 / 清除改回免费通道）；页脚显示当前通道（`免费通道 · 今日还可问 N / 3 次` 或 `使用我的 API · 模型名`）。

### 三、免费次数用完的提示与引导
- 本地 3 次用完：底部黄条提示「今天的 3 次免费提问已用完」并带「配置我的 API」按钮；再点示例或发送会直接展开配置面板并写明缘由（用你自己的账号计费、不占免费次数、明天重置）。
- 服务端免费通道不可用（`quota_*`、`AI_NO_MODEL`、`auth_*` 等）：自动展开配置面板 + 黄条提示，回答区错误文案同步指向「我的 API」；直接选计算器测算始终不受影响。
- 单文件版同样带 AI：双击本地文件打开时免费通道不可用，提示改用线上版或在「我的 API」配自己的接口。

### 四、入口与交互
- 主站：侧栏主入口第二位「✦ 问 AI」（路由 `__ai__`，独立页）；任何页面右下角悬浮按钮唤起右侧抽屉（与独立页共用同一会话）；计划卡片「去计算器看结果 / 去补全参数」跳到 `CalcPage` 并预填（必填齐全直接出结果）。
- 随身版：底部 tab 增至 5 个（算 / 查 / 问 AI / 教程 / 关于），其他 tab 右下角同样有悬浮入口；计划卡片跳转切回「算」、展开对应计算器并预填。
- 会话存 sessionStorage（键 `legal-calculator.ai-chat`），可一键清空；流式输出可随时「停止」。

### 五、门禁与文档
- 单文件版含 AI 后 gzip 实测 173.4 KB：经用户 2026-12-20 确认「单文件版也装 AI、放宽上限」，`check.ts` 上限 165→175 KB（留余量）；Vite 未变、无新增依赖。
- `skill/references/web-ui.md` 同步补「问 AI」模块（13 个模块）、页面地图、存储键、组件约定与体积门禁；四件套按 v1.16.8 重出。

---

## 网页版 v1.20.0（不变）｜ 技能内核 v1.16.7｜ 2026-12-20｜ 新增网页版功能模块与界面设计参考（写入技能）

本轮只补技能文档，界面、计算口径、网页版版本号（1.20.0）均未动；技能内核升修订位（1.16.6→1.16.7）。
- 新增 `skill/references/web-ui.md`：①三套产物（主站 / 随身版 / 单文件）与主站、随身版页面地图；②12 个功能模块清单（引擎、标的额共用、一键测算、独立计算器、多方案比对、报告中心、分享测算单、分享本技能、登录云同步、下载二维码、四主题、分享链接载荷与本地存储键）；③界面设计（布局栅格与断点、四主题变量分层、组件与交互约定、图片模板、体积与依赖门禁）；④与技能内核的边界。
- `skill/SKILL.md` 顶部「按需加载」加一行链接（不撑大入口正文）；`skill/references/development.md` 目录树补 `web-ui.md`。
- 落款版本随内核升到 V1.16.7（网页源码读 `VERSION`），三产物与四件套需重建。

---

## 网页版 v1.20.0｜ 技能内核 v1.16.6｜ 2026-12-20｜ 新增「分享本技能」推广位（下载区旁）

本轮只动网页界面，计算口径与技能内核未动；网页版升次位（1.19.0→1.20.0），技能内核保持 1.16.6。
- 新模块 `src/core/skillPromo.ts` + `src/components/SkillShare.tsx`：放在主站「算」tab 下载区、主站关于页下载区、随身版关于 tab 下载区（三处 `promo-qr-grid` / `ml-qr-grid` 下方），复用 `.share-bar` 样式。
- 四个出口（用户确认四种形式全要）：发微信（系统分享海报；不支持时下载海报 + 复制文案 + 弹二维码兜底）、推广文案（一句话卖点 + 三个链接 + 版本落款/免责声明）、推广海报（640 宽竖版：顶部色带 + 四条卖点 + 技能版/网页版双码 + 三个链接）、二维码（技能版/网页版/随身版三码可切、可下载）。
- 三个落地链接（用户确认全要）：技能下载页 `legal-calc-skill.../?sharecode=QMU2663FUP`（主推）、工具网页版 `legal-calculator-suite.../?sharecode=H7T3ASDJM6`、随身版 `legal-calc-mobile.app.workbuddy.host/`。
- 物料口径（用户确认）：一句话卖点 + 下载码，不接现有 9 张推广图（控单文件体积）。海报用 canvas 直绘，不依赖外链图片。

---

## 网页版 v1.19.0｜ 技能内核 v1.16.6｜ 2026-12-20｜ 强化分享功能模块（对比可分享 / 法律要素 / 海报·PDF / 压缩链接）

本轮为**网页界面与分享能力增强**，计算口径未动；网页版升次位（1.18.0→1.19.0），技能内核升修订位（1.16.5→1.16.6，仅改门禁 `check.ts`）。
- 对比视图可分享：`SharePayload` 的 `calc` 载荷新增可选 `compare`（共用参数 + 各方案）；CalcPage 支持 `restoredCompare`，打开分享链接直接进多方案比对并还原全部方案。随身版无对比模式，同一链接按首方案单算兜底。
- 测算单法律要素：文案 / 结果卡 / 海报统一带「网页版 V · 技能内核 V · 测算日期」与免责声明；新增本机署名（律所/团队/经办人，存 localStorage，不进链接）。
- 新分享形式：分享海报（竖版 canvas 直绘，含标题/合计/明细/二维码/落款）；打印 / PDF（隐藏 iframe 调起打印，可另存 PDF）；二维码弹层标题保留，二维码为原始码（为压体积未做带标题图片）。
- 链接与体验：分享链接用 `deflate-raw`（CompressionStream）压缩、`z.` 前缀区分，旧明文链接照常兼容；入口在渲染前 `initSharePayload()` 异步解压。分享按钮由 5 个增到 7 个（4 列网格），移动端 4+3。
- 约束：本轮零新依赖、纯原生实现；`costSheet.ts` / `reportImage.ts` / `report.ts` 属技能包 bundle 文件未动。A4 测算单本身已带免责声明/版本/日期，未另加署名落款（省体积）。
- 体积门禁：单文件网页版实测 node zlib gzip 162.0 KB，超过原 160 KB 上限；经用户 2026-12-20 确认，`skill/scripts/check.ts` 上限放宽 160→165 KB（留约 3 KB 余量）。

## 网页版 v1.18.0｜ 2026-12-20｜ 首页取消，内容并入「算」（主站 + 随身版）

本轮为**网页界面布局调整**，计算口径与技能内核未动（技能内核仍 1.16.5）。只升网页版版本。
- 主站侧栏五个主入口 → 四个（算/查/教程/关于），删「首页」与侧栏「首页概览」项；默认落地页、详情页「返回」、报告中心「返回」都指向「算」。
- 主站「算」页 = 原首页全部内容（hero / 关于 / 查一下 / 一键测算 / 分类卡 / 报告中心 / 声明 / 下载二维码）原样照搬在顶部，下接 7 大类折叠速算；页尾统一放整页最末（HomePage 加 `showFoot`，新增导出 `PromoFoot`）。
- 随身版底部五个 tab → 四个（算/查/教程/关于），tabbar 5 列改 4 列；「算」tab 顶部并入 hero（品牌+标的额+登录+报告入口）+ 一键测算，下接 7 大类折叠。
- 详情页空态「返回首页」改「返回算页」。

## 网页版 v1.17.1 ｜ 技能 v1.16.5 ｜ 2026-12-20 ｜ 规则 20.5 改三条链接 + 20.5.2 发布后四样交代

本轮为**规则/文档改动**，计算口径与界面代码未动。
- DEV-RULES §20.5 重写：每次修改完成必须同时给**三条链接**——修改后的版本（`&v=<修改后版本号>`）、修改前的版本（`&v=<修改前版本号>`）、已上线发布的版本（固定链接不带 v）；措辞固定，三条并排按序。
- 补明：`&v=` 只是绕缓存用的 URL 参数；**未发布时不给线上链接**——给本地文件路径（双击能打开的那份），措辞只说「本地已改、待发布」，不得写成已发布。
- 新增 §20.5.2：每次发布完成后必须显示四样——**发布链接、下载地址、版本号、发布时间（精确到秒）**；缺任何一样都不算交代完整。
- 索引表同步。守卫 `check-dev-rules.ts` 全绿（新增条目按规范用 `(1)(2)(3)`、去行首加粗句号）。
- 两版同升不同号：技能版 1.16.4→1.16.5（修订位）、网页版 1.17.0→1.17.1（修订位）。

## 网页版 v1.17.0｜ 2026-12-20｜ 主站布局对齐随身版（借骨架，PC 重构）

本轮为**网页界面改动**，计算口径与技能内核未动（技能内核仍 1.16.4）。只升网页版版本。
- 侧栏顶部加五个主入口（首页/算/查/教程/关于），与随身版底部 tab 同构；下方保留搜索、报告中心、7 大类分类树。
- 首页顶部改随身版 hero 风格（品牌 + 标语 + 标的额工具条 + 报告入口），标的额工具条从正文移入 hero。
- 新增 PC 折叠速算页（`DesktopCalc`）：7 大类手风琴、点开即算、结果内嵌，每个计算器加「进详情页深算」入口接现有 CalcPage（折叠速算 + 详情页两种都要）。
- 新增 PC 查页（`DesktopSearch`）、教程页（`DesktopTeach`）、关于页（`DesktopAbout`，含二维码下载区），文案照搬随身版。
- 新样式全部 `pc-` 前缀追加在 index.css 末尾，不覆盖既有样式；宽屏双栏网格，窄屏回落单栏。
- 随身版一行未改；主站云同步/报告中心/对比/详情页全部保留。

## v1.16.4｜ 2026-12-20｜ 20.1.1 写完整（变更分级表 / 唯一免升口子 / AI 不得自行宣布）

本轮为**规则/文档改动**，计算口径未动。
- DEV-RULES §20.1.1 写完整：默认凡改动（文档/代码/配置）都要升版；**按变更分级升对应位**（修缺陷→修订位 / 加功能→次位 / 改结构或不兼容→主位）；**唯一免升口子**＝人工当场明确说「本次不升版／不用升版」（只免本次、下不为例，不是长期豁免）；**AI 不得自行宣布本次不升版**。
- 两版都升 1.16.4（技能版 1.16.3→1.16.4；网页版 1.16.3→1.16.4）。

## v1.16.3｜ 2026-12-19｜ 每次修改都升版（除非人工指令本次不升版）

本轮为**规则/文档改动**，计算口径未动。
- DEV-RULES §20 新增 **20.1.1 每次修改都升版**——改了东西，版本号就跟着走；除非人工指令「本次不升版」；「不升版」只指**本次**不升版，不是永久不升；索引表同步。
- 本轮两版都升 1.16.3（技能版 1.16.2→1.16.3；网页版 1.16.2→1.16.3），按新规则「每次修改都升版」办事。

## v1.16.2｜ 2026-12-19｜ 边界澄清：只升版≠发包、只上传≠发包（开发侧规则+包内文档）

本轮为**规则/文档改动**，计算口径未动。
- DEV-RULES §20.6 澄清：只升版 ≠ 发包、只上传 ≠ 发包；升版/上传本身都不算发布，改完 ≠ 授权发布，发包须另听口令。
- 同步到其他规则文件：`maint/action-policy.json`（修掉「技能包与网页版口径一起定版」旧说法，改为版本号独立）、`maint/DEV_CARD.md`、`skill/SKILL.md`、`skill/references/development.md`、`skill/references/DEV_SPEC.md` 各补边界澄清。
- 技能版升 1.16.2（网页版已 1.16.2，两版允许同号）；重出四件套。

## v1.16.1｜ 2026-12-19｜ 主站 viewport 补 viewport-fit=cover

本轮为**一处小修**，计算口径未动。
- 主站 `index.html` 的 meta viewport 补上 `viewport-fit=cover`（原缺，与 `mobile.html` 不一致）。
- 起因：`src/index.css` 的 `.report-fab` 用了 `env(safe-area-inset-bottom)`，缺 viewport-fit=cover 时 iOS 上该值恒为 0，bottom 计算无效。
- 版本由 `bump-version.mjs 1.16.1 --apply` 统一进位，30 处锚点。
- 只动主站；随身版（legal-calc-mobile）本来就带 viewport-fit=cover。

## v1.16.0｜ 2026-12-17｜ 随身版底部 tab + 教程页 + 关于页下载区（照知薇样式）

本轮为**随身版导航与下载体验迭代**，计算口径未动。
- 随身版底部 tab 栏（照知薇 `.tabbar`）：首页 / 算 / 查 / 教程 / 关于 五个 tab，符号图标（⌂ Σ ⌕ ✎ ⓘ）。
- 教程 tab（原下载 tab 改）：五步入门（每步「为什么要有这步／怎么做／最容易错」）+ 装法三步 + 微信提示。
- 下载块并入「关于」tab（照知薇关于页：声明 → 下载），二维码卡底部虚线 + 「点击访问主站」「备用站 · GitHub」短链接。
- 关于/下载链接统一改短链接样式（蓝色加粗、新页打开）。
- 版本由 `bump-version.mjs 1.16.0 --apply` 统一进位，30 处锚点。

## v1.15.4｜ 2026-12-14｜ 四主题皮肤上线（产品功能更新，开发侧规范未变）

本轮为**四套主题皮肤落地 + 出包上线 + 物料同步**，开发侧规范与工具本身无新增规则。
- 四主题（墨绿默认／紫／红／灰金夜间）从资料库《四主题实现说明.md》移植进 `src/index.css`、`src/mobile.css`。
- 新增 `src/components/ThemeSwitcher.tsx`：右侧边缘把手 + 四色标，写 `localStorage: lc-theme`；两个 HTML 入口加 head 内联初始化脚本防闪白。
- 移植工具 `maint/tools/apply-four-themes.py`（幂等）、验证工具 `maint/tools/verify-themes.mjs`（真浏览器四主题）。
- 报告模板 `src/core/report.ts` 的硬编码色**有意保留**：导出报告是独立文件，不随页面主题变化。
- 产品侧变化见 `skill/VERSION.md` 与 `README.md` 版本表。


## v1.15.3｜ 2026-12-14｜ 出包迭代（产品功能更新，开发侧规范未变）

本轮为**产品功能迭代 + 四件套出包**，开发侧规范与工具本身无新增规则。
- 产品侧变化（细项金额双向同步、随身版云服务接入、推广物料）见 `skill/VERSION.md` 与 `README.md` 版本表。
- 版本由 `bump-version.mjs patch` 统一进位，30 处锚点 7 文件，未手改。
- 出包授权：用户明确「出包」，三选项（进位版本/四件套全出/单文件重建）均确认后执行。

## v1.15.0（迭代 19）｜ 2026-12-04 ｜ 堵住「反复检索」与「未获指令就发布」两个漏

**开发者指令原文**：「为何每次都要检索这些，很费时间和token的。这个流程不需要。
没有指令发布到github的就不能主动做」（附任务列表截图，19 条律师费检索待办挂着）。

**两个问题都是闸门漏了，不是纪律写得不够多。**

### 一、检索反复发生：根因是「待办挂着」，不是「检索太慢」

v1.11.0 时期建的 19 条律师费检索待办（核验上海/山东/四川/天津/湖北现行性、
核实各省官方链接等）从未关闭。每轮会话打开任务列表看到一堆 pending，
就以为还有活没干 → 去查 → 发现结论早已落档 → 重复劳动 + 大量 token。

**成本不在检索，在挂着的待办本身。**

逐条核对 `skill/references/lawyer-fee-sources.md`：21 省逐省表全部有结论、
18 条官方链接已核验（HTTP 200）、13 省如实标注「仅有文号」
（查到的全是聚合站转载，按标准不采信——这本身就是检索的终局结论）。

**修法**：逐条核对后**关闭**（不删除，描述里写明结论出处，
将来有人问「河北为什么只有文号」有答案）。19 条全部完成，pending 检索项归零。

### 二、未获指令就发布：v1.14.0 漏了一条路径

v1.14.0 立的纪律是「出包、发版、推 GitHub 都先问」，但只给三个脚本中的两个加了闸门：

| 脚本 | 作用 | v1.14.0 时状态 |
| --- | --- | --- |
| `bump-version.mjs` | 升版本号 | 有 `--apply` 闸门 |
| `build-release.mjs` | 出包 | 有 `--apply` 闸门 |
| `publish-gh.sh` | **推 main / tag / 建 Release** | **一跑就真推** |

出包闸门挡住了「顺手出包」，没挡住「顺手推送」。

**修法**：`publish-gh.sh` 加 `--apply` 闸门，默认干跑（22 ms，零网络写入）。

关键细节：干跑块必须排在**取 token 之前**——否则「只看看」也会触发设备码流程，
要用户现场输一次码，那等于把「不发布」也变成了打扰，比不设闸门还糟。

### 三、顺带把「检索类」列入重动作

`maint/action-policy.json` 重动作三类 → 四类，新增 **检索类**
（先查真源，能答上就引用不检索；确实缺项才问用户要不要补查）。
「绝不擅自做」新增 `auto-publish` 与 `auto-research` 两条。

同步落文：`maint/DEV_CARD.md`（第零节）、`skill/SKILL.md`（技能侧入口）、
`skill/references/development.md`（教程）、`skill/references/DEV_SPEC.md`（规范）。

### 四、守卫：查行为，不查原话

- 行为契约 **16 项 → 25 项**，新增 9 项真跑断言（推 GitHub 干跑：退出码 0、
  release/ 指纹零变化、远程 main 未变、不触发设备码流程等）；
- 守卫【10】新增三条：`publish-gh.sh` 有 `--apply`、干跑早于 push、token 晚于干跑；
- **故意破坏验证**：隔离副本删掉干跑的 `exit 0`，守卫立即 FAIL，
  契约退出码 **13**（真去取 token 了）——闸门不是摆设。

修掉一个自己造的 bug：第一版契约用两次 `ls-remote` 输出比对判「远程变了」，
沙箱到 GitHub 连接不稳时两次都取空 → 误报。改为**区分「取不到」与「变了」**：
取不到就跳过该条并标注原因，不把网络抖动当成闸门失效。

### 验证

契约 25/25；守卫【10】FAIL 0 / WARN 0；smoke 45/45、audit 70/70、behavior 65/65、
tsc 通过；铁律自检 12 项失败＝改动前基线一致（历史 CHANGELOG/DEVLOG 旧记录用了带圈序号），
本轮引入 0 项。

### 本轮未做（按纪律，须开发者点头）

未推 GitHub（出包与推送是两步，推送对外可见另问一次）。

---

## v1.14.0（迭代 18）｜ 2026-12-04 ｜ 立「重动作先问再动」纪律：出包默认干跑 ＋ 验证档位建议器

**开发者指令原文**：「为了减小开销和避免重复工作 用户没有发出指令：发包 出包 升包。
ai不主动干，但要询问用户要不要？给出建议。 用户没有发出指令：检验、检查、核对、全量、冒烟、质检等等。
ai不主动干，但要询问用户要不要？给出建议。 开发侧是这样，技能侧也是这样，技能侧中的教程和规范也是这样。
这符合为用户出主意，但不替用户拿主意的精神」

### 一、解决什么

上一轮提速（v1.13.0）解决了「读多少、要问几轮」，漏了一类开销：**AI 顺手做掉的重动作**。

- 出包类：`build-release.mjs` 跑一次就产出四件套，开发者事后才知道包里是什么；
- 检验类：一次跑全套（tsc + 冒烟 + 审计 + 端到端）几十秒，多半与改动无关，
  且跑哪一档本该是开发者的取舍。

**给建议 ≠ 替他拿主意**。这轮要的是后者：把选择权还回去。

### 二、改了什么

| 项 | 变化 |
| --- | --- |
| **真源** | 新建 `maint/action-policy.json`：三类动作（出包 / 检验 / 升级）列为「须先问」，每类带「怎么问」的建议话术；另列「轻动作」（只读、只跑与改动直接相关的那一条验证、单次计算）与「绝不擅自做」（替人拍板、顺手扩范围、静默失败） |
| **闸门** | `build-release.mjs` **默认干跑**（不带 `--apply` 只打印出包计划，不写任何文件，且跳过全部构建）；`--apply` 才落盘。与 `bump-version.mjs` 同一口径 |
| **建议器** | 新建 `maint/tools/suggest-verify.mjs`：读 git 改动范围（含未跟踪的新文件）→ 映射该跑 L1/L2/L3 → 打印命令与**实测耗时**。输出末尾明写「这是建议，不是执行结果」 |
| **纪律** | `maint/DEV_CARD.md` 新增第零节「重动作：先问再动」；`skill/SKILL.md` 新增「不主动做的三类事」；`skill/references/development.md` 与 `references/DEV_SPEC.md` 同步（自检闭环加「先问跑哪几项」限定，并补出包纪律） |
| **守卫** | `check.ts` 新增守卫【10】：查干跑闸门真存在且在写盘之前、查建议器真出档位、查真源三类齐全；**并真跑**新建的行为契约 `maint/tools/action-policy.test.mjs`（16 项） |
| **npm 脚本** | `release` 改为带 `--apply`；新增 `release:dry`（干跑）与 `suggest:verify`（建议器） |

### 三、实测

| 项 | 结果 |
| --- | --- |
| 出包干跑 | **28 ms**，`release/` 指纹零变化（初版干跑仍走 vite build 约 3 秒，与「减小开销」相悖，已改为跳过全部构建） |
| 行为契约 | 16/16 通过 |
| 守卫【10】 | FAIL 0 / WARN 0 |
| 回归 | tsc 通过；smoke 45/45、audit 70/70、behavior 65/65 全通过 |

### 四、未做的事（按新纪律，主动不干，等开发者决定）

- **未升版本**：改了 `skill/scripts/check.ts`（技能本体代码）与三份技能侧文档，铁律 19.1 要求迭代版本号；
- **未出包**：`build-release.mjs` 未加 `--apply`；
- **未推 GitHub**：发布属重动作。

---

## v1.13.0（迭代 17）｜ 2026-12-04 ｜ 提速改造：开发端与技能端双向瘦身

**开发者指令原文**：「现在关于本技能两个重大问题要解决，第一个开发端太慢了，太耗费token，
技能端运行效率很低小，时间又长又浪费token」

**参考材料**：《20261204 合同审查助手提速方案说明》（另一个项目的提速复盘）。
它的四个病根诊断法完全可移植，但**结论不能照抄**——本技能的问题不是同一个。

---

### 一、先量后改：附件的结论在本技能上不成立

附件说「慢的原因是每次都要把全部功能的说明书整份读进 AI」。本技能实测下来，
**墙钟根本不慢**：

| 环节 | 实测 | 慢吗 |
| --- | --- | --- |
| tsc + smoke + audit + check（开发流水线） | **5.5 s** | 不慢 |
| 打包（bundle + release + vite） | 6.7 s | 不慢 |
| 网页版首屏 FCP | 248 ms | 不慢 |
| 点击计算器 → 出结果 | 1–5 ms | 不慢 |
| **技能 CLI 单次调用（npx tsx）** | **0.5 s（首次还要联网拉 tsx）** | **真瓶颈** |
| **SKILL.md 全量读入的上下文** | **27,942 字符 ≈ 8.4 K token，每次必读** | **真瓶颈** |

所以本技能的真瓶颈是**两处上下文成本**，不是执行时间：
1. **技能端**：SKILL.md 每次整份读入，其中约一半与「算一个数」无关；
2. **开发端**：每次改核心口径至少要读 282 KB 源码，且守卫锁死文档原话导致文档只能变长。

### 二、技能端改造一：包内零依赖 `.mjs` 入口

**问题**：技能包原本只有 `.ts`，使用者（或 AI 代跑）每次都得 `npx tsx scripts/cli.ts`——
首次执行从 npm 拉 tsx（**需要联网**），之后每次启动 0.5 s。而纯计算根本不需要 TypeScript 运行时。

**做法**：`build-skill-bundles.mjs` 新增脚本层 bundle，产出 `scripts/{cli,version,check,smoke,audit}.mjs`。

关键设计：**内核不内联**。`scripts/*.ts` 通过 core-loader 用
`createRequire` 动态加载 `../lib/${name}.mjs`——那路径是**模板字符串**，
esbuild 静态分析时解析不了，天然留在运行时按 bundle 自身位置解析，
落在 `skill/scripts/` 时正好命中 `skill/lib/*.mjs`。内联反而会让包体积翻倍。

**踩到的坑**：`version.ts` 有「是否入口」的自检（`import.meta.filename` 与 `argv[1]` 比对）。
bundle 把 `version.ts` 内联进 `cli.mjs` 后，自检误判为「我是入口」——
表现为跑 `cli.mjs` 却先打印版本信息然后退出。
**改法**：不用文件名推断（bundle 后文件名必然相同），改为打包时用 esbuild `define`
注入 `__ENTRY__` 常量，由打包器按「谁是入口」分别注入。源码侧保留旧判定作为兜底。

**成果**：

| | 旧（npx tsx） | 新（node .mjs） | 变化 |
| --- | --- | --- | --- |
| 首次执行 | **要联网**从 npm 拉 tsx | 无需任何依赖 | 断网可用 |
| 单次启动 | 0.5 s（开发侧） | **56 ms**（正式包实测） | **44 倍** |
| 装包后自检 | 需 tsx | `node scripts/check.mjs` | 零依赖 |

### 三、技能端改造二：SKILL.md 拆分（入口 -48%）

**原则**：**入口只放「默认怎么办」与「怎么跑」；其余按需读 references/**。

| 原节 | 体积 | 去向 |
| --- | --- | --- |
| 入口菜单（默认落点） | 6,486 B | **保留在入口**（这是默认落点，AI 要照原样复述） |
| 计算器清单 / 典型用法 | 4,788 B | `references/calculators.md` |
| 关键计算规则 / 版本兼容性 | 2,294 B | `references/rules.md` |
| 目录结构 / 自检 | 2,235 B | `references/development.md` |
| 版本沿革摘要 | 4,143 B | `VERSION.md`（本就已有完整沿革表） |
| 版本信息 | 4,022 B | 压缩后并入入口「版本与升级」节 |
| 运行前置 / 快速开始 / 读写边界 / 授权许可 | 1,955 B | 保留在入口 |

**入口 27,942 → 14,442 字符（-48%，约 8.4 K → 4.3 K token）**，
且**信息一条没丢**——移走的每一节都有明确去处，入口新增「更多材料（按需读）」对照表。

### 四、技能端改造三：守卫从「锁原话」改为「锁行为」

这是本轮最关键的一处。`check.ts` 原有 14 处守卫是**锁文档措辞**的：
「SKILL.md 里必须出现『识别不了就出菜单』这几个字」。

锁原话有三个坏处：
1. 改一次措辞就误报，开发者为了过守卫只能把文档越写越长、越写越像法律条文；
2. 文档写对了但代码没接，守卫照样通过（它只查文档）；
3. 代码接对了但文档没写，守卫反而报 FAIL——把「行为正确」判成失败。

**改法**：新增 `skill/scripts/behavior.test.mjs`（**65 项断言**），直接 spawn 真实入口进程，
检查无参数 / 纯空白 / 裸问号 / 菜单词 / 乱码是否真的出菜单、是否真的不追问。
`check.ts` 改为调用它。**行为对不对，由执行结果说话。**

守卫从此可以随文档措辞自由调整，入口才可能瘦下来。

**负向验证**：临时把裸问号分支改成 `false &&`（让它掉进「未知 id」兜底），
行为测试报 **13 项失败**；故意往 SKILL.md 灌水到 20,753 字符，体积守卫当场 FAIL。
闸门确实有牙齿。

### 五、顺带修掉的三个真 bug

1. **`lib/lawyerFee.mjs` 从未被打包**——`check.ts` 的律师费校验在**装包形态下一直是哑的**：
   core-loader 找不到该模块就抛「核心模块装载失败」，包内自检跑到第【6】组直接崩。
   使用者拿到包后跑自检只会看到一个与文档承诺不符的报错。补上这一份。

2. **乱码输入被当成「未找到计算器」**——用户随手按几下，却被告知
   「未找到计算器『asdkjhaskdjh』」，把用户的问题说成了用户的错。
   改为分两类：与真 id 足够接近（编辑距离 ≤ 2，如 `civil-fee2`）才报「未找到」
   并提示「你是不是想找 X」；其余一律只出菜单、不报错、退出码 0。

3. **`version.ts` 的日期锚点只认表格里的「发布日期」行**——入口文档改版后该行没了，
   包内自检会静默失去日期校验。改为兼容 frontmatter 的 `updated:`，取不到时不误报。

### 六、开发端改造：分层验证 + 开发速查卡

**问题**：每次改核心口径至少要读 282 KB 源码（report.ts 45 KB + costSheet.ts 43 KB +
lawyerFee.ts 34 KB + cli.ts 45 KB + check.ts 65 KB + SKILL.md 54 KB），
且没有「改什么该跑什么」的指引，容易漏掉同步点。

**做法**：

1. **`maint/DEV_CARD.md`（开发速查卡）**——「改什么 → 动哪几个文件 → 跑哪条验证 → 别忘什么」
   一张表列清，含真源地图（哪个文件管哪类计算）、七类改动的同步清单、六条易踩纪律。

2. **验证分三档，不必每次全量**：

| 档位 | 命令 | 耗时 | 什么时候用 |
| --- | --- | --- | --- |
| L1 轻量 | `smoke` + `audit` + `check`（包内 .mjs） | **0.3 s** | 改文档、改注释 |
| L2 全量 | `tsc --noEmit` + `check.ts` | **~6 s** | 改代码 |
| L3 端到端 | `e2e-web.mjs`（真浏览器真下载） | ~60 s | 改导出 / 界面 / 入口行为 |

> L1 与 L2 的差别不是「严格程度」，是「够不够」：改文档时跑 L2 会因为
> 「包未重建」报一堆 FAIL，反而淹掉真正的错误。

3. **包内自检不再比对发布包**——装包后没有 `src/` 也没有 `release/`，
   那项比对要么找不到可比对象、要么拿上一版的包来比。
   已加 `DEV_MODE` 判断：包内形态只做包内自检。

### 七、新增守卫【9】：入口文档体积与按需参考完整性

守的是**上下文成本**：

- SKILL.md 超过 **16,000 字符**即 FAIL（当前 14,442，留约 1.5 K 余量）；
- 入口引用的每个 `references/` 文件必须真实存在；
- `references/` 下每个文件都应被入口、HELP 或另一份 reference 引用（否则是「只有作者找得到」的文档）。

**口径说明**：上限按**字符数**算而非字节数。这份文档是中文的——字节数三分之二来自
UTF-8 编码，而真正消耗上下文的是字符。用字节算会把「写得多」和「中英混排比例」混为一谈。

### 八、回归

- 45/45 计算器、70/70 法定口径用例（指纹未变）
- **入口行为契约 65/65**
- **正式包解压后零依赖自检 FAIL 0**
- `check.ts` **FAIL 0 / WARN 0**
- 装包形态实测：零依赖 CLI 56 ms、行为契约 65 项全过、测算单 MD 导出正常

### 九、本轮范围

**未改任何计算口径**：45 个计算器的算法与 21 省档位数值一字未动，
改的是打包方式、入口文档结构与守卫形态。版本 v1.12.0 → v1.13.0（minor）。

## v1.12.0（迭代 16）｜ 2026-12-04 ｜ 性能优化：网页版体积砍半（gzip 276 KB → 96 KB）

**性质**：**先量再砍**。用户只说了三个字「运行慢，优化」——但「慢」可能落在三个完全不同的
地方：下载、渲染、交互。不测就砍，砍的是猜测。所以第一件事是把三个候选逐个量出来。

### 1. 诊断：慢的是下载，不是渲染也不是交互

用无头 Chromium 实测（`maint/tools/perf-measure.mjs`、`perf-interact.mjs`）：

| 候选 | 实测 | 结论 |
| --- | --- | --- |
| 技能 CLI 启动 | **0.01 s** | 不慢 |
| 网页版首屏渲染（本地） | FCP 284 ms | 不慢 |
| 点击计算器 → 出结果 | **1–5 ms** | 不慢 |
| 单文件 HTML 下载 | 863 KB（gzip 276 KB） | **就是它** |

线上实测下载 33 秒、吞吐 8 KB/s——这是沙箱到 GitHub 的链路，不是网页的错；
但**体积确实是唯一能自己改善的那一项**：单文件网页版没有分包机会，
863 KB 全部压在所有人第一次打开的那一下。

### 2. 第一刀：砍掉 SheetJS（500 KB → 4 KB）

按 sourcemap 归因，外部依赖里只有两个大头：SheetJS（xlsx 包）约 500 KB、
React+ReactDOM 约 131 KB，其余全部加起来不到 15 KB。

SheetJS 只在用户点「导出 Excel」那一瞬间用得上，却因为单文件模式**必须整包内联**
（动态 import 会被 vite-plugin-singlefile 拉回同一个 chunk）。

改法：自研 `src/core/xlsxLite.ts`——OOXML 五部件 + ZIP 打包
（CRC32 手写表 + 浏览器原生 `CompressionStream('deflate-raw')`），约 4 KB。

**顺带解决了一个使用者侧的旧账**：技能 CLI 的 Excel 导出原本要求使用者
自己在技能目录 `npm i xlsx`（DEV_SPEC 明写「`xlsx` 是唯一无法内联的依赖」）。
装包即用的技能不该把依赖甩给使用者——现在 `src/core/report.ts` 导出 `buildXlsx`，
CLI 与网页版共用同一份写出器，**零依赖**。

### 3. 第二刀：React → Preact 兼容层（131 KB → 12 KB）

换之前先摸清 React API 使用面：`useState`(33) / `useMemo`(17) / `useRef`(4) /
`useEffect`(4) / `useCallback`(2) / `StrictMode`(3) / `createRoot`(2)——
**没有** `useId`、`useTransition`、`useSyncExternalStore`、`useReducer`、
`Suspense`、`forwardRef` 这些 compat 未完全覆盖的新 API，preact/compat 足以对等实现。

类型仍用 `@types/react`（改动面最小），运行时走 preact——preact 官方推荐的标准换法。
react/react-dom 保留在 dependencies 里作为**后备**：alias 万一被删，构建还能跑完，
而不是直接失败（并由新守卫拦住）。

### 4. 成果

| 产物 | v1.11.1 | v1.12.0 | 变化 |
| --- | --- | --- | --- |
| 单文件网页版 HTML | 863.7 KB | **306.2 KB** | −65% |
| ↳ gzip 传输量 | 276 KB | **96 KB** | **−65%** |
| ↳ FCP（本地实测） | 284 ms | 248 ms | −13% |
| 技能包 `.skill` | 935 KB | **572 KB** | −39% |
| 技能包 `lib/report.mjs` | 1,590 KB | **316 KB** | **−80%** |

技能包瘦下来的原因不只是网页版：`report.mjs` 里那 6 处 SheetJS 引用也没了。

### 5. 新增守卫【8】：依赖白名单 + 体积上限

**不守的后果不显形**：不会报错、不会崩，只是**所有人每次打开都慢一点**——
所以必须有闸门。守两条：

1. **外部依赖白名单**：`dependencies` 只允许 `react` / `react-dom` / `preact`；
   新增依赖必须显式改守卫，不能顺手 `pnpm add` 就带进来；
2. **单文件体积上限**：gzip 后 150 KB 为限，超了即 FAIL；
   另加两条专项检查——`xlsx` 不得回到 package.json、源码不得再 import SheetJS、
   `vite.config.ts` 必须挂着 preact alias。

**负向验证**：临时把 `xlsx` 加回依赖并删掉一处 alias，守卫当场报 2 项 FAIL；
还原后回到 FAIL 0——闸门确实有牙齿。

### 6. 回归

- 45/45 计算器、70/70 法定口径用例（指纹未变）
- **网页版端到端 12/12**（`maint/tools/e2e-web.mjs`，真浏览器真下载）：
  首页 → 计算器 → 改金额联动 → 加入报告 → 报告中心 → 导出 Excel/Markdown/PNG →
  返回列表，控制台 **0 错误**
- Excel 产物**双重验证**：浏览器下载的文件与 CLI 导出的文件，
  均由 Python `openpyxl` 反向读取通过（sheet 名、数字类型为 int/float、标题转义）
- 技能 CLI 测算单（MD + PNG 1800×2442px）正常
- `check.ts` FAIL 0 / WARN 0

### 7. 一个测试脚本的教训

e2e 第一轮报 3 项失败，**两轮都是测试自己的问题**而非产品问题：
(1) 点「Excel」标签把默认已勾选的 Excel **取消**了；(2) 「报告中心」按钮文本是
「报告中心（1 项）」，精确匹配点不到；(3) PNG 默认未勾选需显式勾上。
**把选择器改成包含匹配后 12/12 全绿**。记这一笔是因为：测试失败时先怀疑测试，
是能省下大量误修时间的习惯。

### 8. 本轮范围

**未改任何计算口径**：45 个计算器的算法与 21 省档位数值一字未动，
改的是打包方式与外部依赖。版本 v1.11.1 → v1.12.0（minor）。

## v1.11.1（迭代 15）｜ 2026-12-04 ｜ 律师费标准源头清单补入已核验官方出处链接

**性质**：**交付物补全 + 一个此前没被看见的概念区分**。v1.11.0 把 21 省的效力状态
校准了、清单的骨架也搭好了，但清单里的「出处链接」当时是空的——本轮逐条实际访问验证后补入。

### 1. 补入 20 条已核验的官方出处链接

每条链接都**实际访问过**，确认返回的是该文件正文（HTTP 200 + 页面标题匹配），
而不是 404、首页或同名不同文件：

| 类别 | 数量 | 举例 |
| --- | --- | --- |
| 全国性依据 | 3 | 发改委 611 号 PDF 原文、中国政府网 87 号文、发改委 798 号文 |
| 省级官方出处 | 17 | 北京律协「全面放开通知」**+ 北京市发改委官方答复**（双证据）、江苏律协指引 PDF 原文、湖南省司法厅省政协提案答复、湖北省司法厅答复、广西定价目录 PDF 原文 + 贺州发改委政策解读 + 资源县执行通知 |

**最有价值的两条**：

- **北京市发改委的官方答复**（政民互动栏目）：原文写着「京发改规〔2016〕10 号已废止」——
  这比任何新闻报道都直接，是省价格主管部门自己确认的口径；
- **湖南省司法厅的答复**：不仅确认湘发改价费〔2019〕363 号放开了律师服务收费，
  还逐项列出省司法厅指导省律协出台的五项规范，是少见的一手政策沿革说明。

### 2. 找官方原文这件事本身的发现

**搜索引擎里排在前列的「律师收费标准」，绝大多数已经是废止多年的旧政府指导价。**

比如仍在广泛流传的「浙江 6%/5%/4%/3%/2%/1%/0.5%」实为 2011 年的标准；
标着「2025 山东律师收费标准」的页面，内容却仍是发改价格〔2006〕611 号原文。
**直接照抄搜索结果 = 用十年前的废止文件报价。**

因此清单里专门加了一节「已核验存在、但本清单未采信的来源类型」，写明
律师信息聚合站（华律网、律图网、法师兄等）、律所自订标准 PDF、公众号转载、
找法网等四类为什么不用——它们不是「不够好」，是**不能作为效力依据**。

### 3. 一个此前没被看见的概念区分：律协文件分两类

核验过程中发现，各省律协的现行文件**性质不同**，这直接决定「档位数字从哪来」：

| 类型 | 是什么 | 典型文件 | 档位数字来源 |
| --- | --- | --- | --- |
| **A. 含收费比例的指引** | 直接给出各分段比例或最低收费 | 天津律协《天津市律师服务收费指引》（8%/6%/4%/2%）、冀律协〔2024〕7 号（8%/6%/4%/2%）、河南省律协行业指导意见 | **可直接引用** |
| **B. 仅规范制定方式的指引** | 不给统一比例，只规定律所**怎么**定标准 | 浙江《律师事务所律师服务费标准制定指引（试行）》、湖北《律师服务收费标准制定指引》、山东《律师服务费标准制定指引》、湖南同类文件 | **无可直接引用的比例**，只能用历史值作量级参照 |

**浙江的指引原文里，示范文本各分段比例是留空的**（原文写作「10 万元以下部分，收取 __%—__%」），
由律所按自身情况填——这从侧面印证了「省级不再有统一比例」这个结论。

**这解释了本工具为什么在 12 个省用「历史值中值」而不是行业指引比例**：
B 类文件不含比例，硬编一个数出来就是编造。而 B 类文件的存在恰恰说明
「省级不定了，改由律所各自定、各自备案」。

为此在清单的逐省表格里加了一列「**档位数字来源**」，逐省标明：
天津、河北是「律协指引原值」，其余多为「历史值中值」——**让使用者一眼看出哪个数能直接用、
哪个只能当量级参照**。

### 4. 新增源头清单一致性守卫

清单与规则表是同一件事的两个面——规则表算得出数，清单说得清凭什么。两边脱节就出问题。
新增守卫守三件事：

- **21 省逐一对账**：规则表里有、清单里没有 → FAIL（按清单去查却查不到该省依据）；
- **链接格式校验**：清单里出现非 http(s) 的「链接」→ FAIL；
- **「仅有文号」必须真的写出来**：没找到官方原文的地方必须如实标注，
  不能让清单显得比实际完整——查不到就说查不到，比编一个 URL 有用得多。

另有两条前提性校验：清单必须写明「全国已无现行政府指导价」，
以及链接总数不得少于 15 条（一个「源头清单」没有可点的出处就只是一份文号表）。

### 5. 未能取得官方原文的 12 省：如实标注，不硬凑

广东、上海、四川、重庆、山西、辽宁、陕西、河南、安徽、福建、海南、云南——
这 12 省**未找到可访问的官方原文链接**，清单里如实标注「**仅有文号**」，
并说明「文号本身仍可用于在省发改委／省司法厅官网的政策文件库精确检索」。

**不编造 URL，不拿律所公众号文章或聚合站转载冒充官方来源**——这一条是清单的生命线：
一份混入二手转载的「官方出处清单」，比没有清单更危险。

### 6. 核验

45/45 计算器、70/70 法定口径用例、`check.ts` FAIL 0 / WARN 0、横幅守卫一致、
类型检查通过。20 条链接逐条实际访问验证（HTTP 状态 + 页面标题）。

> 一处例外说明：湖南省司法厅页面对 curl 的 TLS 握手失败（连接返回 000），
> 但浏览器可正常打开、内容完整。清单中已注明这一情况，未掩盖。

### 7. 本轮范围

**未改任何计算口径**：45 个计算器的算法与律师费 21 省的档位数值一字未动，
改的是清单的完整性与文档表述。版本 v1.11.0 → v1.11.1（patch）。

---

## v1.11.0（迭代 14）｜ 2026-12-04 ｜ 逐省核验律师费标准现行性：全国已无现行政府指导价

**性质**：**一处系统性的对外声明失真**。不是算错，是「数算对了、效力说错了」——
测算单上印着「山东省现行政府指导价」，而鲁价费发〔2016〕83 号早在 2019-07-01
就废止了。当事人会当真，律师会因此在谈判中站错位置。

### 1. 起因：一次只查 5 省，结果查出 21 省的病

用户要求核验山东、上海、四川、天津、湖北 5 省的省级律师费标准现行性（原为
上一轮遗留项）。核这 5 省时发现：它们依据的文件全部写着自己「有效期已过、
续期待核」。于是把**全部 21 个收录省份**的依据文件逐一查了——

| 省 | 原 status | 复核结论 | 放开时点与依据 |
|---|---|---|---|
| 北京 | gov | 已废止 | 2018-04-01，京发改规〔2016〕10 号（京司发〔2018〕） |
| 上海 | gov | 已失效 | 2020-01-01 起全部转市场调节价，沪发改规范〔2017〕3 号 2022-03-31 失效 |
| 江苏 | gov | 已失效 | 2019-12-01，苏发改收费发〔2019〕1010 号 |
| 浙江 | gov | 已失效 | 2015-11-15 起民商事财产案件已放开，浙价服〔2011〕212 号仅存三类 |
| 山东 | gov | 已废止 | 2019-07-01，鲁发改成本〔2019〕613 号 |
| 四川 | gov | 已废止 | 2019-07-01，川发改价格〔2019〕266 号 |
| 天津 | gov | 已废止 | 2017-12-01，津发改价费〔2017〕937 号（政府指导价**从未制定**） |
| 重庆 | gov | 已失效 | 2022-01-01，渝发改规范〔2021〕15 号定价目录 |
| 山西 | gov | 已废止 | 2019-09-01，晋发改收费发〔2019〕346 号 |
| 湖北 | gov | 已不适用 | 2018-12-01，鄂司发〔2018〕108 号不再实行政府定价 |
| 海南 | gov | 已废止 | 2021 年，依据琼发改收费〔2019〕1355 号放开，2021-08-01 新定价目录 |
| 广西 | gov | 已退出目录 | 2022-03-01，桂发改收费规〔2021〕1224 号 |

**12 个标着 `gov`（现行政府指导价）的省，无一例外全部已放开。**这不是个别案例，
是 2014 年发改价格〔2014〕2755 号 → 2019 年发改价格〔2019〕798 号 这一轮价格
改革的必然结果：现状是司发通〔2021〕87 号，收费项目、方式、标准由**律师事务所
制定**，报设区市律协备案，全国再无统一政府指导价。

### 2. 改法：档位不动，效力表述必须动

- **档位一律保留**：各省历史指导价作为**量级参照**仍比全国中位更贴近本地行情
  （北京的 10% 起步远高于全国 7%），直接清零反而丢信息。变的只是它的效力表述。
- **status 修正**：12 省 `gov` → `released`（天津例外，改 `guide`，见下）。
- **doc / note / caveat 全部重写**：每条写清「原文号 + 何时废止 + 依据哪份放开文件」，
  caveat 统一为「档位为放开前的历史值，不具强制力；实际收费以律所现行公示并备案
  的标准为准」。
- **天津单独处理**：原档位取自《天津市律师服务临时收费标准》（津价费〔2003〕270 号），
  该文件已被津发改价费〔2017〕937 号**明令废止**；且天津的政府指导价**从未制定过**
  （市发改委 2024-10-16 答复原话）。改用天津律协《天津市律师服务收费指引》
  （市场调节价）8% / 6% / 4% / 2%，最低 3,000 元。78,200 元口径由 3,410 元变为
  6,256 元。
- **guide 省同步**：河北（律协 2024-02-01 起施行的新指引）、辽宁（辽司〔2023〕17 号）、
  河南（2024-04-23 行业指导意见）、湖南（2024 年 1 月指引）、安徽（2023-10-30
  指引）、云南（云律协〔2017〕1 号，2026 年县级清单仍引用）、陕西的 doc 全部补上
  现行依据。

### 3. 输出侧：把效力状态印到单子上

- **MD 简版新增「律师费口径」行**（此前只有 A4 图的「测算口径」区块有，MD 版漏了），
  完整文号 + 效力状态 + 核实建议一次给全。
- **直辖市别再拼成「上海市省」**：新增 `provSuffix()` / `provinceLabel()`，
  「上海市」「广西自治区」这类行政后缀正确。
- A4 完整版的法律依据段改用修好的 `briefBasis`，不再出现「上海市省」。

### 4. 防复发：三道守卫 + 全表基线

原来的 golden 只钉了 4 省（广东/北京/江苏/重庆），其余 17 省改档位时无人察觉——
这正是系统性失真能长期潜伏的成因。现改为：

- **全 21 省钉死**：78,200 元在每省的测算值逐省钉死，新增省漏补基线直接 FAIL。
- **released 省必须写明废止/放开依据**，且必须有 caveat。
- **guide 省的 doc 必须标明是行业指导/市场调节价参考**，避免被读成强制定价。
- **输出口径守卫**：已放开的省，`basis` 与 `briefBasis` 里出现「现行政府指导价」
  立即 FAIL。这条直接对着本次的病根。

守卫上线第一次跑就抓出 3 处遗漏（广东、福建缺 caveat，上海 doc 缺「放开」字样），
当场补齐——这说明这道闸门是有牙齿的。

### 5. 核验

45/45 计算器、70/70 法定口径用例、`check.ts --lawyer-fee` FAIL 0 / WARN 0、
渲染质检 PASS、控制台 0 错误、类型检查通过。
新增功能全部有实测：MD 简版的口径行、四省口径输出对比、直辖市措辞。

### 6. 律师费标准源头清单（新增交付物）

用户要求「把刚才检索的链接源提取出来生成一份律师费计算标准源头清单」。这不只是把
检索结果倒出来——**清单的价值在于每一条都能被点开验证**，所以：

- 每条给全：**文号 + 文件全称 + 发布机关 + 效力状态 + 官方出处链接**；
- 链接**逐条实际访问验证**（HTTP 状态 + 页面标题），确认是文件正文而非 404/首页/同名文件；
- 找不到官方原文的**如实标注「仅有文号」**，不编造 URL，也不拿律所公众号文章冒充官方来源；
- 开头单列一节讲清「全国已无现行政府指导价」这个结论与 12 省放开的时点表——
  **这是整份清单的前提**，不放在最前面，看表的人会误以为各省都有强制定价。

文件落在 `skill/references/lawyer-fee-sources.md`，随包分发。

### 7. 入口菜单：无指令只出菜单，乱码不追问

用户明确要求：「用户打开本技能，没有指令时什么都不做，只显示菜单；
或者输入『仅仅空格』『仅仅?』，或者输入文字『菜单、menu、交互、interaction』时，
显示菜单界面。或者输入乱七八糟文字或字符时，AI 不要过度思考，显示菜单就好了。」

**为什么这是真问题**：原行为是「帮助」唤醒词 → 打印一段帮助；其他输入 → 当计算器 id 处理，
认不出就报「未找到计算器」。这在命令行里尚可，在**对话式技能**里很别扭：
使用者刚打开技能、手指还没落到具体事项上，最自然的状态是「先看看能干什么」，
而此时给他一段说明文字或一句「您想计算什么」，等于**把选择成本推回给使用者**。

改动落三处：

| 位置 | 改法 |
| --- | --- |
| `skill/scripts/menu.ts`（新增） | 菜单生成器，内容**从计算器注册表现取**，不另抄一份名单 |
| `skill/scripts/cli.ts` | 无参数 / 全空白 / 裸 `?`·`？` / `菜单`·`menu`·`交互`·`interaction` → 出菜单；认不出的 id → **打印菜单**而不是只报错 |
| `skill/SKILL.md` | 新增「入口菜单（默认落点）」一节，写死行为契约给 AI 读 |

**裸问号从「帮助」改到「菜单」是个判断，不是偷懒**：问号在聊天里是
「我不太确定你能不能做」的手势，答案就是那份「能做什么」的清单；
而 `帮助`/`说明` 是明确要看文档的用语。两者内容本就高度重叠，但**触发路径分开**——
裸问号 = 帮我看看菜单，明确说帮助 = 我要读文档。

**「识别不了就出菜单，不要过度思考」这条写进了 SKILL.md 的行为契约**，
理由写得很直白：**猜对了省对方两秒钟，猜错了让对方以为自己表达有问题**。
反复推演几种猜测再反问一句，比直接给一份完整清单更贵。

**菜单内容必须防漂移**：45 个计算器的编号/名称/id/用途若手抄进文档，
新增一个计算器就会漏项——而漏项不报错，只是「菜单里没有」，使用者按菜单选却选不到。
做法与横幅图同一套路：`maint/tools/sync-menu.mjs` 从注册表生成并注入
`<!-- MENU:BEGIN -->` 块，`check.ts` 重新生成一遍与文件比对，对不上即 FAIL。

### 8. 遗留

- 21 省的**档位数值**本身未重新校准为「当前市场实际水平」——本轮只解决效力表述
  与天津一省的档位来源问题。若要与市场行情对齐，需要逐省做市场调研，成本高、
  争议大，暂不纳入。
- `gov` 状态现无省份适用，作为「将来某省重新收编」的锚点保留。

---

## v1.10.0（迭代 13）｜ 2026-12-04 ｜ 标的额快捷档位精简为 10 档 + 复制粘贴 + 横幅图防漂移

**性质**：**交互补全 + 一处对外声明失真**。档位与按钮是补法；横幅是真问题——
图上印的「44 个计算器 / v1.4.2」与实际（45 个 / v1.10.0）差了 5 个版本、4 个月，
而且位图不会报错，没人会发现。

### 1. 快捷金额档位：38 档 → 10 档，全部常驻

用户先给了 38 档的完整清单（单位万）：`1 2 5 6 8 9 10 12 15 18 20 25 30 40 50 60 80
100 120 150 200 300 400 500 600 800 1000 1500 2000 3000 5000 8000 9000 10000 15000 20000`，
本轮又要求「精简下快捷金额的档位，**有代表性的给 10 个**」。

**最终取 10 档，不是随手挑的 10 个**：每一个都落在《诉讼费用交纳办法》第十三条的
**受理费累进换档断点**上——1 万 / 10 万 / 20 万 / 50 万 / 100 万 / 200 万 / 500 万 /
1000 万 / 2000 万，共 9 个断点，再加 5000 万这个常见的谈判大额关口。

这样取的道理：受理费是「分段累计」算的，费率在断点处跳档。点 20 万和点 25 万，
**算出来的受理费是不同的**（前者落在 2% 段，后者已进 1.5% 段），
而点 25 万和点 30 万则完全相同（同一档内）。所以档位要**卡在断点上**，
而不是卡在「整数好看」上——否则多给的那一档只是让人多点一下，不改变任何结果。
10 万这一档同时也是保全费的分界（超过 10 万的部分按 0.5%），一档两用。

**为什么砍掉浮层面板**：38 档时做了「7 档常驻 + 31 档进浮层」，
本轮既然总数就是 10 档，浮层这套机制（`AmountPresetPanel.tsx` 组件 + 98 行 CSS）
就没有存在理由了——**多一层点击、换不来任何信息**。全部 10 档直接铺在工具条上，
一行放得下，实测工具条高度 160px、窄屏 326px 且无横向溢出。

**踩坑（浮层在窄屏溢出视口）**：上一版浮层实测 `left = -357`。两处原因叠加——
(1) CSS 用 `right: 0` 对齐，而窄屏时按钮在工具条右端，面板整体被推出屏幕左侧；
(2) JS 兜底里把 `getBoundingClientRect()` 的**视口坐标**直接写进 `left`，
而 absolute 定位的 `left` 是相对**定位祖先**（`.preset-more`，position:relative）算的，
两种坐标不同源。浮层连同这套坑一起删除，问题自然消失。

### 2. 标的额条新增「复制 / 粘贴 / 清除」按钮

用户图上批注：「清除按钮已经很好了，再增加一个复制 粘贴按钮，方便移动终端使用。
这三个按钮位置放在快捷前面输入框后面」。

**位置**：紧跟输入框，在「快捷」档位**之前**——标的额最常见的两个动作就是
「从别处搬进来」和「把结果搬出去」，按钮离输入框越近，这两步越省事；
放到快捷档位后面反而要跨过一排 chip。

**粘贴的解析不能只认纯数字**：现实里从聊天窗口复制过来的往往是
「50万」「1.5亿」「1,200,000」「￥800000元」「50 万元」这类形态。
`parseAmountText()` 做一次宽松清洗：去掉货币符号/千分位/空白/「元」字，
识别「万 / 亿」后缀，其余必须能解析成正数。

**粘贴失败不许抹掉已填的数**：解析不出来就提示「剪贴板内容不是有效金额」，
**保持输入框原值不变**——粘贴是个补充动作，失败时把用户已输入的数清掉是帮倒忙。

**剪贴板读取要兜底**：`navigator.clipboard.readText()` 在移动端浏览器限制多
（多数要求用户手势，部分内核直接拒绝）。做了两层兜底：先试标准 API，
不行用隐藏 textarea + `execCommand('paste')`，再不行提示用户长按输入框手动粘贴。
复制走 `src/core/report.ts` 里已有的 `copyText()`（含 textarea 兜底），不重复造。

### 3. 横幅图：数字与版本改为从真源现取

`skill/assets/banner.png` 上印着「44 个计算器 · 7 大类」、落款「v1.4.2」，
而实际是 45 个计算器、7 大类、v1.9.0。**位图不会报错**——图上写着过时的数字，
没有任何机制提示，等到拿这张图对外介绍才发现宣传的是过期信息。

**改法（三处一起，单做一处都会再漂）**：

1. **数字从真源取**：`make-assets.py` 原先硬编码「44 个计算器」，现在调
   `maint/tools/asset-meta.mjs`（新增）读 `src/core/version.ts` 与
   `src/core/calculators/index.ts`，拿到版本号、计算器数、分类数、分类名。
   取不到就**非零退出**，不得沿用旧值蒙混过关。分类标签也一并改为真源，不再另写一份。
2. **出包即重出**：`build-release.mjs` 新增 assets 重建步骤（`--no-assets` 可跳过），
   与 `lib/`、网页版同一套做法。漏一次就又是一次漂移。
3. **守卫防再漂**：出图时把当时用的真源事实写进 PNG 的**文本块**，
   `check.ts` 新增 `--banner` 守卫读出来与真源比对——数量、版本、分类名任一对不上即 FAIL。

**为什么写进 PNG**：位图里的数字没法用 grep 查。但 PNG 支持文本块，
把元数据嵌进去，图就变成可机器校验的了。踩坑：内容含中文时 PIL 写的是
**iTXt**（带语言标记的 UTF-8 文本）而非 tEXt，守卫最初只认 tEXt 直接读不出——
已改为两种都解析。

**守卫实测**：把元数据抹掉 → FAIL（"读不出 legal-calculator-meta"）；
把版本号改成 1.4.2 模拟旧图 → FAIL（"图上落款 v1.4.2，当前版本 v1.10.0"）。
两种漂移都能拦住。

### 4. 顺带修掉的既有编译错

`src/core/costSheet.ts` 的 `costSheetMd()` 解构了 `ratio` 却从未使用——
`tsc --noEmit` 报 TS6133。上一轮它不在改动路径上、构建靠增量缓存绕过去了，
本次 `tsc -b` 全量编译直接卡住。属既有欠账，本次一并清掉（不影响任何计算口径）。

### 5. 回归

45 个计算器算法一字未动，实测 45/45 正常。`dispute-decision` 主结果是路径名
（「调解/和解」）而非金额，故主结果不随标的额变，但 `main.sub` 与全部明细均随额变——
设计如此，非缺陷。

工具条专项实测（Chromium 真机）：10 档数量与取值正确、按钮顺序为
「输入框 → 复制/粘贴/清除 → 快捷档位」、点 2000 万档输入框变 20000000、
复制拿到 `5000000`、粘贴 6 种写法（`500000` / `50万` / `1.5亿` / `1,200,000` /
`￥800000元` / `50 万元`）全部解析正确、清除后输入框为空、窄屏无横向溢出。

---

## v1.9.0（迭代 12）｜ 2026-12-04 ｜ 案件标的额提为顶部全站共用 + 页面阅读顺序重排 + 串味 bug 修复

**性质**：**交互结构 + 一个真 bug**。改的是「同一个数在哪儿填」和「页面按什么顺序读」，
另修一处会让结果算错但绝不报错的键位串味。

### 1. 标的额：从表单里的红框提到顶部常驻工具条（`src/components/AmountBar.tsx` 新增）

用户反馈原话：「涉案标的金额不可以共用 复用吗，为何不直接在顶部显示？」——原设计其实**已经**
支持跨计算器复用（`localStorage` 存一个共享值，换页自动带上），但问题出在**它藏在表单中间**：
律师服务费页要滚过「计算方式」「计费方式」才能看到那个红框，且每翻一页都要重新找一次。

改为：页面顶部一条常驻工具条，一个大号输入框 + 五档快捷金额（1 万 / 10 万 / 50 万 / 100 万 / 1000 万），
sticky 跟随滚动。它是**全站唯一**的标的额入口——首页也放一条（不吸顶），
让「先填标的额，再挑计算器」成为自然动线。

一处填写，6 个计算器同步：财产案件受理费、律师服务费、诉讼成本总览、单案件法务成本、
律师计费方案比选、争议解决方式对比。

### 2. 修复：标的额串味到「期间长度」（`src/core/types.ts`）

旧实现按**键名**猜哪些字段该跟共享值联动：

```ts
export const REUSABLE_AMOUNT_KEYS = ['amount', 'principal', 'propertyAmount', 'ipAmount', 'value'];
```

`'value'` 这个键在两个计算器里含义完全相反：

| 计算器 | 字段 | 实际量纲 |
| --- | --- | --- |
| `valuation-fee` 评估费 | `value` = 「评估值 / 标的额」 | 金额（该共享） |
| `period-calc` 法定期间推算 | `value` = 「期间长度」 | **天数**（绝不该被当成钱） |

而 `sharedKeyOf()` 取的是「REUSABLE 数组里第一个出现在本页的键」，
于是 `period-calc` 命中 `value`，共享值被写进「期间长度」。
后果是：**期间长度变成 100 万天**，且不报错、不提示——只是算出了一个荒唐的届满日。
同一批键还把「借款本金」「评估值」「计税金额」也混进了同一个共享值里，
这些口径各不相同，混用只会把数填错。

改为**由字段自报家门**：`FieldDef.isCaseAmount` 显式声明「本字段就是本案的争议标的额」，
只给严格同源的 6 个字段打标。口径由人负责，不由键名猜。

### 3. 页面阅读顺序重排：项目档案下沉折叠（`src/components/MetaFold.tsx` 新增）

原页面顺序是「项目档案 → 计算参数 → 结果」，用户反馈「这个页面看起来不像计算器」——
因为**首屏被项目档案整个占满**（项目名称、时间、当事人、项目人、代理人），
而那些是写报告用的元信息，不是算这笔账的输入。首屏看不到任何计算结果，
自然不像个计算器。

改为：顶部标的额条 → 计算参数 → 结果 → 项目档案（默认折叠，`<details>` 原生，无 JS 依赖）。
单一测算与多方案比对两种模式都调了。

### 4. 表单内的标的额字段降级（`src/components/CalcForm.tsx`）

标的额既然提到顶部，表单里那个红框就成了「同一个数出现两处、两处都能改」——
用户会不知道以哪个为准。降为普通字段 + 一行同步说明（「与顶部是同一个数」），
红框与重复的快捷档位一并撤掉。

### 未改动的部分

45 个计算器的**算法一字未动**，实测 45/45 正常、6 个含标的额的计算器对标的额均敏感。
本轮只改「同一个数在哪儿填」与「页面按什么顺序读」。

---

## v1.8.0（迭代 11）｜ 2026-12-03 ｜ 律师费按省级规则测算 + 测算单默认改简版 + 三个合计置顶

**性质**：**计算口径 + 默认输出 + 版面顺序**。第一项改变了「律师费填什么数」，第二项改变了「默认出什么」，
第三项改变了「数排在哪儿」。

### 1. 律师费不再一刀切 5%（新增 `src/core/lawyerFee.ts`）

此前测算单未填 `--lawyer-fee` 时，走 `lawyer-fee` 计算器的默认值：`标的额 × 5%`，最低 5,000 元。
5% 不对应任何一省的规定——律师费从来没有全国统一比例，《律师服务收费管理办法》
（发改价格〔2006〕611 号）第六条把基准价与浮动幅度的制定权交给各省。一张给当事人看的
成本单，律师费那一格用的是查不到出处的数，等于把最经不起问的一项敞开给人问。

改为三层取数：**手填金额 → 省级规则（按管辖地识省）→ 全国参考档**。

- 收录 **21 个省级行政区**，每条带 `status`（`gov` 现行政府指导价 / `guide` 行业指导价 /
  `released` 已明令放开）、`doc`（文号）、`review`（复核期）。
- 各省多为幅度（8%—12%），**统一取中值**并在 `note` 写明原文区间。首档「按件收费」同样取中值
  ——重庆「10 万元以下 2,000—10,000 元/件」取下限会让 8 万元标的的律师费算成 2,000 元。
- 省份识别覆盖省名与省内主要城市（「广东省中山市」「中山市」「广州」都认到广东），最长匹配，
  避免「河北/河南」这类前缀相同的省误判。
- 未收录的省份回落全国参考档，输出里**明说「未收录该省现行标准」**，不假装那就是该省规则。
- 律师费一行强制带口径括号；简版单子上另有「测算口径」区块给出文号。

### 2. 测算单默认改简版（`costSheetSimpleHtml`）

用户原话：「没有要求生成完整版测算单的，默认就用简版测算单，一页 A4 的图，可以复制的 MD」。

- 默认 `cost-sheet` 出**一页 A4 图 + 可复制的 MD**，同源同内容；`--full` 才出完整版
  （加各费用项成本占比条形图、成本大头提示、法律依据全文）；`--simple` 仍出纯文本。
- 新增 `costSheetSimpleHtml()`：与完整版共用 `feeRow2` / `feeTable`，只去掉图表与法条尾巴，
  加「测算口径」三行（诉讼费依据 + 律师费依据 + 市场调节价项）。表格行高按 `scale` 放大到
  1.14，配合 `min-height: A4_HEIGHT` 把版面铺满一页——不放大时内容只占 76%，打印出来像少了一页。
- 修：二审小计标签此前写「小计」，与一审「一审合计费用」不一致；MD 侧本来就是「二审小计」。

### 3. 新增两项守卫

- `check.ts --lawyer-fee`：档位结构（升序、末档 Infinity、费率不增、首档按件档 rate 0 不参与
  递减比较）、单调性（六个量级上标的额越大收费不减）、口径回归（78,200 元在广东/北京/江苏/重庆
  钉死）、省份识别回归、复核期过期 WARN。**加上当场抓到 10 条假警报**——首档 rate 0 被拿去和
  下一档比「费率递增」，据此改成跳过 rate 0 的档。
- `check.ts --cost-sheet` 扩充：简版 HTML 必须存在、必须按 A4 高度排版、**不得混入占比条形图**、
  必须含律师费口径；模板必须含「律师费口径」占位。

### 4. 修一处「指错方向」的硬编码

`costSheetHtml` 的 `localBasis` 原先写死 `s.jurisdiction.includes('广东')` 判断，其余省份一律
一句「按当地规定执行」。有了规则表就不该再写死一省，改为调 `briefBasis()` 输出
「省 + 效力 + 文号」一句。顺带修掉完整版 A4 超 2px（原先 localBasis 整段太长）。

### 5. 三个合计置顶，明细跟在各自合计下面

原版式是「一审明细 → 一审合计 → 二审明细 → 二审小计 → 合计诉讼费/律师费 → 总计」，
数字排在流水账末尾：读者要滑过两屏明细才看见一共多少钱，而当事人问的第一句恰恰是
「一共多少」。

新顺序写死为：

```
合计诉讼费用 / 合计律师费用 / ★ 一审 + 二审合计
◆ 一审合计  → 一审明细
◆ 二审合计  → 二审明细
```

- `feeTable()` 新增 `subtotalFirst`：合计行从表尾提到表头下，`subtotalLabel` 统一为
  「一审合计」「二审合计」（原「一审合计费用」「二审小计」，同一件事两个叫法）。
- 二审由「小计」升为「二审合计」并同样高亮——三个合计视觉权重一致，避免读者把二审
  当成脚注。
- 二审标「若有；未发生则不计」，一审 + 二审合计注明「二审发生时的全案成本」：二审不是
  必然发生，合并总数不能悄悄把「可能」写成「已发生」。
- 完整版同步：总计带从图表上方前移到标的带之下，法条与图表留在底部，仍是一页 A4。
- MD 与 HTML（简版/完整版）三处同序；`check.ts` 增顺序断言，四个合计锚点的 `indexOf`
  必须递增，改回旧顺序会当场变红。

### 6. 律师费规则的效力瑕疵随口径一起印出（`caveat`）

`LawyerFeeRule` 新增 `caveat` 字段。有的省级文件标注的有效期已过、续期情况待核，这类
不确定性原先只写在 `note` 与代码注释里——注释是给维护者看的，看单子的人看不到，单子上
照样印着「现行政府指导价」。

带 `caveat` 的规则会把这句话拼进 `basis`，随「测算口径」区块一起印出来：

> 律师费：……现行政府指导价（……）分段累计；**原文有效期至 ××××，续期情况待核，
> 签约前请向当地律协或律所核实**；二审按……

数字可以旧，出处不能模糊。

### 7. 随包示例主体一律虚构

`HELP.md` 里那段「照着抄」的简版示例，不写真实当事人名称、案号与管辖地，一律用虚构主体；
金额按同一套口径实算，保证示例仍可倒推（受理费、保全费、律师费各自能对上算式）。
示例的用途是教人怎么用，不是留档案情。

---

## v1.7.1（迭代 10）｜ 2026-12-03 ｜ 帮助说明补齐：唤醒词说人话，参数表另开一页

**性质**：**文档与帮助输出**。计算口径、既有命令语义均未变。

- 新增 `skill/HELP.md`（随包分发，22 个文件之一）：45 个计算器逐个列出（含 id）、
  「要给我什么」要素清单、六条示例问法、七种导出对照、结果怎么读、边界与免责。
- `cli.ts` 帮助分层：唤醒词（`？` `?` `help` `帮助` `说明`）与 `--help` 输出**使用者版**——
  能算什么／要给我什么／怎么问／怎么导出；参数明细收进 `--help=full`（等效 `--help-full`、`-H`）。
  此前说「帮助」得到的是一屏 `--format` / `--out` 开关，等于让使用者先学命令再提问。
- `SKILL.md` 快速帮助补「要给我什么」要素表（金额／时间／期间／地区／程序 + 缺省行为），
  并指向 `HELP.md`。
- 守卫（`check.ts`）：`HELP.md` 必须存在、七大类齐、**45 个计算器 id 逐个登记**、唤醒词五种写法、
  写明「升包不是唤醒词」；`cli.ts` 必须有 `printHelpFull` 与 `--help=full` 分支；包内必含文件加 `HELP.md`。
- **补两个流程缺口**（本轮实测踩到）：
  1. `build-release` 出包前**自动重建 `lib/` 派生物**——bump 后直接出包会打出
     「SKILL.md v1.7.1 + lib/version.mjs v1.7.0」的包，装完包内自检才报错，而包已经发出去了；
  2. `check.ts` 开发侧新增 **lib 桩版本一致性**断言，同样情况在出包前就 FAIL。
- `README.md` 沿革表补回 v1.6.0 / v1.5.1 两行（此前缺档）。

---

## v1.7.0（迭代 9）｜ 2026-12-03 ｜ 版本号迭代工具化 + 同版本不再谎报「已是最新」

**性质**：**发版纪律与工具**。计算口径无改动；把此前的「帮助口径」「打包口径」「数据时效复核」
三条未发版记录一并收进本版。回答的是一个真问题：**内容改了、版本号没升，升包会判「已是最新」。**

**1. 版本号迭代不再靠手改**（新增 `maint/tools/bump-version.mjs`）

- `patch|minor|major|x.y.z`，一条命令改 6 个文件的 20 余处锚点（`version.ts` / `package.json` /
  `SKILL.md` / `CARD.md` / `VERSION.md` / `LICENSE.md` / `README.md`），含 `RELEASE_DATE`、`updated`、
  包文件名里的紧凑日期（`_20261203_`）；默认干跑，`--apply` 才落盘。
- **沿革表历史行整行跳过**：初版把 `| **v1.6.0** | … |` 也当成「当前锚点」改写，
  实测把 v1.6.0 的条目改成了 v1.7.0——一条历史被抹掉、表里出现两行同版本。现按行结构判定，只增不改。
- 日期同理：只改「当前版本语境」的行（含新版本号或「发布日期」字样），不按日期串盲替换。

**2. `version.ts --check`：版本相同再比内容指纹（退出码 4）**

- 版本号是人工维护的，只比版本号＝把「有没有升版」这件事交给人的记性。现在两侧版本相同时继续比：
  递归收集文件 → 排序 → 逐文件 sha256 → 汇总取 16 位；`SKILL.md` 只比正文（打包会重写 frontmatter，
  那是形态差异不是内容改动），`examples/`、`scripts/config.json` 等本机数据不参与。
- 指纹不同：列出「更新源多出／缺少／两边不同」各前 5 个 + 两侧规模，明确说「内容改过、版本号没迭代」，
  **返回 4**；`升包` 收到 4 会追加一句怎么修（先 bump 再出包）。
- 套目录包（`legal-calculator-suite/SKILL.md`）与扁平包等价比对：zip 剥公共首段、目录下钻一层。

**3. 修掉三个会「指错方向」的真 bug**

- **frontmatter 缩进覆盖**：解析器按 `trim()` 匹配键，包内 `metadata:` 块里的 `version` 把顶层
  `version` 覆盖了。顶层升到 1.7.0、metadata 还是 1.6.0 时，`--check` 把源读成 1.6.0，
  比对结论整个反过来。现跳缩进行，只取顶层键。
- **core-loader 候选顺序写死「包内优先」**：开发侧同时有 `src/core/*.ts`（真源）与 `lib/*.mjs`（上次出包的桩）。
  桩滞后时 `check.ts` 拿旧桩当基准，把刚升上去的 v1.7.0 报成「锚点出现 v1.7.0，应为 v1.6.0」。
  现按环境判定：有 `src/` 就源码优先；`check.ts` / `cli.ts` 改用 `CORE_CANDIDATES('version')`，不再各写一份。
- **`check.ts` 的 slug 校验**此前写成 `else if` 挂在前一条断言后，条件永假、形同虚设（上轮已修，此处归档原因）。

**4. `check.ts` 新增【4】版本迭代纪律（`--bump`）**

以最近 tag 为基线（无 tag 用 HEAD）`git diff --name-only`，有代码类改动（`src/`、`skill/scripts/`、
`skill/lib/`）而 VERSION 与基线相同 → WARN 并给出 bump 命令。只 WARN 不 FAIL：改注释也属改动，
一刀切会逼人升无效版本；无 git 环境静默跳过。

---

## 数据时效复核（未发版）｜ 2026-12-03 ｜ 全量体检 16 项全绿

**性质**：**数据账与体检**。计算口径无改动，版本号未变。

- **一年期 LPR**：核实为 **3.0%**（2026-11-20 央行授权公布，连续 18 个月未变，5 年期以上 3.5%），
  `LPR_DEFAULT = 3.0` 无需改动；登记复核期由 2026-12 推至 **2027-03**；
- **公告费／公证费／鉴定费／评估费**：属市场调节价，无全国统一数字；本轮复核「性质未变、默认值仅示例」，
  复核期推至 **2027-06**（使用时应按实际报价填）；
- **体检**：tsc 0 错、双构建、出包 4 件体积自检 4 项 OK、`check` FAIL 0 / WARN 0、`dev-rules` 全过、
  开发侧与包内 `smoke` 45/45、`audit` 70/70、包内 `check` FAIL 0、成本单 50,475.24（11.99%）＋PNG 一页 A4、
  七格式 7/7、HTML 自包含、渲染质检通过（8 分类 / 48 标签 / 窄屏结果条）、`SHA256SUMS` 4/4、`unzip -t` 3/3。

---

## 帮助口径（未发版）｜ 2026-12-03 ｜ 唤醒词只出帮助，`升包` 是升级动作

**性质**：**交互口径**。计算口径与版本号未变。

- 唤醒词固定为 `？` `?` `help` `帮助` `说明`，只说这些时输出「快速帮助」，不反问、不让对方先描述需求；
- **`升包` 不是唤醒词**，是升级指令（动作）：
  `升包` 查已登记的更新源／`升包 <源>` 比对／`升包 <源> --apply` 安装（先打印覆盖清单，再整目录备份）；
- `version.ts --check` 的退出码改为有语义：0 不需要升级、1 有更新、2 源不可用、3 源版本更低，
  避免「已是最新」时还提示去安装。

---

## 打包口径（未发版）｜ 2026-12-03 ｜ 一个包通吃三平台，发布件 6 件→4 件

**性质**：**打包与分发**。技能功能、版本号（v1.6.0）均未变，改的是"发出去的文件长什么样"。

- 平台 `name` 与 `slug` 统一为 `legal-calculator-suite`；中文「法律计算器大全」只在
  `display_name` 与包名第一段；
- **同一个包，两个平台显示不同语言**：WorkBuddy 读 `display_name` 显示中文，千问读 `name`
  显示英文 `legal-calculator-suite`。一份 `SKILL.md` 同时写着两者，**不再需要平台专版**；
- **修正**：通用 `.zip` 原先只把展示名写进 `metadata`，顶层缺失，装进 WorkBuddy 会显示英文
  标识；现改为顶层与 `metadata` 双写同一串中文；
- 发布件：`.skill`（WorkBuddy 原生形态／更新源）＋ `.zip`（扁平通用，三平台通吃）＋
  `.html`（单文件网页）＋ `-src.zip`（源码归档）。**取消豆包专版与千问专版**；
- 起因是平台报 `17416: ready skill "X" cannot be overwritten by legacy latest`——同名技能已存在，
  zip 上传不许覆盖。新增 `maint/tools/install-local.mjs` 走文件层安装，一步到位且自动归档旧副本。

**踩坑**：一度以为病因是体积／脚本／目录层级，造了四档探针逐个排除，结果四个包共用一个 name，
第一个装成之后全被同一守卫挡住——探针自己把自己堵死。教训：**一包一名，且都不能是库里已有的名**。

**顺带修复**：CLI 的 `--k v` 空格写法此前被解析成布尔 `true`，金额字段收到 `'true'` 后
**不报错地算成 0**（`preservation-fee --amount 10000000` 输出 0.00）。现两种写法等价，
并在 `check.ts` 加了指纹守卫，旧写法重现即 FAIL。

**验证**：五件重出；`quick_validate.py` 对扁平包与千问版均判 valid；包内 `check` FAIL 0、
`smoke` 45/45、`audit` 70/70；HTML 外链脚本 0；`SHA256SUMS.txt` 5 行 `sha256sum -c` 全 OK；
空格写法实测：`preservation-fee --amount 10000000` → 保全财产数额 10,000,000.00、
`cost-sheet --amount 420935.30 --insurance-rate 2.5` → 50,475.24（11.99%）。

---

## v1.6.0（迭代 8）｜ 2026-11-19 ｜ 新增「诉讼成本测算单」模板（cost-sheet）

**性质**：**功能**。呈批/报价场景的单页成本单：一页 A4 图（上文字下图表、法律依据贴底）+ 紧凑可复制 MD。

- 一审/二审费用分列，各细项与总计均算「占标的额比」；缺项可空（null 不参与合计）；
- 受理费/保全费/保全保险费/律师费缺省按标的自动测算，二审受理费按第十七条同标准预估，均可手填覆盖；
- 自动生成「成本大头」结论行（最大费用项及其占全部费用比）。

**踩坑**：其一，calcFee 必须 defaultValues 打底（漏默认参数 → 律师费 0、保险费裸费率）；
其二，`percent()` 口径是已乘 100 的数值，需补 %；其三，headless 截图在「窗口≈内容高」时尾部块丢失
（探针改读 scrollHeight + shotToPng 加 minHeight 下限；flex-grow 在该路径不可靠，版式改纯文档流）。

**验证**：惠州案实跑——标的 55,821 → 总计 8,469.27、占比 15.17%；PNG 1800×2546 精确 A4、
法律依据完整；tsc 0 错；check FAIL 0。

---

## v1.5.1（迭代 7）｜ 2026-11-04 ｜ 数据换季：工亡基数 2025 年度 ＋ 2027 节假日官方安排

**性质**：**修复**（使用者指令「修复问题，发布新包」）——消化全部 4 项数据时效 WARN。

- **工亡补助金基数**：`URBAN_INCOME_DEFAULT` 54,188 → **56,502**（2025 年度城镇居民人均可支配收入，
  国家统计局 2026-01-19 发布）；audit work-death 期望值同步（1,083,760 → 1,130,040）。
- **2027 节假日**：按国办安排更新——春节 2/5 起连休 9 天、劳动节 **4/30—5/4**、
  端午 6/9 与中秋 9/15 各仅 1 天；**补班日官方稿未列，按规则推定**（2/20、2/21、5/8、10/9、10/10）
  并在注释与 FRESHNESS 明示推定属性。原推定表三处与官方不符（劳动节错日、端午中秋多放两天），
  属本轮真修复。
- 其余两项 WARN 核对后属「登记描述过时」而非数据错误（工伤口平为输入示例、社保为全国统一费率档），
  改写描述并推复核期。

**踩坑**：改 src/core 后 smoke 仍出旧值——`core-loader` 先加载包内 `lib/` 旧 bundle，
**改数据必须先重建 bundle 再跑 smoke/audit**（开发侧也不例外）。

**验证**：tsc 0、smoke 45/45、audit 70/70、check FAIL 0 **WARN 0（清零）**、dev-rules 全过、
2027 节假日 17 个边界日期判定自验 ALL PASS、浏览器 5 套回归全 PASS。
三件套 `法律计算器大全_v1.5.1_20261104_(legal-calculator).{skill,zip,html}` 重出，
sha256 3/3、unzip -t 2/2、安装形态四脚本全绿。

---

## v1.5.0 发布补丁（迭代 6 · 发布前验收）｜ 2026-10-30 ｜ 包内 `version.ts` 规模报 0

**性质**：**修复**。发版前把 `.skill` 解到空目录复跑，发现包内 `version.ts` 报
「计算器 0 个（0 个模块）」。

**修**：`countCalculators()` 的包内分支由「正则静态扫描 `lib/calculators.mjs`」改为
「**运行时加载** bundle 取 `ALL_CALCULATORS.length` / `CATEGORIES.length`」。

**两次走错的路**（记下来免得重走）：
1. 全局数 `id: "..."` → 得 52（混入 `CATEGORIES` 的 7 个分类 id）；
2. 只数 `ALL_CALCULATORS = [...]` 块 → 得 0（该数组是 `...xxx` 展开写法，字面量里没有 `id`）。

结论：bundle 是压缩派生物，**别用文本扫描猜它的形状**；要数据就加载它。静默的错数字
（"0 个"看着像包坏了）比抛错更危险。

**顺带修格式清单失真**：PNG 已是第 7 种格式，`cli.ts` 帮助与其头部注释、Excel 缺依赖提示、
`CARD.md` 一句话简介与 tagline、`SKILL.md` 一句话简介仍停在 6 种或更少——四处补齐 PDF / PNG。

**验证**：安装形态 `version.ts` 输出「计算器 45 个（7 个模块）　脚本 7 个」；smoke 45/45、
audit 70/70、包内 `check.ts` FAIL 0；包内七格式（md/html/png/word/pdf/txt/excel）实测 7/7。
三件套按 `DEV_SPEC` 命令块重出，`.skill` 顶层目录为 `legal-calculator/`（25 个文件），
sha256 3/3、`unzip -t` 2/2、`check.ts` 逐字节比对 20 个文件双向无差集。

---

## v1.5.0（迭代 6）｜ 2026-10-20 ｜ 法律依据开关 ＋ 五档快捷试算 ＋ PNG 长图导出

**性质**：**新增**（使用者指令「法律依据设置成开关显示，报告中可以按照开关控制入报告。
标的金额输入中增加五个已拟定的金额可快速输入，供快速输入后做简单的近似金额测算。
生成的报告能不能增加一个生成图片格式，不能绘制图片，生成报告截图也行」）。
三个设计问题（依据开关放哪层／五档金额取哪档／PNG 覆盖范围）用户拒绝回答，
按推荐方案执行并写下理由。

### 一、法律依据开关（两处各管各的）

- **结果页**（`ResultView` ＋ `CalcPage`）：标题行右侧小开关「显示中 / 已收起」，
  收起只影响当页显示，偏好写 `localStorage('legal-calculator.show-basis')`（默认显示）；
- **报告中心**（`ReportBuilder`）：沿用 `includeBasis` 控制**写不写进报告**，
  四个开关各补一句说明，并明示与结果页开关互不牵连——收起只是为了看清结果，
  报告该有的依据照样在。

### 二、五档快捷试算金额（`QUICK_AMOUNT_PRESETS`）

主金额字段（`emphasis` 且 `type === 'money'`）下新增「试算」行：
**1 万 / 10 万 / 50 万 / 100 万 / 1000 万** 五档，点一下即填并即时重算。
档位刻意跨越费率断点（1 万小额诉讼、10 万保全费 0.5% 起征、50 万/100 万受理费换档、
1000 万保全费封顶已触发）——用途是先把量级摸清，不是精确填写。

### 三、PNG 长图导出（第 7 种导出格式）

- `src/core/reportImage.ts`（新）：从 `ResolvedReport` **按数据模型重排**成
  A4 宽度（900px）、内联样式的自包含 HTML → `composePng()` 走
  SVG `<foreignObject>` → canvas → PNG，**零新增依赖**；
  为什么不是截屏：截图拿不到一屏之外的内容，报告要完整、可控、可复现；
  为什么必须内联：SVG 当图片加载时读不到外部样式表；
- 接入导出体系：`ExportFormat` 加 `'png'`，`validateExportPayload` 改 async、
  校验 PNG 魔数 ＋ IHDR 宽高（≥200×200），防"半张图/纯白底"蒙混过关；
- **CLI 路线**：Node 无 DOM，`shotToPng()` 两步走——往 HTML 尾部注入探针脚本，
  `--dump-dom` 从 `<title>` 读回 `#report-root` 真实高度，再按精确高度
  `--screenshot --force-device-scale-factor=2` 一次截全。
  **踩坑**：第一版按字数估算窗口高度，实测出 60000px 高、九成空白的图，
  教训是必须真量（已写进函数注释）；
- 网页端 `exportOne('png')` 产 Blob 下载，校验报告给出实际像素尺寸。

### 验收

tsc 0 错；浏览器端 `verify-png.cjs` 6 项全 PASS（出图非空 / 尺寸 1800 宽 /
落盘 >50KB / includeBasis=false 图变矮 / exportOne 校验通过 / MIME image/png）；
CLI `--format png` 实测 10 项报告出 1800×25124px 长图，底部完整到页脚无空白。

---

## v1.0.0 ｜ 2026-10-20 ｜ 铁律规范首次导入

**性质**：新增（非纠错）。

**内容**：由两份上游规范合并为 `dev/DEV-RULES.md`：

| 上游 | 版本 | 处置 |
|---|---|---|
| 《技能开发规范（通用铁律）》 | v1.0.0（16 条） | 归档至 `dev/archive/`；**初版判为"两项独有款并入"**——该判断已于 v1.0.2 订正为**八项**（见 v1.0.2） |
| 《开发工程规范（铁律）》 | v1.43.3（24 条） | **作为唯一真源**，24 条结构与编号全部沿用 |

**并入的两项 v1.0.0 独有款**：

- **无 git 时行区间的退化写法**（上游 `6.3`）→ 落入 `DEV-RULES 8.3` 的引用块；
- **复核者也要被复核——先实测再动手**（上游 `13.4`）→ 落入 `DEV-RULES 16.4.7.1`
  （先独立核事实：查谁的依据可复现，不预设哪方对），并与 `16.4.7.3`（真缺陷由 AI 修）、
  `16.4.7.4`（不得以"我认为没问题"覆盖复核意见）构成三角——**三条合起来才对称**。
  > **2026-10-20 订正**：原记作 `16.4.10`，该款在 v1.0.0 版`16.4` 下**不存在**（只到 `.9`），
  > 属本文件重建时的**悬空引用**，已改指 `16.4.7.1`（12.5.1.1 所述病征）。

**项目适配（与上游的差异，逐项登记）**：

| # | 差异 | 理由 | 位置 |
|---|---|---|---|
| 1 | 守卫名全部换成本项目实有的（`check.ts`／`smoke.ts`／`audit.ts`／`version.ts`／`tsc`），上游 `check-dev-rules.py` 等一律改标"**缺口**" | 上游脚本在本项目不存在，照抄会让人以为已有守卫（`12.5.5`：把缺口标成已有更坏） | `12.5`、`24.3`、附录 B |
| 2 | 分发包命名小节以本项目"四段连字符"为准，同时**明示**与上游"下划线 ＋ 括号 slug"的差异 | 现行写法已被 15 处锚点与守卫正则依赖；改口径属独立改动项 | `20.1` |
| 3 | 新增 `19.2.1`：本项目版本串为**大写 `V`**，与 `19.2` 的小写要求不一致，作为**例外显式登记** | 同上 | `19.2.1` |
| 4 | 新增 `12.2.5`：本项目三个数字真源与实算命令 | 上游是"通用规范"，落到本项目须指明真源在哪 | `12.2.5` |
| 5 | 新增附录 B：本项目守卫清单 | 便于 `24.3` 表对号；`A.4` 的"守卫"定义要求"跑得起来、拦得住"，须能指出是哪个 | 附录 B |

**踩坑记录**：

- 上游 v1.43.3 有 4 处引用自身项目实体（`maint/DEVLOG.md` 的"防治缺口"表、`pack.py`、
  `doc-compliance-review/scripts/check.py`、`version.json`）。**不能整段照搬**——
  照搬会让读者以为本项目有这些文件。处置：**保留规则、换成本项目对应物、无对应物则标缺口**。
- 上游 `12.5.7` 的缺口表分为甲组（按状态）与乙组（按条件），且**明令两组不可互相援引**。
  本项目的缺口表按此分组落在 `maint/DEVLOG.md`，**未并入 `DEV-RULES.md`**——
  因为缺口是**过程状态**（随补随消），属过程层，不属规范层（`12.1` 分层表）。

**验证**：见 `maint/DEVLOG.md` 同日条目"验证与质检"节（结构自检 10 项全过、注入测试 6/6 拦住、
正式文件未污染）。

---

## v1.0.1 ｜ 2026-10-20 ｜ 新建规范结构自检守卫

**性质**：新增（闭合 v1.0.0 登记的缺口 1）。

**内容**：新建 `maint/tools/check-dev-rules.ts`，把 `DEV-RULES 第 2 条`（文档结构与编号）
与 `24.3.4`（落实表登记完整性）从"人工通读"升级为**自动断言**：

| # | 检查项 | 对应条款 |
|---|---|---|
| 1 | 条号连续（无缺、无重、递增） | `2.1` |
| 2 | 章区间覆盖（章名写的"第 A—B 条"与实际收录吻合） | `2.6`（部分） |
| 3 | 目录锚点与正文一一对应 | 目录 |
| 4 | 行首加粗标题段落须带 `N.M` | `2.2` |
| 5 | 各级编号连续（`N.M`／`N.M.K`／`N.M.K.L`，不跳号、不重号） | `2.1` （v1.0.2 起为逐级下钻；v1.0.1 原为只查二级）
| 6 | 引用真实性（`第 N 条` 与反引号编号单元须存在） | `12.3.3`、`22` 第 2 行 |
| 7 | 禁用字符（圆圈数字等） | `2.4`、`22` 第 8 行 |
| 8 | 24.3 表登记完整性（无漏、无多、无重） | `24.3.1`、`24.3.4` |
| 9 | 落点词表（须属四态） | `24.3` |
| 10 | **底线断言**：解析到的条数不得少于 24 | `12.5.5.2`（防"零个维度判绿"） |

**注入测试（`16.2`）**：6 类注入全部拦住——条号缺失、章区间错、未登记落点、落点非四态、
禁用字符、引用悬空。**其中"引用悬空"首轮打瘸点未命中，判"没验到"重做**（`12.5.5.3.2`）。

**未覆盖（如实登记，不标"已有"）**：

- `2.6`「章必须名副其实」——判断"章名概括得住全部条"须读懂内容，机器判不了；
- `12.5.5.3.4` 元自测脚本——仍缺。

**踩坑记录**：

- 检测器开发中被自身反复误报 6 轮，**全部是检测器问题、文档本身正确**。根因是把"引用处"当成
  "定义处"、把版本号示例（`1.7.0`）当成编号单元。最终判据改为"**行首 ＋ `**` ＋ 编号**"才算定义，
  并显式排除「并入本文件…」这类讲上游编号的行。
- 一次 `Edit` 误删换行，已修复并复检。

---

## v1.0.2 ｜ 2026-10-20 ｜ 质检复核订正（六项漏并入 ＋ 守卫三处缺陷）

**性质**：**纠错**（非新功能）——按 `DEV-RULES 17.4`，纠错须在 CHANGELOG 写明。

**起因**：按 `DEV-RULES 16.4` 做独立盲审，复核者提出 7 条意见。逐条实测后
**6 条成立、1 条部分成立**（详见 `maint/DEVLOG.md` 同日"独立质检复核与订正"节）。

### 一、规范内容订正

| # | 订正内容 |
|---|---|
| 1 | **「v1.0.0 只并入两项」的判断被推翻**——实际**六项被漏**。合并口径改订为**八项表格**，并在正文声明"初版只并入两项……六项被漏"，逐项给出"为何算独有（v1.43.3 缺什么）" |
| 2 | 补入 **10 个编号单元**：`13.3`、`13.4`、`14.1`、`14.2`、`18.1.1`、`18.1.2`、`18.6`、`18.7`、`22.2`、`22.3` |
| 3 | 删除全部"`check.ts --anchors` 检查 15 处锚点"表述——**实测该守卫无任何计数代码**，改为"五个文件逐行等值比对，该守卫不做锚点数计数" |
| 4 | `12.5` 缺口表第 3 项状态由「已有（有限覆盖）」改为「**部分**」——原写法与 `12.5` 状态词口径自相矛盾 |
| 5 | `24.3` 表第 22 行降级为落点「人工」——原声称"日期补零""特殊编号字符"有 `check.ts` 守卫，**实测 `FAIL 0`，属双份虚报** |
| 6 | 修正 2 处 `12.5.7` 悬空引用（真实定义是 `12.5.6`） |
| 7 | 合并口径表中上游条号统一加源前缀 `v1.0.0 §x.y` / `v1.43.3 §x.y`——裸写会被读成本文件编号（`12.3.3`） |
| 8 | `24.3` 表第 13／14／18 行补写新增条款的落点与"为何无守卫"的理由 |

### 二、守卫（`check-dev-rules.ts`）三处缺陷

| # | 缺陷 | 性质 |
|---|---|---|
| 1 | **重号检查是死代码**：编号收集用 `Set` 去重后再分组，`sorted[i] === sorted[i-1]` 永不成立。注入"同号定义两次"报 `✓ 全部通过` | **假过** |
| 2 | **只查二级**：`if (k.split('.').length !== 2) continue`，三级跳号放行 | **假过** |
| 3 | **`tocEnd` 取第一个 `---` 后无范围断言**：分隔符被删会把正文切进目录集合 | **假过**（复核意见 6） |

修法依次为：另建 `clauseOrder: string[]` 按出现顺序累加（不去重）／改为按**直接父**逐级下钻／
目录区块内**只允许**目录条目行与空行（正向断言）。**修第 1 项时曾误拦 125 项**（把各级祖先算进
同一父节点层），已在正式文件上发现并修正——**守卫改完必须先在正式文件上跑一遍**。

### 三、验证结果

| 项 | 结果 |
|---|---|
| 结构自检 | ✓ 10 项全通过（改前 20 项失败 → 改后 0 项） |
| 注入测试（新增条款逐类） | ✓ 6/6 拦住：重号、三级跳号、定义被破坏、子款跳号、条款删改、引用悬空兜底 |
| 注入测试（目录范围） | ✓ 2/2 拦住：收尾被删、目录少一条 |
| 正式文件未污染 | ✓ `sha256sum` 注入前后一致，副本已删 |
| 技能侧 | ✓ `check.ts --anchors` 与 `--package` 均 `FAIL 0 / WARN 0` |

**未修（如实登记）**：无。复核 6 已修，唯修法与复核建议不同（复核建议"找不到分隔符报错"
不足以拦住，改为正向断言），理由见 DEVLOG。

**规范自身仍未覆盖**：`2.6` 章名名副其实、`12.5.5.3.4` 元自测脚本——两项均无守卫，结转下轮。

---

## v1.0.3 ｜ 2026-10-20 ｜ 以 v1.0.0 整体重建 ＋ 自检维度编号对齐

**性质**：**纠错 ＋ 补缺**（`17.4`：纠错须写明）。

**起因**：开发者上传《开发工程规范（铁律）v1.0.0》，指令"**导入铁律以这份为准**"。
导入时逐号对差，发现**上一版漏了 46 个编号单元**，属重大缺口，故整体重建。

### 一、规范重建（`dev/DEV-RULES.md`）

| # | 内容 |
|---|---|
| 1 | **整体重建**：以 v1.0.0 为源逐字搬运，上游 **210 个编号单元一个不缺**（旧版仅 193 个——`3.4` 实算：`grep -oP '^\s*(?:-\s+)?\*\*\K\d{1,2}(?:\.\d{1,2}){1,4}'` 去重计数） |
| 2 | **补回 6 个整节**：`4.3.1—4.5`、`6.3—6.3.4`、`7.1.1`／`7.4.3`／`7.5`、`8.1.1—8.1.6.3.3`、`12.5.1.1—12.5.7.2`、`3.5` |
| 3 | **删除自创重复款**：旧版 `12.5.5.1—12.5.5.3.4` 实为上游 `12.5.4.1—12.5.4.3.4` 的重复；`12.5.6.1/2` 实为 `12.5.7.1/2`。重建后**回归上游编号** |
| 4 | 仅新增 4 个项目标注款：`12.2.5`（三数字真源）、`13.2`（第 6 类实例测试缺口）、`19.2.1`（大写 `V` 例外）、`19.3.1`（三条版本机制路径）。**实测差集 = 上游 210 ＋ 新增 5（含下条 `20.5`）＝ 215**，与上游**无一缺失、无一错号** |
| 5 | **新增 `20.5`**：如实登记本项目包名与 `20.1` 的三处冲突（分隔符／版本前缀／技能 ID 括号），不改规范迁就现状 |
| 6 | **新增附录 B**：本项目自检守卫清单（14 维落实状态 ＋ 缺口 ＋ 验证方式），补回旧版两处指向"附录 B"的悬空引用 |

### 二、`24.3` 表五处虚报守卫（**本轮最重要发现**）

补附录 B 时对号，发现表里**声称有守卫、实际没实现**五行——文档宣称的覆盖度**比实际高一大截**，
而脚本"跑绿"恰好掩盖了它：**未实现的维不输出任何行**，`12.5.4.2` 的"零个维度自然零个错误"
在此以另一种形态复现。

| 条 | 原写 | 实况 | 改为 |
|---|---|---|---|
| 2 | 守卫 (1)(5)(11)(12) | (12) 未实现、编号亦错 | (1)(2)(3)(4)(11) |
| 11 | 守卫（(8) 兜哈希） | **(8) 根本不存在** | **人工** |
| 19 | 守卫（(7)(8) 兜版本串） | **(7)(8) 均不存在** | 守卫＋人工 |
| 20 | (6) 维兜大写扩展名 | **(6) 未实现** | 注明缺口 |
| 22 | (10)(5) 有守卫 | **(10) 未实现**、(5) 只做字符半边 | 拆为"已落地／声明有守卫实为缺口" |

### 三、守卫（`check-dev-rules.ts`）维度编号对齐 ＋ 新增 `(3b)`

**问题**：规范正文写「见自检第 (N) 项」，脚本却只有 10 项自编号，两边对不上——
照条文找守卫，找到的是另一项，**等于没有守卫**。

| # | 改动 |
|---|---|
| 1 | 脚本头部建立 **14 维对照表**，所有输出 tag 改为 `(N) 名称` 形态，**编号即契约** |
| 2 | **新增 `(3b)` 跨文件条号引用**（`12.5.1.1.1` 要求，此前完全没实现）：扫 `maint/tools`／`skill`／`src` 下 `铁律 N.M`，范围外／不存在即报错 |
| 3 | `(3b)` 判据按条文四条边界写死：只认带"铁律"二字／只认机械悬空／开发日志豁免／限三个根目录 |
| 4 | `(3b)` **结论行拆分计数**：把"脚本自身注释里的举例"从"真实引用"中剔除——否则守卫在验自己，属自证 |
| 5 | 修 4 处误判：单条章区间（`第 12 条`）／目录引言跨行／版本号 `2.7.0` 豁免／禁用字符反例 `(1)` 豁免 |

**现落地 10 维**：`(1)(2)(3)(3b)(4)(5)(9)(11)(13)(14)`；
**仍缺 5 维**：`(6)` 扩展名小写、`(7)` 版本串、`(8)` 跨侧哈希、`(10)` 软指代、`(12)` 元规则归属。

### 四、验证结果

| 项 | 结果 |
|---|---|
| 结构自检 | ✓ 全部通过（24 条／57 个父节点／10 维） |
| `(3b)` 边界注入 | ✓ 4/4：`铁律 9.7` 拦住、`铁律 25.1` 拦住、裸写 `第 9.7 条` 豁免、写进 DEVLOG 豁免 |
| 4 处误判修正的两向注入 | ✓ 6/6 有区分度（含 `12.7.0` 拦住／`2.7.0` 豁免的边界对） |
| 附录 B 新增后复检 | ✓ 未破坏目录、编号、`24.3` 表 |
| 正式文件未污染 | ✓ 注入均 `cp` 备份还原，`git diff` 无残留 |

### 五、未做的（如实登记，均结转下轮）

| # | 事项 | 理由 |
|---|---|---|
| 1 | **包名改成 `20.1` 口径** | 属 `16.4.3.1` 不可逆（已交付链接、台账失效），须开发者确认 |
| 2 | **补齐 5 维守卫** | 每维均需独立设计与注入验证，本轮已用尽预算 |
| 3 | **元自测脚本化**（`12.5.4.3.4`） | 本轮 20 项注入均**手跑**，无脚本证明"打瘸必报" |
| 4 | `2.6` 章名名副其实 | 属判断，机器判不了（`24.3.3` 承认） |

---

## v1.0.4 ｜ 2026-10-20 ｜ 包名与版本串全部统一到铁律口径

**性质**：**纠错 ＋ 口径统一**（开发者指令「全部统一」；属 16.4.3.1 不可逆项，已经开发者确认后执行）。

| # | 内容 |
|---|---|
| 1 | **包名统一到 `20.1`**：三件套重出为 `法律计算器大全_v1.4.2_20261020_(legal-calculator).{skill,zip,html}`；旧连字符三件套**删除**（开发者确认）。`20.5` 由"差异登记"改写为"已统一" |
| 2 | **包名真源收敛**：`check.ts` 新增 `packageName()`；`DEV_SPEC.md` 打包段重写为 `NAME="${PRODUCT}_v${VER}_${DATE}_(${SKILL_ID})"`，并注明两处不得另拼（20.4.2） |
| 3 | **技能版本串改小写 `v`**：当前值 17 处（SKILL/VERSION/CARD/LICENSE/README/EVALUATION）；历史沿革行不动（20.4.3）。`19.2.1` 例外作废 |
| 4 | **守卫文案跟进**：`check.ts` 锚点报错、`version.ts` 全部输出（22 处）改小写；解析正则 `V?` 本就可选，历史版本仍可解析 |
| 5 | **banner 旧名修复**（意外发现）：`make-assets.py` 标题硬编码「法务计算器大全」、落款写死 `V1.2.0`，已生成图一直印旧名随包分发。标题改正、落款改为运行时读 `src/core/version.ts`（读不到即非零退出），重新出图 |

### 验证

tsc 0 错；smoke 44/44；audit 68/68；check.ts FAIL 0；`version.ts --check` v1.4.2 一致；
sha256sum 3/3；unzip -t 2/2；check-dev-rules 全部通过；HTML 渲染 7 大类齐全；旧名残留（非史实区）0。

---

## v1.0.5 ｜ 2026-10-20 ｜ 按铁律全文检查（全库 5 类问题 ＋ 守卫补两处盲区）

**性质**：**纠错**（`17.4`）。

| # | 内容 |
|---|---|
| 1 | **28 处圆圈数字**（README 版本表 24 ＋ DEVLOG 4）改 `(1)(2)`（`22 第 8 行`） |
| 2 | `SKILL.md` description「当用户需要」→「当需要」（`A.3.6` 废词） |
| 3 | `LICENSE.md`「全文见下」→ 指明具体章节（`22 第 2 行` 软指代） |
| 4 | `SKILL.md`「均读取此处」→「均读取该文件」 |
| 5 | **`DEV-RULES 16.4.10` 悬空引用 3 处**（该款不存在，`16.4` 只到 `.9`）→ 改指 `16.4.7.1` |

### 守卫补盲区

| 维 | 原判据 | 修后 |
|---|---|---|
| `(5)` | 只扫 `DEV-RULES.md` | 扫本文件 ＋ 9 份现行文档，零文件即失败 |
| `(3b)` | 只认「铁律 N.M」 | 同认「DEV-RULES N.M」（本项目的主要写法） |

两处均是"**守卫在跑也报绿，但被检范围窄了**"——`12.5.4.2` 假过的另一种形态。
注入验证：圆圈数字 `(1)` 形态对撞（注入 `①`，同行给出替代写法 `(1)` 作反例标记）拦住、`DEV-RULES 99.9`／`20.9` 拦住，还原复绿。

tsc 0 错；smoke 44/44；audit 68/68；check.ts FAIL 0；check-dev-rules 全过；sha256sum 3/3。

---

## v1.4.2（迭代 2）｜ 2026-10-20 ｜ 修复项目档案互相清空

**性质**：**纠错**（使用者报告）。

**病征**：律师服务费页（所有计算器页同源）项目档案中：填项目名称 → 改时间，名称被清空；
填项目人、添加当事人同理——**每填一项就清掉其余项**。

**根因**：`ProjectMeta` 发增量 patch，`CalcPage` 却把 `onChange` 直连 `setMeta`（React 整体替换）。
报告中心同组件无此病（其 `updateItem` 是合并写法），证明病在调用方。

**修法**：`setMeta((prev) => ({ ...prev, ...patch }))`。

**验证**：puppeteer 端到端 11 步断言全过；临时还原旧代码 7 项当场失败（区分度成立）；
tsc 0 错、audit 68/68、check.ts FAIL 0；三件套已重出。

---

## v1.4.2（迭代 3）｜ 2026-10-20 ｜ 争议标的额强调＋跨计算器复用

**性质**：**优化**（使用者指令「争议标的额框加红加粗显著，很多费用计算都可以复用争议标的额」）。

**两件事**：

1. **主金额视觉强调**：`FieldDef` 新增 `emphasis?: boolean`；`CalcForm` 对该类字段渲染
   `field-emphasis` 块（红色左边条＋浅红底、label 700 加粗红字、「主参数」红底角标、
   输入框 2px 红边、输入值 16px 加粗红字）。共 15 个字段打标：争议标的额 6、
   本金类 5（借款本金／未清偿债务本金／本金／违约所涉价款／欠付价款）、
   涉及金额（公证）、鉴定标的额、评估值/标的额、涉及财产争议金额、知识产权争议金额。
2. **主金额跨计算器复用**：App 层持有 `sharedAmount`（localStorage 键
   `legal-calculator.shared-amount`），「加入报告」时记下本页主金额（键集合
   `REUSABLE_AMOUNT_KEYS`：amount/principal/propertyAmount/ipAmount/value——
   **不纳入**保全数额、执行金额、工资，口径不同混用必错）；换到下一个含主金额的
   计算器自动铺入，字段下方给「已沿用上一个计算器填写的标的额」提示与
   「改回默认值」按钮；重置表单即清掉复用值。

**验证**：`maint/scratch/verify-emphasis.cjs` puppeteer 端到端 14 项断言全过
（强调样式计算值逐项核对、复用/提示/改回默认/重开页面仍记得/无主金额页不受影响）；
tsc 0 错、smoke 44/44、audit 68/68、check.ts FAIL 0、check-dev-rules 全过；
三件套已按 `20.1` 重出并 sha256sum 3/3、unzip -t 2/2、HTML 外链 0 渲染 7 大类齐全。

---

## v1.4.2（迭代 4）｜ 2026-10-20 ｜ 多方案比对

**性质**：**新增**（使用者指令「有时候需要方案 1 金额主张，又有方案 2 金额主张，能否搞多方案比对」）。

**功能**：每个计算器页新增「单一测算 / 多方案比对」切换。比对模式下：

- **案件共用参数**只填一次（如受理费的诉讼请求金额，`FieldDef.shared` 标注），
  各方案共用；其余字段每个方案各填各的——两套主张的差别只体现在分歧项上。
- 方案卡可改名、复制、删除，一键「增加方案」；右侧「方案速览」并列各方案主结果，
  金额型结果自动标「最低」（绿）／「最高」，头部给**最大差额**。
- 底部**方案对比表**：主结果行、与最低方案差额行、各分歧参数行（相同参数灰显）；
  主结果不是金额时（如「调解 / 和解」）只并列展示，**不硬比大小**。
- 「全部方案加入报告」：报告中心收一项「XX（N 方案比对）」，预览与全部六种导出
  （Markdown / Word / Excel / HTML / PDF / 纯文本）出**方案对比表**＋各方案计算明细。

**实现**：`src/core/compare.ts`（纯函数：mergeValues 补默认值、compareOptions、
isSharedField、differingKeys、diffText）；`CompareView.tsx`；`CalcForm` 加 `bare`
模式（面板内嵌多表单）；`ReportItem.options`；`resolveReport` 比对分支；
Markdown 与 HTML 两条导出路径各加对比表段。

**验证**：`maint/scratch/verify-compare.cjs` 14 项断言全过（切换入口、默认两方案、
共用参数全页唯一、改方案 B 减半情形 → 8,800 vs 4,400 且差额 4,400 标「最低」、
增加方案变 4 列、报告项标题与预览对比表）。
守卫全绿：tsc 0、smoke 44/44、audit 68/68、check.ts FAIL 0（--package 亦 0）、
check-dev-rules 全过；三件套重出，sha256sum 3/3、unzip -t 2/2、HTML 外链 0、
渲染 7 大类＋「多方案比对」齐全。

**踩坑**：

1. **共用参数未填时方案静默算 0**：merged values 只做 `{...shared, ...own}`，
   共用参数面板没动过时 `shared={}`，`amount=undefined` 传入计算器得 0.00——
   **假结果不报错**。修：`mergeValues()` 逐字段回退 默认值，并注明为什么。
2. **React 受控 select 的原生赋值**：`HTMLSelectElement` value setter + `change`
   事件在 React 18 不触发 onChange，补发 `input` 事件后才生效（与 input 同理）。
3. **比对项加报告两次丢数据**：一版把合并参数放 `options` 外层（被
   `makeReportItem` 的 values 兜底路径吞掉），报告侧又收到 undefined；最终改为
   入报告前就 `mergeValues` 成完整参数再落盘，报告侧不做二次合并。
4. **HTML 与 Markdown 是两条独立渲染路径**：只改 Markdown 路径时预览/导出
   HTML 仍无对比表——两条都要加，且断言要查 iframe 实际内容而非主文档。

---

## v1.4.2（迭代 5）｜ 2026-10-20 ｜ 保全费拆成两个计算器 ＋ 包内脚本自足

**性质**：**纠错＋加固**（使用者指令「财产保全费用（含保险费）这个不对，应是两个计算器，
一个是财产保全费计算器，一个是财产保全担保费计算器。有些场景只需要计算保全费用」）。

### 一、按指令拆分（计算器 44 → 45）

| 计算器 | 收费主体 | 口径 | 字段 |
| --- | --- | --- | --- |
| **财产保全费**（`preservation-fee`） | **法院** | 《诉讼费用交纳办法》第 14 条第（三）项：财产数额 1000 元以下每件 30 元；1000–10 万按 1%；超 10 万按 0.5%；**5,000 元封顶** | 请求保全的财产数额（`shared`）、保全类型 |
| **财产保全担保费**（`preservation-guarantee-fee`） | **保险公司 / 银行** | 商业费用，无法定标准：保险 0.5–1‰/年、银行保函 1–3%/年、现金担保（冻结资金的机会成本）；《财产保全案件若干问题的规定》第 5 条担保上限 30% | 需担保财产数额（`shared` ＋ `emphasis`）、担保方式、费率、年限、最低保费、LPR |

拆分理由（写下备查）：两者**性质不同**——前者是诉讼费，法院收取、可计入诉讼请求由败诉方负担；
后者是投保/保函的商业支出，不属诉讼费，法院不代收代付。混在一个计算器里会出现
「保全总支出 7,400 元」这种把两种钱加在一起的结论，谈判与费用负担主张时都会被对方挑毛病。
现在各算各的，并互相给出交叉指引（保全费页提示「担保费用另计，见『财产保全担保费』」）。

### 二、顺带修掉一个**一直存在但被掩盖**的缺陷（本轮最重要）

出包后按真实安装形态验收时发现：**技能包内的 `scripts/*.ts` 全部跑不起来**——
它们 `import '../../src/core/...'`，而技能包只发 `skill/`、不含 `src/`，
于是 `cli.ts` / `smoke.ts` / `audit.ts` / `check.ts` 一执行就报
`Cannot find module '../../src/core/calculators'`。

**为什么之前没发现**：本机的"安装"其实是软链
`~/.codebuddy/skills/legal-calculator -> /workspace/legal-calculator/skill`，
`../../src` 顺着软链退回了开发仓库，**恰好成立**。真实安装（解包到任意目录）必崩。
这正是开发日志甲组缺口 7（实例测试无独立关卡）的代价。

修法：

1. 新增 `skill/scripts/build-skill-bundles.mjs`：把 `src/core` 的计算器注册表与报告导出
   **内联成自足 bundle** 放 `skill/lib/`（`calculators.mjs` 355 KB、`report.mjs` 2.2 MB）；
   `lib/version.mjs` 则由 **`SKILL.md` frontmatter 生成**，保证包内版本号与包一致。
   `lib/` 是**派生物**，改口径仍只改 `src/core` 后重跑本脚本。
2. 新增 `skill/scripts/core-loader.ts`：统一"**先包内 lib、再开发侧 src**"的装载顺序。
   用 `createRequire` 同步加载而非 `await import()`——`tsx` 把 ts 转 CJS 执行，
   顶层 await 在 CJS 输出下直接报错（第一版就踩了这个坑）。只吞"模块不存在"，
   模块内部真实错误照抛，不把算错伪装成"回落成功"。
3. `check.ts` 增加**安装形态分支**：包内自检结构完整、版本三处一致
   （`SKILL.md` ＝ `CARD.md` ＝ `lib/version.mjs`）、45 个计算器可载入并试算一个已知值；
   版本锚点与"包与源码逐字节比对"只在开发侧有意义。
4. `xlsx` 是唯一无法内联的依赖（Excel 生成需完整模块树）：改为 `createRequire` 解析，
   缺依赖时给出「在技能目录 `npm i xlsx`」的明确指引，其余格式照常导出。

**顺带统一一处口径冲突**：`version.ts` 的 `countScripts()` 只数 `.ts`/`.py`，
而 `check.ts` 的脚本计数把 `.mjs` 与目录也算进去——两处口径不同会让
"脚本 N 个"这条软锚点自相矛盾。已统一为 `.ts`/`.py`。

### 三、验证

| 项 | 结果 |
| --- | --- |
| `tsc --noEmit` | ✓ 0 错 |
| `smoke.ts` | ✓ 45/45 |
| `audit.ts` | ✓ 70/70（保全用例 2 → 4：封顶/未封顶、保险/现金） |
| `check.ts` | ✓ FAIL 0（WARN 3 为既有数据时效提示） |
| `check-dev-rules.ts` | ✓ 全部通过 |
| **安装形态实跑** | ✓ 解包到 `/tmp` 后 `check.ts` / `smoke.ts` / `audit.ts` / `cli.ts` 四项全绿 |
| 包内反例 | ✓ 把 `lib/version.mjs` 改成 1.4.1 → 包内自检立刻报「bundle 是旧版」 |
| `sha256sum -c` / `unzip -t` | ✓ 3/3 ／ 2/2 |
| 浏览器端 | ✓ 拆分 10 项 / 比对 14 项 / 强调 14 项断言全过 |

**踩坑**：

1. **软链安装掩盖了路径缺陷**：`check.ts` 的 `ROOT = scripts/../..` 在软链下指向开发仓库，
   在真实安装下指向包外——包内自检一度报"全都缺"。修：安装形态改用 `PKG = scripts/..`。
2. **顶层 await 与 tsx 的 CJS 输出不兼容**：第一版装载器用 `await import()`，
   开发侧能跑、装包后报 "Top-level await is currently not supported"。
3. **`--out 目录` 与 `--out 文件` 语义不同**：单格式时 `--out` 被当文件路径，
   传目录进去报 `EISDIR`。属既有行为（多格式才是目录），验收时按文档传文件名。
