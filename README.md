# 法律计算器大全

面向律师、企业法务与合规人员的在线计算工具集，**45 个计算器 / 7 大类**，每个计算器均输出分步明细与法律依据条文，并支持把多个测算项组装成报告，导出 Markdown / Word / Excel / HTML / PDF。

本版重点补齐了诉讼中最易漏算的四项实际支出：**公告费、公证费、鉴定费、评估费**（并已在上一版覆盖 **保全保险费**）。这五项都不属于案件受理费，法院不代收代付，须由当事人直接支付给第三方机构，往往是诉讼中最大的现金流出。

> **当前版本：v1.6.0**（2026-11-20，Stable）· 作者：胡皓 · **专有作品、非开源** · 版本常量单一来源：`src/core/version.ts`

![技能横幅](skill/assets/banner.png)

## 版本历史

| 版本 | 日期 | 状态 | 主要变更 |
| --- | --- | --- | --- |
| **v1.5.0** | 2026-10-20 | Stable | (1) 法律依据开关：结果页只管当页显示，报告中心管写不写进报告 (2) 五档快捷试算：1 万 / 10 万 / 50 万 / 100 万 / 1000 万一键填入 (3) PNG 长图导出：第 7 种导出格式，整份报告重排成 A4 宽度长图、2 倍清晰度，CLI Chromium 探针量高＋无头截图，导出校验核对 PNG 魔数与像素尺寸 |
| **v1.4.2** | 2026-10-20 | Stable | (1) **更名为「法律计算器大全」**：技能显示名、卡面、报告落款与全部包名同步更新 (2) 产品名收敛到 `src/core/version.ts` 单一真源，`check.ts` 不再硬编码 |
| **V1.4.1** | 2026-09-25 | Stable | (1) 法定口径回归审计全业务覆盖：用例 22 → 68，44 个计算器逐一配有按法条手算的期望值 (2) audit.ts 末尾新增覆盖断言，任一计算器无用例即 FAIL，计算口径回退发版前即被拦截 (3) 关键分支单独加测：LPR 四倍上限核减、砍头息还原本金、年复利、违约金司法酌定、综合费率超限、个税分档、劳务报酬预扣与汇算退税、违约金价税分离、破产受理费 30 万封顶、工伤社平 300% 封顶、竞业限制期限截断、二倍工资 11 个月上限、2026 春节顺延 8 天、调休上班日不顺延、再审"取较晚者" |
| **V1.4.0** | 2026-09-25 | Stable | (1) 导出文件名升级为四段式：当事方主体简称_事项_费用类型_生成时间（如 `华润万佳_租赁合同纠纷_财产案件受理费_20260925-0134.xlsx`，网页端与 CLI 共用同一命名函数）(2) 当事人新增「简称」字段，填了用简称、留空自动降级用全称 (3) CLI 同分钟重复导出自动追加 -2/-3 避让重名，显式 --out 仍直接覆盖 (4) 报告中心导出区实时显示文件名预览 |
| **V1.3.0** | 2026-09-25 | Stable | (1) 报告导出升级：六种格式（MD / Word / Excel / HTML / PDF / 纯文本）自选、多选、一键批量导出 (2) 新增 PDF 直接导出（CLI Chromium 无头打印生成 A4 文件，文字可选可搜索）(3) 新增导出校验机制：逐格式结构核对（MD 标题 / HTML 闭合 / xlsx 容器 / %PDF- 头），导出校验报告给出 ✓/✗ (4) CLI `--format` 支持逗号分隔多值 (5) 打包矩阵扩展为 SKILL / HTML / ZIP 三件套 |
| **V1.2.0** | 2026-09-23 | Stable | (1) 新增**技能卡片**：中文名称、一句话简介、分类标签、6 条示例提示词（`skill/CARD.md`，含平台可直接粘贴的登记元数据）；(2) 新增**视觉资产**：512×512 图标、128×128 小图标、SVG 矢量图与 1200×400 横幅（`skill/assets/`，由 `skill/scripts/make-assets.py` 生成，可复现）；(3) SKILL.md frontmatter 补全 `display_name` / `icon` / `banner` / `tags` / `created` / `updated` |
| **V1.1.0** | 2026-09-23 | Stable | (1) 新增公告费、公证费、司法鉴定费、评估费 4 个计算器（单价留空自动采用行业参考价，评估费按评估值累进并支持市场折扣）；(2) 诉讼成本总览新增公告费 / 公证费 / 鉴定费 / 评估费四个字段并单列「其他诉讼费用小计」，旧字段 `appraisal` 保留兼容 |
| V1.0.0 | 2026-09-23 | Stable | (1) 新增项目档案（项目名称 / 时间 / 项目人 / 代理人 / 我方—对方—第三方多方当事人），贯穿单页测算与汇总报告；(2) 「财产保全费」升级为**财产保全费用（含保险费）**，新增担保方式、保函费率（‰/年）、保全期限、最低保费；(3) 诉讼成本总览担保费率单位统一为 ‰/年 并新增最低保费；(4) 补全版本号、版本历史与授权许可，新增 `LICENSE`；(5) CLI 新增 `--version`，报告 JSON 支持 `date` / `owner` / `agent` / `parties` |
| V0.9.0 | 2026-09-23 | Beta | 自定义汇总报告中心：勾选式选项目、排序、可编辑标题与备注；MD / Excel / Word / HTML / 纯文本导出与一键复制 |
| V0.7.0 | 2026-09-23 | Beta | 新增差旅费、税务、法务成本三大类共 12 个计算器 |
| V0.5.0 | 2026-09-23 | Alpha | 首批 28 个计算器上线，确立纯函数计算引擎 + 动态表单架构 |

