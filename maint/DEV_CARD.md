# 开发速查卡（改本项目前先看这一页）

> **这份文件的存在理由**：本项目源码约 68 万字节 / 10,000 行。改动前若靠
> 搜索逐个文件读，一次改动轻易吃掉几万 token，而且容易漏掉「改这里还要同步那里」。
> 这张卡把「**改什么 → 动哪几个文件 → 跑哪条验证 → 别忘什么**」一次列清。
>
> 面向**维护者（含 AI 助手）**。使用者不需要读。

---

## 零、重动作：先问再动（动手前先看这一节）

> **一句话**：**为用户出主意，但不替用户拿主意。**
>
> 建议要具体到「做什么、为什么、多久」，选项要一次列全；
> 但**推荐归推荐，选归用户**——推荐项放第一个，不替用户点。

### 哪些动作要问

四类动作**不主动干**。清单是真源，不靠记忆：

```bash
cat maint/action-policy.json     # 重动作清单（判据与建议话术都在里面）
```

| 类别 | 具体动作 | 为什么不能擅自做 | 你该做什么 |
| --- | --- | --- | --- |
| **出包类** | 出包 / 发包 / 升包 / 发布 / 推 GitHub / 建 Release | 产物推出去撤不回来；版本号一升，口径就对外定版了 | 先跑 `bump-version.mjs`（默认干跑，只打印将改什么），把摘要给用户看，用户点头再 `--apply` 出包。**推 GitHub 另有闸门**：`publish-gh.sh` 不带 `--apply` 一律干跑 |
| **检验类** | 检验 / 检查 / 核对 / 全量 / 冒烟 / 质检 / 回归 / 端到端 | 全量跑一遍几十秒，多半与改动无关；且该跑哪档是用户的取舍 | 跑 `node maint/tools/suggest-verify.mjs` 算出建议档位，把命令与耗时摆出来让用户挑 |
| **升级类** | 装新版 / 覆盖安装 | 覆盖的是使用者正在用的目录，可能换掉对方本地改动 | `--upgrade` 本就默认预演，把差异清单给用户看，确认后才加 `--apply` |
| **检索类** | 检索 / 核验 / 查找官方链接 / 查现行性 / 逐省逐条查证 | 网络检索慢且贵（一次逐省核验几十次请求、大量 token），**且结论多半已写在仓库里** | **先查真源**——`skill/references/lawyer-fee-sources.md` 逐省表已覆盖 21 省结论。能答上就直接引用，不检索；确实缺项才问用户要不要补查，并说明查哪几项、预计几次请求 |

> **检索类是最容易被忽略的一类。** 实测教训：19 条律师费检索待办从 v1.11.0 时期就一直挂在任务列表里，
> 每轮会话都被它勾住去重复查同一批内容——而结论早已落档。**待办的结论一旦写进文档，就把待办关掉**，
> 别让它挂着当口。

### 哪些动作不必问

只读、秒级、不留痕迹的，做了不打招呼只是浪费双方时间：

- 读文件、查代码、看 `git status` 与 `diff`；
- **只跑与本次改动直接相关的那一条验证**（改了某个计算器就跑那一条用例）——验证是改动的组成部分，不是额外动作；
- 单次计算、试算一个数（用户来就是要这个数）；
- **查仓库内已有的真源文件**（不是网络检索）。

### 绝不擅自做

- **替用户拍板**：默认选项、自选方案、「我先按 X 做」然后不等确认；
- **顺手扩大范围**：改 A 顺带改 B、重构无关代码、补全没要求的功能；
- **静默失败**：跑了个命令没跑过就当过了、报错就吞掉；
- **自动发布**：未获明确指令就推 GitHub、建 Release、推 Pages、发消息；
  **边界澄清：只升版 ≠ 发包；只上传 ≠ 发包**——升版（改版本号/升级版本文件）、上传（上传文件/传图）本身都不算「发布」，不等于获得发包授权；发包（发布/上线/部署）须另听口令；**改完 ≠ 授权发布**；
- **自动检索**：没被要求就发起网络检索、核验、查最新政策。

### 怎么问

问一次就问全，不要挤牙膏：

