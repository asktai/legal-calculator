# v1.15.1（2026-12-09）｜ 迁移到本地 Windows PC + 修 6 个跨平台兼容问题

> 本版只改**工具链与跨平台兼容**，**计算口径一字未动**——
> 45 个计算器的算法与 21 省律师费档位数值全部保持原样。

## 一句话

沙箱（Linux）迁到本地 Windows 后，出包/升版/出图三条脚本里埋着的
「只在 Linux 能跑」的假设逐个暴露。修掉它们，本地也能完整走完开发与出包流程。

## 一、什么变了

### 1. pnpm → npm

pnpm 在本地 Windows 上不可用（Rust 运行时栈溢出 / OOM），换 npm：

- 删 `pnpm-lock.yaml`，改用 `package-lock.json`；
- README / SKILL.md 的安装运行命令示例与发布清单锁文件同步改 npm。

### 2. 六个跨平台兼容 bug

| # | 文件 | 问题 | 修法 |
| --- | --- | --- | --- |
| 1 | `build-release.mjs` | Windows 无法 `execFileSync` 无扩展名的 `.bin/vite` | 改 `node` 直调 `vite/bin/vite.js` |
| 2 | `build-release.mjs` | Windows 无 `zip` 命令 | 新增 `maint/tools/zip-pack.py`（python zipfile）替代 |
| 3 | `bump-version.mjs` | frontmatter `version:` 正则里 `\s` 在模板字符串中退化成字面 `s`，导致升版一直漏改 frontmatter | 改字符串拼接、正确定义 `\s` |
| 4 | `make-assets.py` | 中文字体硬编码 Linux 路径 `/usr/share/fonts/noto/…` | 改成跨平台探测（Windows 微软雅黑 / Linux Noto） |
| 5 | `make-assets.py` | Python 子进程找不到无扩展名的 `npx` | 改 `node` 直调 `tsx/cli.mjs` |
| 6 | `make-assets.py` | 出图 `vgrad`/`glow` 大数组内存峰值过高 | 降 `float32` + 一维广播 |

## 二、对使用者的影响

- **无影响**：45 个计算器结果与上一版完全一致，装包、计算结果都不变。
- **对开发者**：本地 Windows 上 `bump-version`、`build-release`、`make-assets`
  三条脚本现在都能正常跑通。

## 三、验证结果

| 项 | 结果 |
| --- | --- |
| 计算器冒烟 `smoke.mjs` | 45/45，失败 0 |
| 法定口径审计 `audit.mjs` | 70/70，失败 0 |
| 类型检查 `tsc --noEmit` | 通过（退出码 0） |
| 卡片资产出图 `make-assets.py` | 成功（icon / banner / svg） |

## 四、完整改动清单

```
改动  maint/tools/build-release.mjs   vite 改 node 直调；zip 打包改 zip-pack.py；python 命令跨平台
新增  maint/tools/zip-pack.py        跨平台 zip 打包（python zipfile）
改动  maint/tools/bump-version.mjs   frontmatter version 正则 \s 退化 bug
改动  skill/scripts/make-assets.py   字体跨平台 + npx 改 node 直调 + 内存优化
改动  .gitignore                     忽略 .buildstage/ 与 lib 临时 entry
改动  package.json / README.md / skill/SKILL.md / skill/CARD.md / skill/VERSION.md / skill/LICENSE.md
      版本锚点与命令示例同步（v1.15.0 → v1.15.1，2026-12-08 → 2026-12-09）
改动  skill/assets/ banner/icon 用新字体重出
```