版本号遵循语义化版本（SemVer 2.0.0）：主版本号 = 结果口径变更 / 删除或重命名计算器 id；次版本号 = 新增计算器或字段（向后兼容）；修订号 = 修正计算或法条错误。

## 快速开始

```bash
cd /workspace/legal-calculator
pnpm install
pnpm dev          # http://localhost:5173
```

其他常用命令：

```bash
pnpm build        # 生产构建（输出到 dist/，可直接静态部署）
pnpm typecheck    # 类型检查
pnpm calc -- --list              # 命令行列出全部计算器
pnpm calc -- civil-fee --amount=1000000
node_modules/.bin/tsx skill/scripts/smoke.ts   # 冒烟测试全部计算器
```

## 计算器清单

| 分类 | 计算器 |
|---|---|
| **诉讼费用**（12） | 财产案件受理费、非财产案件受理费、**财产保全费**、**财产保全担保费**、执行申请费、支付令及其他申请费、律师服务费、**公告费**、**公证费**、**司法鉴定费**、**评估费**、诉讼成本总览 |
| **利息与违约金**（7） | 民间借贷利息与上限、迟延履行加倍利息、一般债务利息、违约金计算器、违约金司法调整、借款利率合规体检、资金占用损失 |
| **劳动争议**（8） | 经济补偿金(N)、违法解除赔偿金(2N)、加班费、未休年休假工资、未签劳动合同二倍工资、工伤伤残赔偿、工亡赔偿、竞业限制补偿金 |
| **时效与期限**（6） | 诉讼时效届满日、法定期间推算、上诉期/答辩期、申请执行期间、再审申请期限、劳动仲裁时效 |
| **税务**（5） | 合同印花税、工资薪金个人所得税、劳务报酬所得税、违约金赔偿金涉税、社保公积金与用工成本 |
| **差旅费用**（3） | 差旅补贴标准、差旅报销核算、年度差旅预算 |
| **法务成本**（4） | 单案件法务成本、律师计费方案比选、争议解决方式对比、法务部门投入产出 |