1. **先说结论**：改了什么、现在处于什么状态；
2. **给出建议**：推荐做哪一步、为什么、预计多久；
3. **列全选择**：要做 / 不做 / 只做一部分，各自的后果；
4. **推荐项放第一个，但不替用户选**。

问是问，做是做——**问完别自己先动手**。用户两轮不答复即按悬置登记
（`dev/DEV-RULES.md` 6.3.3），别追着问第三轮。

> **为什么要有这一节**：出包、升版、全量检验这三类动作，AI 顺手做掉，
> 开发者往往事后才知道。省下的那几十秒，代价是他失去了「什么时候发、发哪一版」的决定权。
> 「给建议」和「替他拿主意」的区别就在这一步：**把选择权还回去，而不是把活儿抢过来。**

---

## 一、先判断你在改哪一类

按改动类型选验证档位，**不要每次都跑全套**。
（这张表是给人读的；机器判定跑 `node maint/tools/suggest-verify.mjs`，见第二节。）

| 你要改的 | 主战场 | 必须同步 | 验证档位 | 耗时 |
| --- | --- | --- | --- | --- |
| **计算口径**（费率、档位、封顶值） | `src/core/calculators/*.ts`、`src/core/lawyerFee.ts` | `skill/scripts/audit.ts` 加/改期望值 | L1 轻量 | ~1 s |
| **测算单版式** | `src/core/costSheet.ts` | `skill/templates/cost-sheet-simple.md`、`check.ts` 的版式守卫 | L1 轻量 | ~1 s |
| **报告导出** | `src/core/report.ts`、`reportImage.ts`、`xlsxLite.ts` | 网页端与 CLI 共用同一份，别只改一处 | L1 + L2 + L3 端到端 | ~65 s |
| **网页界面** | `src/components/`、`src/App.tsx` | — | L2 + L3 | ~64 s |
| **入口行为 / 菜单** | `skill/scripts/cli.ts`、`menu.ts` | `skill/scripts/behavior.test.mjs` | L1 + L2 + L3 | ~65 s |
| **文档** | `skill/SKILL.md`、`HELP.md`、`references/` | 入口文档有 16,000 字符上限 | L1 轻量 | ~1 s |
| **出包发版** | `maint/tools/bump-version.mjs` → `build-release.mjs --apply` | 版本号三处锚点 | L2 + 出包 | ~45 s |

> **「出包发版」这一行本身要先问**（见第零节）：出包默认干跑，
> `build-release.mjs` 不带 `--apply` 只打印计划、不写文件。

---

## 二、验证档位（按需选，别默认全量）

**先跑建议器，让它告诉你该跑哪档**（读 git 改动 → 命中档位 → 打印命令与实测耗时）：

```bash
node maint/tools/suggest-verify.mjs      # 建议档位 + 命令 + 实测耗时
node maint/tools/suggest-verify.mjs --json
```

它给的是**建议**；跑不跑、跑哪档由开发者定（见第零节）。

```bash
# L1 轻量（改文档 / 改注释时）：约 1 秒
node skill/scripts/smoke.mjs      # 45 个计算器能算
node skill/scripts/audit.mjs      # 70 条法定口径用例
node skill/scripts/check.mjs      # 一致性守卫（包内形态）

# L2 全量（开发侧，改代码时）：约 4 秒
npx tsc --noEmit                 # 类型检查
npx tsx skill/scripts/check.ts   # 全部守卫（含包与源码逐字节比对）

# L3 端到端（改导出 / 界面 / 入口行为时）：约 60 秒
node maint/tools/e2e-web.mjs     # 真浏览器走完整用户路径，含真实下载
```

> **耗时是实测值**（2026-12-04 本机实测，非估算）：L1 = 51 + 63 + 972 ms，
> L2 = 2298 + 1429 ms。机器不同会浮动，但量级是稳定的——用来判断「值不值得跑」够用。
>
> **L1 与 L2 的差别不是「严格程度」，是「够不够」**：
> 改文档时跑 L2 会因为「包未重建」报一堆 FAIL（那是正常的，出了包就好），
> 反而淹掉真正的错误。改代码时只跑 L1 会漏掉「改了代码没同步守卫」。

