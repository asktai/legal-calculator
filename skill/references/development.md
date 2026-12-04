# 工程结构与自检（开发侧参考）

> 本文件面向**维护本技能的人**。使用者不需要读。
> 装好技能后想确认包是否完整，见 `SKILL.md` 的「版本信息」节里
> 「装好后先自检一遍」那一段（用 `scripts/` 前缀，只依赖随包 `lib/`）。

---

## 目录结构

装好的技能包（使用者看到的结构）：

```
legal-calculator-suite/
├── SKILL.md                   # 本文件
├── CARD.md                    # 技能卡片信息（中文名称 / 简介 / 标签 / 示例提示词）
├── VERSION.md                 # 版本沿革（倒序，外置）
├── LICENSE.md                 # 许可条款与免责声明（专有授权）
├── references/
│   ├── DEV_SPEC.md            # 工程规格与开发纪律（按需加载）
│   └── lawyer-fee-sources.md  # 律师费计算标准源头清单（21 省文号 · 效力状态 · 官方出处链接）
├── assets/                    # icon.png / icon-128.png / icon.svg / banner.png
├── lib/                       # 随包分发的计算内核（由源码打包生成，勿手改）
│   ├── calculators.mjs        # 45 个计算器定义
│   ├── costSheet.mjs          # 诉讼成本测算单
│   ├── report.mjs             # 报告模型与多格式导出
│   └── version.mjs            # 版本常量（由 SKILL.md 生成）
└── scripts/                   # 入口脚本（.ts 7 ＋ .py 1 ＋ 打包脚本 1，共 9 个）
    ├── cli.ts                 # 命令行入口（--list / --search / --report / cost-sheet）
    ├── menu.ts                # 入口菜单生成器（内容从计算器注册表现取）
    ├── version.ts             # 版本身份证 · 更新检测 · 本地升级（零联网）
    ├── check.ts               # 一致性校验：版本 / 日期锚点 · 包与源码逐字节比对 · 数据时效
    ├── audit.ts               # 法定口径回归审计：70 个手算期望值
    ├── smoke.ts               # 全量冒烟测试
    ├── core-loader.ts         # 包内优先读 lib/，开发侧回落 src/
    ├── build-skill-bundles.mjs# 由源码生成 lib/*.mjs（发布侧使用）
    └── make-assets.py         # 图标与横幅生成（可复现）
```

开发仓库另有 `src/core/`（源码真源）、`src/components/`（网页端）、`examples/`、`maint/`，**不随技能包分发**；命令示例中的 `skill/` 前缀仅适用于开发仓库，包内一律用 `scripts/`。

---

## 自检

> **本节命令仅开发仓库可用**（需要 `src/`、TypeScript 源码与 Vite；安装包内没有这些）。
> 装成技能后的自检见「版本信息」节的「装好后先自检一遍」——那节用 `scripts/` 前缀，只依赖随包 `lib/`。

> **自检属于「重动作」：先问，别顺手全跑。**
> 上面七条加起来十几秒，多半与本次改动无关；该跑哪几条是维护者的取舍。
> 先跑 `node maint/tools/suggest-verify.mjs`——它读 git 改动范围，算出该跑哪一档，
> 把命令与实测耗时摆出来，问过维护者再跑。
> **只跑与本次改动直接相关的那一条**，不必问（那不是额外动作，是改动的组成部分）。

```bash
npx tsc --noEmit                    # 类型检查（仅开发侧；包内无 tsconfig，必然报错）
npx tsx skill/scripts/smoke.ts      # 45 个计算器全量冒烟（仅开发侧）
npx tsx skill/scripts/audit.ts      # 70 个法定口径用例回归审计（仅开发侧）
npx tsx skill/scripts/check.ts      # 一致性校验：版本 / 日期锚点 · 逐字节比对 · 数据时效（仅开发侧）
npx vite build                      # 构建网页端（仅开发侧）
npx tsx skill/scripts/version.ts    # 版本身份证与更新检测（开发侧路径；包内用 scripts/version.ts）
python3 skill/scripts/make-assets.py # 重新生成卡片图标与横幅（仅开发侧）
```

**发版与升级纪律**：改版本须同步全部 16 处锚点（含发布日期）、发版核验命令、升级后必跑自检闭环——完整流程见 [`references/DEV_SPEC.md`](./references/DEV_SPEC.md)，与本技能配套的《文档合规审查技能》同一套工程规格。

### 不主动做的四类事（先问，并给建议）

**为维护者出主意，但不替维护者拿主意。** 四类动作不主动干，先问并把建议摆出来：

| 类别 | 动作 | 建议怎么说 |
| --- | --- | --- |
| **出包类** | 出包 / 发包 / 升包 / 发布 | 「**建议**：先升 vX.Y.Z 再出包——本次改动涉及口径，值得单独一版。要出包吗？」出包命令 `build-release.mjs` **默认干跑**，`--apply` 才落盘 |
| **检验类** | 全量自检 / 全量回归 / 质检 / 端到端 | 「**建议**跑 L2 全量（约 4 秒，覆盖类型与跨文件同步）——改了计算口径，只跑冒烟验不到。要跑吗？」 |
| **升级类** | 装新版 / 覆盖安装 | `--upgrade` 默认预演，把差异清单给维护者看，确认后才 `--apply` |
| **检索类** | 联网检索 / 核验 / 查最新政策 | 「**建议**先查已有真源（如 `references/lawyer-fee-sources.md` 逐省表，21 省结论都在里面）——能答上就不用联网。确实要补查哪几项吗？」 |

**不必问的**：只读文件与查代码；**只跑与本次改动直接相关的那一条验证**；单次计算试算；**读仓库内已有的参考文档**。

**绝不做**：替维护者拍板选默认选项；顺手扩大范围改无关的东西；命令没跑过就当过了；
**未获指令就联网检索或对外发布**（推 GitHub / 建 Release 的命令 `publish-gh.sh` 同样**默认干跑**，`--apply` 才推送）。

> 真源：`maint/action-policy.json`（开发侧）。

---

**法律计算器大全** ｜ v1.12.0 ｜ 作者：胡皓 ｜ **专有作品、非开源；个人自用授权，商业使用须书面授权** ｜ 45 个计算器 ｜ 测算结果仅供参考，不构成法律意见。

---

## 版本常量的单一真源

版本号在包内出现三处：`SKILL.md` frontmatter、`CARD.md` 注册块、`lib/version.mjs`。
前两处是文档，`lib/version.mjs` 是出包时依 `SKILL.md` 生成的派生物；
`check.ts` 会比对三者，不一致即报「bundle 是旧版，须重跑 build-skill-bundles.mjs」——
防止"文档升了版、包内脚本还是旧口径"。

**版本常量源文件是 `src/core/version.ts`**（单一来源，网页端与 CLI 均读取该文件）。

---

## 开发速查卡

改动本技能前先看**开发速查卡**（开发仓库内 `maint/DEV_CARD.md`）：
「改什么 → 动哪几个文件 → 跑哪条验证 → 别忘什么」一张表列清，
以及按改动类型选择的**验证档位**（轻量 ~3 s / 全量 ~6 s / 端到端 ~60 s）——
不必每次都跑全套。

> 速查卡在**开发仓库**内，不随包分发（包里没有 `maint/`、也没有 `src/`）。
> 装包后的使用者只需要本文件这一节就够：包内自检跑 `node scripts/check.mjs`。