## 报告中心（汇报用）

1. 在任一计算器页填写**项目档案**：项目名称（如「张某经济补偿金（协商解除）」）、时间、项目人、代理人，以及**当事人清单**（可添加多方，逐条标记我方 / 对方 / 第三方并填写诉讼或合同地位），点「加入报告」；也可在报告中心点「+ 添加项目」勾选多个计算项
2. 项目名称会成为报告中该章节的标题，并出现在开头的**测算概览表**里（概览表含 序号 / 项目名称 / 我方 / 对方 / 时间 / 项目人 / 代理人 / 结果项 / 结果数值），汇报沟通时可直接按名称定位
3. 可自定义报告标题、项目/客户、编制人、总体说明，以及每项的名称与结论备注；每个项目单独输出一张**项目档案表**（时间、我方、对方、第三方、项目人、代理人）
4. 可调整项目顺序，并勾选是否导出输入参数、计算明细、法律依据、实务提示
5. 右侧实时预览，一键导出：

| 动作 | 适用场景 |
|---|---|
| 复制 Markdown | 粘贴到飞书文档、钉钉文档、Notion |
| 复制精简文本 | 直接发到微信 / 钉钉会话 |
| 分享到微信/钉钉 | 移动端唤起系统分享面板 |
| 下载 .md / .txt | 纯文本归档 |
| 下载 Word | 本机 Word / WPS 打开，可另存 docx 或上传飞书、钉钉文档 |
| 下载 Excel | 概览 + 每个计算项一张明细工作表 |
| 下载 HTML | 独立网页，可直接分享、浏览器打开 |
| PDF（打印） | 调起打印对话框，选择「另存为 PDF」 |

命令行同样可生成报告（适合批量或自动化）：

```bash
npx tsx skill/scripts/cli.ts --report examples/report.sample.json --format md --out 报告.md
# format 可选：md | html | doc | xlsx | text
```

完整示例见 `examples/report.sample.json`。`items[]` 支持的项目档案字段：

| 字段 | 说明 |
| --- | --- |
| `title` | 项目名称，作为报告中该章节标题 |
| `date` | 时间（事发日 / 签约日 / 测算基准日） |
| `owner` | 项目人（我方内部负责人） |
| `agent` | 代理人（承办律师 / 代理人） |
| `parties[]` | 当事人列表，`side` 取 `us`（我方）/ `opposite`（对方）/ `third`（第三方），`role` 填诉讼或合同地位 |
| `note` | 结论备注 |

## 项目结构

```
src/
├── core/                      纯计算逻辑，不依赖 UI（技能包直接复用这一层）
│   ├── version.ts             版本常量（单一来源）
│   ├── types.ts               类型契约（CalculatorDef / CalcOutput / FieldDef）
│   ├── format.ts              金额、中文大写、百分比格式化
│   ├── progressive.ts         超额累进计费引擎（受理费 / 保全费 / 执行费）
│   ├── dateUtils.ts           法定期间计算 + 节假日表（含顺延）
│   ├── report.ts              报告模型与 MD/HTML/Word/Excel 导出
│   └── calculators/           8 个分类模块 + index.ts 注册表（litigation / otherfee / interest / labor / limitation / tax / travel / legalcost）
├── components/                CalcForm / ResultView / CalcPage / ReportBuilder / Sidebar / HomePage
├── App.tsx / main.tsx
└── index.css
skill/
├── SKILL.md                   技能说明（版本号 / 版本沿革 / 授权许可 / 卡片信息，可安装到 ~/.codebuddy/skills/）
├── CARD.md                    技能卡片信息（中文名称 / 简介 / 标签 / 示例提示词 / 平台登记元数据）
├── VERSION.md                 版本沿革（倒序）
├── LICENSE.md                 许可条款与免责声明（专有授权）
├── assets/                    卡片视觉资产：icon.png（512） / icon-128.png / icon.svg / banner.png（1200×400）
└── scripts/
    ├── cli.ts                 命令行入口（--version / --list / --search / --report）
    ├── version.ts             版本身份证 · 更新检测 · 本地升级（零联网）
    ├── make-assets.py         图标与横幅生成脚本（可复现）
    └── smoke.ts               全量计算器冒烟测试
```

