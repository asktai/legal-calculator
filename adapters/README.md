# 构建侧适配层

内部一套通用源 `skill/`，各宿主差异放在 `adapters/<平台>/spec.mjs`，由 `maint/tools/build-release.mjs` 在出包时合成现有三件对外交付。

| 目录 | 包形态 | 对外文件 |
| --- | --- | --- |
| `workbuddy/` | 顶层 `<SLUG>/`，真源 frontmatter | `release/<base>.skill`、下载页 `.skill` 与 `.zip` |
| `universal/` | 扁平、SKILL.md 在包根，compat frontmatter | `release/<base>.zip`、下载页 `-universal.zip` |

- 不做分发侧适配目录：单包内不放 `platforms/`，避免与 name 安装前静态校验、单入口、「只允许一个目录」环境冲突。
- 对外交付形态不变：主包 `.skill`＋`.zip`（中文 `display_name`）＋`-通用版.zip`（英文 `name`），沿用《10-多平台接入.md》§1「主包两件＋变体一件，变体不是另一个技能」。
- 底线：开发侧与分发包分离、`.fp-manifest.json` 逐包指纹校验；等出现 3 个以上真实宿主差异再扩充适配层。
- 本目录属开发侧，不进任何交付包（`-src.zip` 白名单不收）。
