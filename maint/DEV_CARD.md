# 开发速查卡（改本项目前先看这一页）

> **这份文件的存在理由**：本项目源码约 68 万字节 / 10,000 行。改动前若靠
> 搜索逐个文件读，一次改动轻易吃掉几万 token，而且容易漏掉「改这里还要同步那里」。
> 这张卡把「**改什么 → 动哪几个文件 → 跑哪条验证 → 别忘什么**」一次列清。
>
> 面向**维护者（含 AI 助手）**。使用者不需要读。

---

## 一、先判断你在改哪一类

按改动类型选验证档位，**不要每次都跑全套**。

| 你要改的 | 主战场 | 必须同步 | 验证档位 | 耗时 |
| --- | --- | --- | --- | --- |
| **计算口径**（费率、档位、封顶值） | `src/core/calculators/*.ts`、`src/core/lawyerFee.ts` | `skill/scripts/audit.ts` 加/改期望值 | L2 全量 | ~6 s |
| **测算单版式** | `src/core/costSheet.ts` | `skill/templates/cost-sheet-simple.md`、`check.ts` 的版式守卫 | L2 全量 | ~6 s |
| **报告导出** | `src/core/report.ts`、`reportImage.ts`、`xlsxLite.ts` | 网页端与 CLI 共用同一份，别只改一处 | L2 全量 + L3 端到端 | ~60 s |
| **网页界面** | `src/components/`、`src/App.tsx` | — | L2 + L3 | ~60 s |
| **入口行为 / 菜单** | `skill/scripts/cli.ts`、`menu.ts` | `skill/scripts/behavior.test.mjs` | L2 + L3 | ~60 s |
| **文档** | `skill/SKILL.md`、`HELP.md`、`references/` | 入口文档有 16,000 字符上限 | L1 轻量 | ~3 s |
| **出包发版** | `maint/tools/bump-version.mjs` → `build-release.mjs` | 版本号三处锚点 | L2 + 出包 | ~40 s |

---

## 二、验证档位（按需选，别默认全量）

```bash
# L1 轻量（改文档 / 改注释时）：~3 秒
node skill/scripts/smoke.mjs      # 45 个计算器能算
node skill/scripts/audit.mjs      # 70 条法定口径用例
node skill/scripts/check.mjs      # 一致性守卫（包内形态）

# L2 全量（开发侧，改代码时）：~6 秒
npx tsc --noEmit                 # 类型检查
npx tsx skill/scripts/check.ts   # 全部守卫（含包与源码逐字节比对）

# L3 端到端（改导出 / 界面 / 入口行为时）：~60 秒
node maint/tools/e2e-web.mjs     # 真浏览器走完整用户路径，含真实下载
```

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
| `maint/tools/build-release.mjs` | 出包（会自动重建 bundle 与横幅图） |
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

```bash
npx tsc --noEmit                              # 类型
node skill/scripts/smoke.mjs                  # 45 计算器
node skill/scripts/audit.mjs                  # 70 用例
node skill/scripts/behavior.test.mjs          # 入口行为
npx tsx skill/scripts/check.ts                # 全部守卫
node maint/tools/e2e-web.mjs                  # 端到端（改了导出/界面才必须）
node maint/tools/bump-version.mjs patch --apply --note "一句话变化"
node maint/tools/build-release.mjs            # 出包
npx tsx skill/scripts/check.ts                # 再跑一次（此时应 FAIL 0）
```

打包后确认发布件哈希：`cd release && sha256sum -c SHA256SUMS.txt`。

---

## 六、这份卡本身的纪律

**卡也要跟着变**。改了架构、加了模块、换了验证命令，回来更新这张卡——
它一旦过期，就会把人（和 AI）引向错误的路径，比没有卡更糟。