**新增计算器只需两步**：在 `src/core/calculators/` 对应模块追加一个 `CalculatorDef` 对象，然后无需改动任何 UI 代码——表单、结果渲染、搜索、报告导出会自动生效。

## 打包与分发

`release/` 目录存放正式分发包，按**四段式规范**命名：`中文产品名-技能ID-版本号-日期.封装格式`（封装格式默认 **SKILL**）。

> **上传技能库选哪个**：`.skill` 或 `.skill.zip`（解压约 2.5 MiB）。`.zip` 是完整工程（解压约 7 MiB），导入接口对解压总量有 **5 MiB（5,242,880 B）** 上限，传它会报 `total unzip size exceeds 5242880`。
>
> **报 `17416 ... cannot be overwritten by legacy latest` 怎么办**：这不是包坏了，是**同名技能已存在**、zip 上传不许覆盖。先在「个人技能库」删掉同名旧技能再传；或直接改传 `release/upload/legal-calculator-suite.zip`（换了全新 `name`，界面显示名仍是「法律计算器大全」）。详见下文「装不上时」一节。
>
> **豆包（豆包开放平台 Skills）**：传 `-豆包版.zip`。该平台的硬要求与我们原先的包有三处冲突——(1) `name` 只能 `a-z`／`0-9`／`-`（1—64 字符，首尾与连续连字符都不许），中文 `name` 直接判格式错误；(2) **`SKILL.md` 必须位于 ZIP 根目录**，我们原包套了一层 `legal-calculator/`，它找不到文件；(3) 展示信息必须写在 `metadata` 下（`display_name` ≤128、`display_description` ≤1024、`icon` 为相对路径如 `./assets/icon.png`，512×512 PNG／JPG ≤500 KB），我们原先的 `display_name`／`icon`／`banner` 都是顶层键，严格校验器会当作非法扩展键。
>
> **千问工作版（通义千问 Skill 平台）**：传 `-千问版.zip`。该平台要求 ASCII `name`，且**压缩包顶层目录必须与 name 完全一致**——所以它是唯一还带外层目录的包。
>
> 两个变体都由 `maint/tools/build-release.mjs` 出包时自动生成，**不是专版**：正文（`SKILL.md` 的 frontmatter 之后）、`assets/`、`lib/`、`scripts/`、`CARD.md` 等与 `.skill` 逐字节相同，唯一差异是 `SKILL.md` 的 frontmatter——`name` 换成平台标识 `legal-calculator-suite`、`version` 提到顶层、展示信息搬进 `metadata`、去掉平台不认的顶层扩展键。真源仍是中文，WorkBuddy 侧行为不变。
>
> **为什么平台名不叫 `legal-calculator`**：平台把 `name` 当全局唯一的技能身份，同名再传会被 `17416` 拒绝，而 zip 上传只能新建、不能覆盖。`legal-calculator` 在本机历史上已被占位，`legal-calculator-suite` 经 2026-12-03 千问实测可装，故平台侧统一用它——让「已装的那份」与「以后发的正式件」是同一身份，升级只需删旧传新。文件名第三段仍用 `SLUG`（`legal-calculator`），它是交付标识、要稳定；`name` 受平台占用约束、可能变：两者刻意分开。
>
> 若豆包的扁平包仍被拒（个别入口按「目录名 = name」判），改传 `-千问版.zip`——它的 frontmatter 与豆包版完全相同，只是把文件装进名为 `legal-calculator/` 的顶层目录，正好满足「目录名与 name 一致」。

