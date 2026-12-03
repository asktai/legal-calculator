# 法律计算器大全 v1.7.0 ｜ 2026-12-03

> 计算口径**无改动**（45 个计算器、70 个法定用例全过）。本版解决的是**发版纪律**：
> 内容改了、版本号没升时，`升包` 会判「已是最新」把安装跳过——改动发不出去且不报错。

## 使用者会看到什么

- **同版本不再谎报「已是最新」**：`升包 <源>` 在两侧版本号相同时继续比内容指纹。
  内容一致 → 「已是最新（指纹一致）」；内容不同 → 列出差异文件并说明「版本号没迭代」，拒绝安装（退出码 4）。
- **升级提示更准**：只有确实有新版（退出码 1）才提示 `--apply`；「已是最新」时不再自相矛盾地催安装。
- 其它与 v1.6.0 一致：一个扁平 zip 通吃 WorkBuddy / 豆包 / 千问；WorkBuddy 显示中文（`display_name`），
  千问显示英文（`name`）。

## 维护者会看到什么

- **`maint/tools/bump-version.mjs`（新）**：`patch|minor|major|x.y.z`，一条命令同步 6 个文件的 20 余处锚点
  （含 `RELEASE_DATE`、`updated`、包文件名里的紧凑日期），默认干跑、`--apply` 落盘；沿革表历史行只增不改。
  `npm run bump` 等价。
- **`check.ts --bump`（新）**：以最近 tag 为基线，代码有改动而版本号没升 → WARN 并给出 bump 命令。
- **修掉三处会「指错方向」的缺陷**：`metadata` 块的 `version` 覆盖顶层（导致源版本读错）、
  `core-loader` 写死「包内优先」（桩滞后时报错方向相反）、内容指纹的 zip 正则多一层反斜杠（静默退回「已是最新」）。
- `install-local.mjs` 安装后回读**版本号与显示名**，装完就能确认装的是哪一版。

## 发布件（4 件，ASCII 文件名）

| 文件 | 用途 |
| --- | --- |
| `法律计算器大全_v1.7.0_20261203_(legal-calculator-suite).skill` | 技能包，顶层 `legal-calculator-suite/`，原始 frontmatter |
| `法律计算器大全_v1.7.0_20261203_(legal-calculator-suite).zip` | **通用安装包**（扁平，`SKILL.md` 在包根），三平台通吃 |
| `法律计算器大全_v1.7.0_20261203_(legal-calculator-suite).html` | 单文件网页版，双击即用 |
| `法律计算器大全_v1.7.0_20261203_(legal-calculator-suite)-src.zip` | 完整工程源码（归档用，勿传技能库） |

校验：`cd release && sha256sum -c SHA256SUMS.txt`。

## 升级方式

```bash
# 文件层（推荐；同名旧目录自动归档，可回滚）
node maint/tools/install-local.mjs --apply

# 或包内自带的升包指令
npx tsx scripts/cli.ts 升包 <新版 zip 或目录> --apply
```

上传通道若报 `17416`（同名技能不可覆盖），说明技能库里已有同名技能——先解除旧版，或直接走文件层安装。