---

## 三、真源地图（改哪里就只读哪里）

### 计算逻辑（唯一真源：`src/core/`）

| 文件 | 管什么 | 什么时候需要读 |
| --- | --- | --- |
| `src/core/calculators/litigation.ts` | 诉讼费用类 12 项（受理费、保全费、执行费…） | 改诉讼费口径 |
| `src/core/calculators/interest.ts` | 利息违约金类 7 项 | 改 LPR、违约金、加倍利息 |
| `src/core/calculators/labor.ts` | 劳动争议类 8 项 | 改 N/2N、加班费、工伤 |
| `src/core/calculators/limitation.ts` | 时效期限类 6 项 | 改期间推算、节假日顺延 |
| `src/core/calculators/tax.ts` | 税务类 5 项 | 改个税、印花税、社保 |
| `src/core/calculators/travel.ts` | 差旅类 3 项 | 改补贴标准 |
| `src/core/calculators/legalcost.ts` | 法务成本类 4 项 | 改 ROI、方案比选 |
| `src/core/calculators/otherfee.ts` | 公告 / 公证 / 鉴定 / 评估费 | 改参考价 |
| `src/core/lawyerFee.ts` | **21 省律师费规则表**（分段比例、效力状态） | 改律师费口径 |
| `src/core/progressive.ts` | 累进计算通用件 | 多数费率类计算器都调它 |
| `src/core/costSheet.ts` | 一页 A4 测算单模板 | 改测算单版式 |
| `src/core/report.ts` | 报告模型 + 七种格式导出 | 改导出 |
| `src/core/reportImage.ts` | PNG 长图渲染 | 改长图 |
| `src/core/xlsxLite.ts` | 零依赖 xlsx 写出器（**不要换成 SheetJS**） | 极少 |
| `src/core/version.ts` | 版本号 / 产品名单一真源 | 升版本（一般用工具，别手改） |

> **改 `src/core/` 后必须同步的**：
> 1. `skill/scripts/audit.ts` 的期望值（法定口径回归）；
> 2. 若改的是费率档位 → `src/core/lawyerFee.ts` 的省份表与 `references/lawyer-fee-sources.md` 的依据说明；
> 3. **不要手改 `skill/lib/*.mjs`**——那是构建产物，跑 `node skill/scripts/build-skill-bundles.mjs` 重建。

### 技能包脚本层

| 文件 | 职责 |
| --- | --- |
| `skill/scripts/cli.ts` | 命令行入口（计算、报告、测算单、菜单、升级） |
| `skill/scripts/menu.ts` | 菜单生成器（**内容从注册表现取，不手抄名单**） |
| `skill/scripts/core-loader.ts` | 装载器：有 `src/` 走源码，否则走 `lib/*.mjs` |
| `skill/scripts/version.ts` | 版本身份证 / 更新检测 / 本地升级 |
| `skill/scripts/check.ts` | 一致性守卫（全部机器判定） |
| `skill/scripts/audit.ts` | 70 条法定口径用例 |
| `skill/scripts/smoke.ts` | 45 个计算器冒烟 |
| `skill/scripts/behavior.test.mjs` | **入口行为契约**（无指令/空白/裸问号/菜单词/乱码 → 出菜单） |
| `skill/scripts/build-skill-bundles.mjs` | 打包：生成 `lib/*.mjs` 与 `scripts/*.mjs` |

### 构建与发版

| 文件 | 职责 |
| --- | --- |
| `maint/tools/bump-version.mjs` | **升版本**（一处改、全部锚点同步；默认干干跑，`--apply` 才落盘） |
| `maint/tools/build-release.mjs` | 出包（**默认干跑**，`--apply` 才落盘；会自动重建 bundle 与横幅图） |
| `maint/tools/publish-gh.sh` | **推 GitHub + 建 Release**（**默认干跑**，`--apply` 才推送；干跑在取 token 之前返回，不触发设备码） |
| `maint/tools/suggest-verify.mjs` | **验证档位建议器**（读 git 改动 → 建议跑哪档 → 打印命令与实测耗时） |
| `maint/action-policy.json` | **重动作真源**（哪些动作要先问、怎么问；见第零节） |
| `maint/tools/sync-menu.mjs` | 把菜单表注入 SKILL.md（`--check` 只校验） |
| `maint/tools/e2e-web.mjs` | 网页版端到端回归（真浏览器真下载） |
| `maint/tools/perf-measure.mjs` / `perf-interact.mjs` | 首屏与交互性能实测 |