| 文件 | 内容 | 用途 |
| --- | --- | --- |
| `法律计算器大全_v1.6.0_20261120_(legal-calculator).skill` | `skill/` 全部内容（SKILL.md、CARD.md、VERSION.md、LICENSE.md、references/、assets/、scripts/、lib/） | **技能发布包（默认格式）/ 更新源**：解压即技能（自带 `lib/`，装到任意目录都能跑 CLI 与自检）；或作为 `version.ts --watch / --upgrade` 的更新源 |
| `法律计算器大全_v1.6.0_20261120_(legal-calculator).skill.zip` | 与 `.skill` **逐字节相同**，仅扩展名不同 | **技能库上传用**：部分上传框只让选 `.zip`，选这个不会因「解压总量超 5 MiB」被拒 |
| `法律计算器大全-豆包版_v1.6.0_20261120_(legal-calculator).zip` | 与 `.skill` 同源；`SKILL.md` **在压缩包根**，frontmatter 仅 `name: legal-calculator-suite` / `description` / `version` / `license` / `metadata{display_name, display_description, version, author, icon}` | **豆包导入用**：中文 `name`、缺 `metadata`、`SKILL.md` 不在包根，三者任一都会报「上传的文件格式错误」 |
| `法律计算器大全-千问版_v1.6.0_20261120_(legal-calculator).zip` | 同豆包版 frontmatter，但文件装进顶层目录 `legal-calculator-suite/`（= `name`） | **千问导入用**（顶层目录须与 name 一致；2026-12-03 实测可装）；豆包扁平包被拒时也可改传此包 |
| `法律计算器大全_v1.6.0_20261120_(legal-calculator).html` | **单文件网页版**（JS/CSS/xlsx 全内联，约 800KB） | **双击即用的离线完整版**：无需安装、无需部署，浏览器直接打开，45 个计算器与报告导出全部可用 |
| `法律计算器大全_v1.6.0_20261120_(legal-calculator).zip` | 完整项目（`src/`、`skill/`、`dist/` 静态站点、`examples/`、配置与锁文件） | 源码交付 / 归档：`pnpm install` 后可运行网页与 CLI；`dist/` 可直接静态部署 |
| `SHA256SUMS.txt` | 各包的 SHA-256 校验和 | 完整性核对 |
| `archive/` | **历史版本**（上一版及更早，产品名为「法务计算器大全」） | 存档留查，**不作分发**；包名与内容保持当时原样，不随改名追溯修改 |

### 装不上时：`17416` 是重名，不是坏包

2026-12-03 拿到的报错原文：

> `17416: ready skill "legal-calculator-cn" cannot be overwritten by legacy latest`

读法：技能库里已经有一个**同名**技能处于 `ready`（已就绪）状态，而 zip 上传走的是 `legacy`
通道，**不允许覆盖它**。这是覆盖守卫，不是格式校验——格式问题报的是「上传的文件格式错误」。

四个探针互相印证，唯一的差别就是名字是否已被占用：

| 探针 | name | 结果 |
| --- | --- | --- |
| `probe-min.zip` | `legal-calculator-cn-probe`（新） | **装上了** |
| `legal-calculator-cn-docs.zip` | `legal-calculator-cn`（新） | **装上了** |
| `legal-calculator-cn-flat.zip` | `legal-calculator-cn`（撞车） | 17416 |
| `legal-calculator-cn-wrapped.zip` | `legal-calculator-cn`（撞车） | 17416 |

也就是说，**旧探针集自己把自己堵死了**：四个包共用一个 name，第一个装成之后，后三个必然被拒。
真正的病因不在体积、不在脚本、不在层级——那些包其实一个都没被格式校验卡住过。

**2026-12-03 回执（结案）**：换名后的 `legal-calculator-suite.zip`（扁平）与
`legal-calculator-suite-n.zip`（套目录）**在千问均安装成功**。三点同时被证实：重名是唯一病因、
包内容（含 `lib/`、`scripts/`、854 KB）无问题、千问对两种层级都接受。

