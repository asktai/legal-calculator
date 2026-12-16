# v1.15.4（2026-12-14）｜ 四主题皮肤 + 推广页 + 可扩展性优化

> 45 个计算器、21 省律师费档位，**计算口径一字未动**。
> 本版为产品体验与工程结构更新：主题换肤、云同步、分享测算单、推广页，以及代码结构的可扩展性整理。

## 一句话

「法律计算器大全」四件套（.skill / .zip / .html / -src.zip），45 个计算器、7 大类，
每个都带分步明细与法律依据。本版让其更好看、更好用、更好维护。

## 本版更新

### 一、四主题皮肤
- 墨绿（默认）／紫／红／灰金夜间 四套配色，右侧边缘把手切换、localStorage 记忆。
- 两个 HTML 入口加 head 内联初始化脚本，防主题闪白。

### 二、推广页骨架（学知薇工坊）
- 主站首页整页改造：**关于 → 查一下（搜索+分类筛选 45 个计算器）→ 声明 → 下载（双二维码）→ 页尾**。
- 随身版追加同款「查一下」区块，可搜可筛、点了直接展开对应计算器。
- 新增技能包下载二维码（指向下载页）。

### 三、云同步与分享
- 云登录后报告自动上云，换设备也能恢复。
- 分享测算单：直接把当前测算分享给他人。

### 四、可扩展性优化（工程结构）
- `report.ts` 拆分出 `reportFormats.ts`（渲染/表格化），接口不变。
- 诉讼类计算器按计算器拆成子文件，`litigation.ts` 变为汇总入口。
- 数量不再硬编码（用 `ALL_CALCULATORS.length`），分类标识色收敛为常量 `REPORT_CENTER_ACCENT`。
- 新增 `inQuickCalc` 约定与 `validateQuickCalcConsistency()` 校验，防止一键测算模板与计算器标记脱节。

## 资产

- `legal-calculator-suite_v1.15.4_20261214.skill` —— WorkBuddy 技能包（带界面）
- `legal-calculator-suite_v1.15.4_20261214.zip` —— 通用安装包
- `legal-calculator-suite_v1.15.4_20261214.html` —— 单文件网页版（打开即用）
- `legal-calculator-suite_v1.15.4_20261214-src.zip` —— 完整工程源码

## 链接

- 网页版：https://legal-calculator-suite.app.workbuddy.host/
- 随身版：https://legal-calc-mobile.app.workbuddy.host/
- 技能下载页：https://legal-calc-skill.app.workbuddy.host/

## 许可

个人使用免费；商业使用须取得书面授权。
