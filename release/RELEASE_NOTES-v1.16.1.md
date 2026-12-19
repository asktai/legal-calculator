# v1.16.1（2026-12-19）｜ 主站 viewport 补 viewport-fit=cover

> 45 个计算器、21 省律师费档位，**计算口径一字未动**。
> 本版为一处小修：主站 `<meta viewport>` 补上 `viewport-fit=cover`。

## 一句话

「法律计算器大全」四件套（.skill / .zip / .html / -src.zip），45 个计算器、7 大类，
每个都带分步明细与法律依据。本版让主站在 iOS Safari / 微信内置浏览器里安全区取值生效。

## 本版更新

### 一、主站 viewport 补 viewport-fit=cover

- `index.html` 的 `<meta name="viewport">` 原为 `width=device-width, initial-scale=1.0`，
  **缺 `viewport-fit=cover`**；现已补上，与 `mobile.html` 一致。
- 为什么：`src/index.css` 里 `.report-fab` 用了 `env(safe-area-inset-bottom, 0px)`；
  缺 `viewport-fit=cover` 时，iOS 上 `safe-area-inset-*` 恒为 0，这条 `bottom: calc(...)` 计算无效，
  悬浮的报告按钮会贴到屏幕最底，被灵动岛/手势条盖住一部分。
- 影响范围：仅主站（`legal-calculator-suite`）。随身版 `mobile.html` 本来就带 `viewport-fit=cover`，未动。

## 资产

- `法律计算器大全_v1.16.1_20261219_(legal-calculator-suite).skill` —— WorkBuddy 技能包（带界面）
- `法律计算器大全_v1.16.1_20261219_(legal-calculator-suite).zip` —— 通用安装包
- `法律计算器大全_v1.16.1_20261219_(legal-calculator-suite).html` —— 单文件网页版（打开即用）
- `法律计算器大全_v1.16.1_20261219_(legal-calculator-suite)-src.zip` —— 完整工程源码

## 链接

- 网页版：https://legal-calculator-suite.app.workbuddy.host/
- 随身版：https://legal-calc-mobile.app.workbuddy.host/
- 技能下载页：https://legal-calc-skill.app.workbuddy.host/
- GitHub Pages：https://asktai.github.io/FAJSQDQ/

## 许可

个人使用免费；商业使用须取得书面授权。