于是处置也定了：**平台侧统一用 `legal-calculator-suite`**（变体包已改），你已装的那份与以后发的
正式件是同一身份，下次升级删旧传新即可，不会再多出第二种名字。

| 场景 | 传哪个 | 会不会撞 17416 |
| --- | --- | --- |
| WorkBuddy | `…(legal-calculator).skill.zip`（中文 name） | 会——库里旧记录还在的话先删，或改传豆包版 flat 包 |
| 豆包 | `…-豆包版…zip`（name=suite） | 不会 |
| 千问 | `…-千问版…zip`（name=suite，顶层目录同名） | 不会 |

`release/upload/` 下的三个探针已完成使命，留作诊断工具（`probe-min2.zip` 至今是「通道到底通不通」
最快的验证手段），日常分发只用 `release/` 里的正式件。

| 顺序 | 文件 | 体积 | name | 只测一件事 |
| --- | --- | --- | --- | --- |
| 0 | `probe-min2.zip` | 471 B | `lc-probe-min2` | 通道／入口／账号（只有 1 个 SKILL.md） |
| 1 | `legal-calculator-suite.zip` | 854 KB | `legal-calculator-suite` | 完整功能，`SKILL.md` 在包根（与正式豆包版同源） |
| 2 | `legal-calculator-suite-n.zip` | 856 KB | `legal-calculator-suite-n` | 套 `<name>/`，目录名 = name（与正式千问版同源） |

判定：0 失败说明该入口通道不通（换入口／查账号），与包无关；0 过、1 仍报 17416，说明不是重名而是
账号级限制，需查技能库；1 过即装好，界面显示名仍是「法律计算器大全 · 一站式诉讼测算」。

### 升级怎么走（每次发版都要过一次）

因为 zip 上传不能覆盖同名技能，**「上传」只能新建、不能升级**。所以每次发版是：

1. 技能库里删掉旧版（同名那条）——这是"卸载"，不是"覆盖"；
2. 再上传新包。

本机若留有多份同名落盘副本（历次导入的残留），先清掉再操作：

```bash
npx tsx maint/tools/clean-dupe-skills.ts          # 干跑，看会保留哪份、移出哪些
npx tsx maint/tools/clean-dupe-skills.ts --apply  # 执行，移到 ../skills-archive-YYYYMMDD/
```

保留规则：同名组里优先留与 `skill/` **逐字节一致**的那份，都不一致时留 mtime 最新的；
移出的是移动不是删除，`mv` 回去即可回滚。注意它只清本机落盘副本，**云端「个人技能库」里的
同名记录仍需在客户端解除**——两者是不同的东西，本地删干净不等于云端腾出名字。

这一套与正式发布件的差异只有三处：ASCII 文件名、ASCII 且全新的 `name`、frontmatter 只留
`name`／`description`／`license`／`version` + `metadata{}`。正文、`lib/`、`scripts/`、`assets/`
与正式包逐字节相同。生成命令：`node maint/tools/build-upload-set.mjs`（脚本内含名字唯一性断言，
撞上已安装的名字会直接报错，避免再造出「自己堵自己」的探针）。

```bash
# 重新出包（一条命令产出全部发布件并重写 SHA256SUMS）
node maint/tools/build-release.mjs

# 校验完整性与识别更新源
cd legal-calculator && sha256sum -c release/SHA256SUMS.txt
cd skill && npx tsx scripts/version.ts --check "../release/法律计算器大全_v1.6.0_20261120_(legal-calculator).skill"

# 技能安装：解压 .skill 包，把内层目录拷到 ~/.codebuddy/skills/legal-calculator
# 升级演练与执行
npx tsx scripts/version.ts --upgrade <skill 包或目录> --target <安装目录> [--apply]

# 一致性校验（版本锚点 / 包与源码逐字节比对 / 数据时效）
npx tsx skill/scripts/check.ts
```