---

## 四、几条容易踩的纪律

1. **入口文档只放「默认怎么办」与「怎么跑」**，其余写进 `references/`。
   上限 **16,000 字符**（守卫【9】会拦）。理由：AI 每次打开技能都整份读它，
   多写的每一个字都是每次都要付的上下文成本。

2. **守卫要锁行为，不要锁原话**。
   判据是「跑一遍看对不对」（如 `behavior.test.mjs`），
   不是「文档里必须出现这句话」。锁原话会让文档只能变长、越写越胖。

3. **版本号不手改**，用 `node maint/tools/bump-version.mjs patch|minor|major --apply`。
   包内版本号出现在三处：`SKILL.md` frontmatter、`CARD.md`、`lib/version.mjs`。

4. **不引新依赖**。`dependencies` 白名单只有 `react` / `react-dom` / `preact`
   （守卫【8】会拦）。单文件网页版没有分包机会，每个依赖都按字节付在首屏上。

5. **改完入口行为要跑 `behavior.test.mjs`**，它比读文档更能说明问题出在哪。

6. **网页版与 CLI 共用同一份计算逻辑**（`src/core/`）。
   改一处两边同时生效——这正是设计目的，别在两边各写一份。

---

## 五、发布前检查清单

> **这张清单整体属于「重动作」**（第零节）：**先问开发者要不要跑、跑哪几项，
> 给了建议再动手**。下面是跑哪些的命令清单，不是「照着全跑一遍」的义务。

**验证部分**（按改动范围选，不是全跑）：

```bash
npx tsc --noEmit                              # 类型（L2）
node skill/scripts/smoke.mjs                  # 45 计算器（L1）
node skill/scripts/audit.mjs                  # 70 用例（L1）
node skill/scripts/behavior.test.mjs          # 入口行为（改了入口才必须）
node maint/tools/action-policy.test.mjs       # 重动作契约（改了纪律/出包脚本才必须）
npx tsx skill/scripts/check.ts                # 全部守卫（L2）
node maint/tools/e2e-web.mjs                  # 端到端（改了导出/界面才必须）
```

**发布部分**（升版本、出包、推 GitHub，三步都要开发者点头）：

```bash
node maint/tools/bump-version.mjs patch --note "一句话变化"   # 默认干跑：先看将改什么
node maint/tools/bump-version.mjs patch --note "…" --apply    # 确认后才落盘
node maint/tools/build-release.mjs                            # 默认干跑：先看出包计划
node maint/tools/build-release.mjs --apply                    # 确认后才出包
npx tsx skill/scripts/check.ts                # 再跑一次（此时应 FAIL 0）
maint/tools/publish-gh.sh                                    # 默认干跑：先看将推送什么
maint/tools/publish-gh.sh --apply                            # 确认后才推 GitHub、建 Release
```

打包后确认发布件哈希：`cd release && sha256sum -c SHA256SUMS.txt`。

> **为什么升包、出包、推送分三步干跑**：`bump-version.mjs` 管版本号、`build-release.mjs` 管产物、
> `publish-gh.sh` 管对外发布，中间隔着「开发者要不要现在发」「发哪一版」这两个决定。
> 三步都默认干跑，就是把这些决定留在人手里——AI 把计划摆出来，人点一下，才落盘、才推送。
>
> **推 GitHub 与出包是两条独立的对外路径**，闸门要分别设：
> 出包写本地 `release/`，推送会动远程仓库与 Release 页面，后者更撤不回来。

---

## 六、这份卡本身的纪律

**卡也要跟着变**。改了架构、加了模块、换了验证命令，回来更新这张卡——
它一旦过期，就会把人（和 AI）引向错误的路径，比没有卡更糟。