> **技能包装好就能跑**：`.skill` 包自带 `skill/lib/`（计算器注册表与报告导出的自足副本），
> 不依赖开发侧的 `src/`。装到任意目录后 `npx tsx scripts/check.ts` 会自动做**包内自检**
> （结构完整、`SKILL.md` ＝ `CARD.md` ＝ `lib/version.mjs` 版本一致、45 个计算器可载入并试算），
> `smoke.ts` / `audit.ts` / `cli.ts` 同样可用。唯一例外是 **Excel 导出需 `npm i xlsx`**，
> 缺依赖时会给明确指引，其余格式（MD / Word / HTML / PDF / 纯文本）照常导出。

## 数据来源与免责

- 诉讼费用依据《诉讼费用交纳办法》（国务院令第481号）；公告、公证、鉴定、评估等实际支出费用适用其第十二条「谁主张、谁负担，由当事人直接支付给有关机构」
- 公证费依据《公证法》第 37 条、第 46 条及各省公证服务收费标准
- 司法鉴定依据《民事诉讼法》第 79 条、《全国人大常委会关于司法鉴定管理问题的决定》及各省级司法鉴定收费标准
- 评估费依据行业通行的累进计费标准（资产评估 / 房地产估价 / 土地估价），现已多为市场调节价
- 利息与违约金依据《民法典》及《民间借贷规定》《迟延履行利息解释》《民法典合同编通则司法解释》
- 劳动争议依据《劳动法》《劳动合同法》《工伤保险条例》《职工带薪年休假条例》
- 税务依据《印花税法》《个人所得税法》及配套规定
- 差旅依据《中央和国家机关差旅费管理办法》（企业标准可自行制定）

**需要人工核对的参数**：各地按件收取的受理费幅度、工伤一次性医疗/就业补助金月数、社保费率与缴费基数上下限、最低工资标准、当地上年度职工月平均工资、一年期 LPR 当期公布值、全国城镇居民人均可支配收入年度数据、**公告刊登单价、公证收费标准、司法鉴定单价与费率、评估机构报价及折扣**（四项均为市场调节价，务必以机构书面报价为准）。

计算结果仅供参考，不构成法律意见。条文序号随法律修正而变动（尤其《民事诉讼法》），引用前请对照现行版本核对。内置的 2026 年节假日为按常规规则推定，国务院办公厅正式通知发布后请以官方为准。

## 版本与授权

**当前 v1.6.0**（2026-11-20，Stable）｜ 作者：胡皓 ｜ **专有作品、非开源；个人自用授权，商业使用须事先取得作者书面授权**

- 完整版本沿革见 [`skill/VERSION.md`](skill/VERSION.md)；许可条款与免责声明全文见 [`skill/LICENSE.md`](skill/LICENSE.md)。
- 版本身份证与更新检测（**零联网**，更新源由使用者自己给，只提示不自动升级）：

```bash
cd skill
npx tsx scripts/version.ts                                       # 版本身份证
npx tsx scripts/version.ts --watch <目录或 zip>                   # 登记更新源
npx tsx scripts/version.ts --check                                # 比对有没有新版
npx tsx scripts/version.ts --changelog <源>                       # 看区间沿革
npx tsx scripts/version.ts --upgrade <源> --target <目录>          # 预演（不动文件）
npx tsx scripts/version.ts --upgrade <源> --target <目录> --apply  # 真升级（先整目录备份）
```

- **法律文本**：所引用的法律、法规、司法解释条文及官方收费标准，属于《著作权法》第五条规定的不适用著作权保护的情形，可自由引用与传播。
- **免责**：全部输出仅为数学测算结果，不构成法律意见或律师意见；涉及诉讼时效、上诉期、申请执行期等期限利益的事项，务必由承办律师复核后使用。
