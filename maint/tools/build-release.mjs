#!/usr/bin/env node
/**
 * 发布件构建（maint/tools/build-release.mjs）
 * ============================================
 * 一条命令产出 release/ 下的全部发布件，并重写 SHA256SUMS.txt。
 *
 * 产物（版本号／日期／产品名从 src/core/version.ts 读取，不硬编码）：
 *   1. <产品>_v<版本>_<日期>_(<slug>).skill    技能包，顶层 <slug>/，完整真源 frontmatter
 *   2. <产品>_v<版本>_<日期>_(<slug>).zip      扁平通用包，SKILL.md 在包根（WorkBuddy/豆包/千问通吃）
 *   3. <产品>_v<版本>_<日期>_(<slug>)-src.zip  完整工程源码（归档，勿传技能库）
 *   4. <产品>_v<版本>_<日期>_(<slug>).html     单文件网页版（dist-single 原样）
 *
 * 不再有平台专版。一个包同时满足两种显示：行内名 name 是 ASCII 技术标识（千问等按它显示英文），
 * 顶层 display_name 是中文（WorkBuddy 面板按它显示中文）。同样的正文与 assets/lib/scripts，
 * 不做第二套工程。
 *
 * 用法：
 *   node maint/tools/build-release.mjs            # 默认干跑：只打印出包计划，不动任何文件
 *   node maint/tools/build-release.mjs --apply    # 真正出包
 *   node maint/tools/build-release.mjs --apply --no-bundles --no-web --no-assets
 * 前置（仅 --apply 时需要）：npm run build && SINGLE=1 npx vite build（需有 dist-single/index.html）
 *
 * **为什么默认干跑**（2026-12-04 起）：
 * 出包是不可逆的对外动作——包一旦推出去就撤不回来，版本号一升，技能包与网页版的
 * 口径就对外定版了。AI 顺手跑一次出包，等于替开发者做了「现在可以发布了」的决定。
 * 这与 bump-version.mjs 的口径对齐（默认干跑，`--apply` 才落盘），也与
 * `maint/action-policy.json` 的「重动作先问再动」一致。
 *
 * 干跑不是「什么都不做」：它照常重建 lib/ 派生物与网页版（这两步是构建而非发布，
 * 且产物本就该是最新的），只是**不写 release/**、不生成 zip、不改 SHA256SUMS.txt。
 * 干跑输出的是「将要产出什么」的计划，供开发者确认后再决定是否 --apply。
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '../..');
const REL = path.join(ROOT, 'release');
const TMP = path.join(ROOT, '.buildstage');

/* 跨平台 python 命令名（Windows 无 `zip`，打包与出图都交给 python 脚本） */
const PY = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');

/**
 * 递归复制目录——不用 fs.cpSync。
 * Windows + Node 22 上 fs.cpSync(..., {recursive:true}) 会让进程直接 127 退出且无错误输出
 * （实测 v22.23.4，单文件 OK、递归必崩）。退回最朴素的 mkdir + copyFile，跨机器结果一致。
 */
function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const ent of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, ent.name);
    const d = path.join(dst, ent.name);
    if (ent.isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
}

/* ── 出包模式：默认干跑，--apply 才真正落盘 ── */
const APPLY = process.argv.includes('--apply');

/* ── 先重建 lib/ 派生物 ──
 * `lib/version.mjs` 自 SKILL.md 生成、`lib/*.mjs` 自 src/core 打包。漏这一步会打出
 * 「SKILL.md 1.7.1 + lib/version.mjs 1.7.0」的包，装上去包内自检才报错——包已经发出去了。
 * 出包即重建，别让人记着先跑哪个。`--no-bundles` 可跳过（调试用）。
 * 干跑时整段跳过：干跑要的是「将要产出什么」这份计划，不是最新产物。 */
if (APPLY && !process.argv.includes('--no-bundles')) {
  console.log('重建 lib/ 派生物…');
  execFileSync('node', [path.join(ROOT, 'skill/scripts/build-skill-bundles.mjs')], { stdio: 'inherit' });
  console.log('');
}

/* ── 再重建网页版 ──
 * `dist/` 与 `dist-single/` 是 vite 的产物，不在 git 里（.gitignore），所以每次出包都得现建。
 * 漏这一步的后果很具体：v1.8.0 的包发出去，网页版却还是两周前 v1.7.0 的页面——
 * 侧栏版本号写着 V1.7.6，用户拿到的包和打开的页面对不上，还以为是 bug。
 * 网页版跟版本号绑定，必须跟着源码走。`--no-web` 可跳过（调试用）。
 * 干跑时跳过：vite build 要几秒，而计划输出用不到它。 */
if (APPLY && !process.argv.includes('--no-web')) {
  console.log('重建网页版（dist / dist-single）…');
  // Windows（含中文路径）无法直接 execFileSync 无扩展名的 .bin/vite sh 脚本，
  // 改用 node 直调 vite/bin/vite.js；其余平台沿用 .bin/vite（保持沙箱原行为）。
  const viteJs = path.join(ROOT, 'node_modules/vite/bin/vite.js');
  const vite = path.join(ROOT, 'node_modules/.bin/vite');
  if (fs.existsSync(viteJs)) {
    execFileSync('node', [viteJs, 'build'], { cwd: ROOT, stdio: 'inherit', env: { ...process.env, SINGLE: '' } });
    execFileSync('node', [viteJs, 'build'], { cwd: ROOT, stdio: 'inherit', env: { ...process.env, SINGLE: '1' } });
  } else if (fs.existsSync(vite)) {
    execFileSync(vite, ['build'], { cwd: ROOT, stdio: 'inherit', env: { ...process.env, SINGLE: '' } });
    execFileSync(vite, ['build'], { cwd: ROOT, stdio: 'inherit', env: { ...process.env, SINGLE: '1' } });
  } else {
    throw new Error('缺少 node_modules（vite），先 npm install');
  }
  console.log('');
}

/* ── 再重建卡片视觉资产 ──
 * `skill/assets/` 里的 banner.png 是**位图**，上面的「45 个计算器」「v1.9.0」是画进去的。
 * 漏这一步的后果：真源加了计算器、升了版本，包发出去，横幅还在宣传旧数字——
 * 而且位图不会报错，没人拦得住（真发生过：图上「44 个计算器 / v1.4.2」，
 * 实际已是 45 个 / v1.9.0，隔了 5 个版本、4 个月没被发现）。
 * banner 由 make-assets.py 从真源现取数字生成，`--no-assets` 可跳过（调试用）。
 * 干跑时跳过。 */
if (APPLY && !process.argv.includes('--no-assets')) {
  console.log('重建卡片视觉资产（skill/assets/）…');
  execFileSync(PY, [path.join(ROOT, 'skill/scripts/make-assets.py'), '--out', path.join(ROOT, 'skill/assets')], {
    cwd: ROOT,
    stdio: 'inherit',
  });
  console.log('');
}

/* ── 版本常量：正则解析，避免为读四个字符串而引 TS 运行时 ── */
const verSrc = fs.readFileSync(path.join(ROOT, 'src/core/version.ts'), 'utf8');
const pick = (key) => {
  const m = verSrc.match(new RegExp(`export const ${key} = '([^']+)'`));
  if (!m) throw new Error(`src/core/version.ts 缺少常量 ${key}`);
  return m[1];
};
const VERSION = pick('VERSION');
const PRODUCT = pick('PRODUCT_NAME');
const SLUG = pick('SLUG');
const DATE = pick('RELEASE_DATE').replace(/-/g, '');

const base = `${PRODUCT}_v${VERSION}_${DATE}_(${SLUG})`;

/* ── 干跑：打印出包计划，然后到此为止 ──
   放在**所有构建步骤之前**是有意的：干跑是纯查询，不花几秒去真构建，
   也不留下任何产物。它是**唯一**能拦住「顺手出包」的位置。 */
if (!APPLY) {
  console.log(`【干跑】将出包 v${VERSION}（${DATE}）→ release/，但**不写任何文件**。\n`);
  console.log('将要产出：');
  for (const n of [`${base}.skill`, `${base}.zip`, `${base}-src.zip`, `${base}.html`]) {
    console.log(`  ${n}`);
  }
  console.log('\n将要执行：');
  console.log('  1. 重建 lib/ 派生物（自 src/core 打包）');
  console.log('  2. 重建网页版 dist/ 与 dist-single/（vite build）');
  console.log('  3. 重建卡片视觉资产 skill/assets/');
  console.log('  4. 打包四件套 → 体积自检 → 写 SHA256SUMS.txt');
  console.log('\n以上四步本次都不执行。');
  console.log('确认要真正出包时，加 --apply：');
  console.log('  node maint/tools/build-release.mjs --apply');
  console.log('\n出包是不可逆的对外动作——包推出去就撤不回来，版本号一升口径即对外定版。');
  console.log('所以它属于「重动作」：未经明确指令不动手（见 maint/action-policy.json）。');
  process.exit(0);
}

/**
 * 出包清单（2026-12-03 定版）：
 *   <base>.skill            技能包，顶层 <SLUG>/，保留真源完整 frontmatter —— WorkBuddy 原生形态 / 更新源
 *   <base>.zip              扁平通用包，SKILL.md 在包根，compat frontmatter —— WorkBuddy / 豆包 / 千问 都能装
 *   <base>-src.zip          完整工程源码 —— 归档，勿传技能库
 *   <base>.html             单文件网页版 —— 双击即用
 *
 * 豆包、千问都不出专版：它们的硬要求（SKILL.md 在包根、metadata 齐全、ASCII name）正是扁平 .zip
 * 的形态，2026-12-03 用户在两平台实测均装成；少一个变体，就少一处"改了一处忘了另一处"。
 */

const kb = (n) => `${(n / 1024).toFixed(1)} KB`;
const mib = (n) => `${(n / 1048576).toFixed(2)} MiB`;

function sh(cmd, args, cwd) {
  execFileSync(cmd, args, { cwd, stdio: ['ignore', 'ignore', 'inherit'] });
}

/* 平台变体用的简介（豆包 metadata.display_description 必填；真源的 description 太长不适合展示位） */
const SHORT_DESC =
  '45 个法律计算器：诉讼费、律师费、保全费与担保费、利息违约金、劳动争议、税务与法务成本，可汇总为可导出报告。';

/**
 * 生成平台通用的最小 frontmatter。
 * 真源 frontmatter 面向 WorkBuddy（顶层 display_name / slug / tags / icon / banner / allowed-tools），
 * 豆包开放平台只认 name / description / metadata{display_name,display_description,icon}，
 * 千问只认 ASCII name；顶层多余键在严格校验器下会被判「格式错误」。
 * 这里只保留规范内的键，name 固定为技术标识，展示名放进 metadata——正文与其余文件逐字节不变。
 */
function compatSkillMd(raw) {
  if (!raw.startsWith('---')) throw new Error('SKILL.md 未以 frontmatter 开头');
  const end = raw.indexOf('\n---', 3);
  if (end < 0) throw new Error('SKILL.md frontmatter 未闭合');
  const fm = raw.slice(3, end);
  const body = raw.slice(end + 4).replace(/^\n+/, ''); // 闭括号之后的正文，去掉前导空行
  const get = (k) => (fm.match(new RegExp(`^${k}:\\s*(.+)$`, 'm')) ?? [])[1]?.trim() ?? '';
  const desc = get('description');
  const license = get('license');
  if (!desc) throw new Error('SKILL.md frontmatter 缺少 description（平台必填）');
  const displayName = get('display_name') || PRODUCT;
  const head = [
    '---',
    `name: ${SLUG}`,
    `display_name: ${displayName}`,
    `description: ${desc}`,
    `version: "${VERSION}"`,
    ...(license ? [`license: ${license}`] : []),
    'metadata:',
    `  display_name: ${displayName}`,
    `  display_description: ${SHORT_DESC}`,
    `  version: "${VERSION}"`,
    `  author: ${get('author') || ''}`,
    '  icon: ./assets/icon.png',
    '---',
  ].join('\n');
  return `${head}\n\n${body}`;
}

/** 打包目录内容到压缩包根部（不套一层目录）——豆包要求 SKILL.md 位于 ZIP 根 */
function zipFlat(dir, outPath) {
  if (fs.existsSync(outPath)) fs.unlinkSync(outPath);
  sh(PY, [path.join(ROOT, 'maint/tools/zip-pack.py'), '--flat', dir, outPath], dir);
}

/** 打包：把 srcParent/<dirName> 压成 outPath，压缩包顶层即 dirName */
function zipDir(srcParent, dirName, outPath) {
  if (fs.existsSync(outPath)) fs.unlinkSync(outPath);
  sh(PY, [path.join(ROOT, 'maint/tools/zip-pack.py'), '--dir', srcParent, dirName, outPath], srcParent);
}

/** 解压总量（用于核对平台体积上限） */
function unzipTotal(zipPath) {
  const out = execFileSync('unzip', ['-l', zipPath], { encoding: 'utf8' });
  const last = out.trim().split('\n').pop() ?? '';
  return Number(last.trim().split(/\s+/)[0]) || 0;
}

/**
 * 顶层 display_name 必须是中文且与 metadata.display_name 一致。
 *
 * 为什么两处都要写：WorkBuddy 面板读 **顶层** display_name（官方内置技能 skill-creator 即
 * `name: skill-creator` + `display_name: 技能创建指南` 的写法）；豆包／千问的校验器读
 * **metadata.display_name**。只写 metadata 会让 WorkBuddy 面板显示英文标识
 * `legal-calculator-suite`，只写顶层则豆包判缺项。双写是唯一同时满足的形态。
 */
function assertDisplayName(md, where) {
  const fm = md.slice(0, md.indexOf('\n---', 3));
  const top = (fm.match(/^display_name:\s*(.+)$/m) ?? [])[1]?.trim() ?? '';
  const meta = (fm.match(/^\s+display_name:\s*(.+)$/m) ?? [])[1]?.trim() ?? '';
  if (!top) throw new Error(`${where} 缺顶层 display_name：WorkBuddy 面板会显示英文标识`);
  if (!/[\u4e00-\u9fa5]/.test(top)) throw new Error(`${where} display_name「${top}」不含中文`);
  if (meta && meta !== top) throw new Error(`${where} 顶层与 metadata 的 display_name 不一致：「${top}」vs「${meta}」`);
  return top;
}

/** 校验扁平包：SKILL.md 在包根、无外层目录、name=技术标识、顶层+metadata 双写展示名 */
function verifyFlat(zipPath, expectName) {
  const entries = execFileSync('unzip', ['-Z1', zipPath], { encoding: 'utf8' })
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
  if (!entries.includes('SKILL.md')) {
    const tops = [...new Set(entries.map((p) => p.split('/')[0]))];
    throw new Error(`扁平包根目录缺 SKILL.md（实际顶层：${tops.slice(0, 4).join(', ')}）`);
  }
  const md = execFileSync('unzip', ['-p', zipPath, 'SKILL.md'], { encoding: 'utf8' });
  const fm = md.slice(0, md.indexOf('\n---', 3));
  const name = (fm.match(/^name:\s*(.+)$/m) ?? [])[1]?.trim();
  if (name !== expectName) throw new Error(`扁平包 name=${name}，应为 ${expectName}`);
  for (const k of ['display_name', 'display_description', 'icon']) {
    if (!new RegExp(`^\\s+${k}:\\s*\\S`, 'm').test(fm)) throw new Error(`扁平包 metadata 缺 ${k}（豆包必填）`);
  }
  const displayName = assertDisplayName(md, '扁平包');
  /* slug / banner / tags / allowed-tools 仍视为严格校验器可能拒收的扩展键；
     display_name 已改为白名单（WorkBuddy 面板靠它） */
  const bad = ['slug', 'banner', 'tags', 'allowed-tools'].filter((k) => new RegExp(`^${k}:`, 'm').test(fm));
  if (bad.length) throw new Error(`扁平包 frontmatter 仍有顶层扩展键：${bad.join('、')}`);
  return { name, displayName };
}

fs.mkdirSync(REL, { recursive: true });
fs.rmSync(TMP, { recursive: true, force: true });
fs.mkdirSync(TMP, { recursive: true });

const rows = [];

/* 1) .skill —— 顶层 <id>/ 包住 skill/，保留真源完整 frontmatter（WorkBuddy 原生形态 / 更新源） */
copyDir(path.join(ROOT, 'skill'), path.join(TMP, SLUG));
const skillPath = path.join(REL, `${base}.skill`);
zipDir(TMP, SLUG, skillPath);
rows.push({ name: `${base}.skill`, file: skillPath, note: `技能包（顶层 ${SLUG}/，原始 frontmatter）` });

/* 2) .zip —— 扁平通用包：SKILL.md 在包根，WorkBuddy／豆包／千问都能装（最宽容的形态） */
const flatStage = path.join(TMP, 'flat');
copyDir(path.join(ROOT, 'skill'), flatStage);
const rawSkillMd = fs.readFileSync(path.join(ROOT, 'skill/SKILL.md'), 'utf8');
fs.writeFileSync(path.join(flatStage, 'SKILL.md'), compatSkillMd(rawSkillMd));
const flatZip = path.join(REL, `${base}.zip`);
zipFlat(flatStage, flatZip);
rows.push({ name: `${base}.zip`, file: flatZip, note: '通用安装包（扁平 · SKILL.md 在包根）' });

/* 3) -src.zip —— 完整工程，白名单 */
const projRoot = path.join(TMP, 'proj');
const projDir = path.join(projRoot, base);
fs.mkdirSync(projDir, { recursive: true });
for (const f of ['index.html', 'package.json', 'package-lock.json', 'README.md', 'tsconfig.json', 'vite.config.ts']) {
  fs.copyFileSync(path.join(ROOT, f), path.join(projDir, f));
}
for (const d of ['dist', 'examples', 'skill', 'src']) {
  copyDir(path.join(ROOT, d), path.join(projDir, d));
}
const projZip = path.join(REL, `${base}-src.zip`);
zipDir(projRoot, base, projZip);
rows.push({ name: `${base}-src.zip`, file: projZip, note: '完整工程源码（勿传技能库）' });

/* 4) .html —— 单文件网页版 */
const single = path.join(ROOT, 'dist-single/index.html');
if (!fs.existsSync(single)) throw new Error('缺少 dist-single/index.html，请先 SINGLE=1 npx vite build');
const htmlPath = path.join(REL, `${base}.html`);
fs.copyFileSync(single, htmlPath);
rows.push({ name: `${base}.html`, file: htmlPath, note: '单文件网页版' });

/* 豆包、千问都不再出专版：第 2 件那个扁平 .zip 它们直接能用（2026-12-03 用户实测两平台均装成），
   少一个变体少一处走样。同一个包在 WorkBuddy 显示中文（读 display_name）、在千问显示英文（读 name）——
   靠字段分工而不是靠拆包。 */

/* ── 体积与合规自检 ── */
const skillTotal = unzipTotal(skillPath);
const flatTotal = unzipTotal(flatZip);
const flat = verifyFlat(flatZip, SLUG);
const limits = [
  { what: '技能库解压上限（.skill）', limit: 5242880, got: skillTotal, unit: mib },
  { what: '技能库解压上限（.zip 通用包）', limit: 5242880, got: flatTotal, unit: mib },
];

/* ── 校验和 ── */
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const lines = rows.map((r) => `${sha(r.file)}  ${r.name}`);

console.log(`发布件 v${VERSION}（${DATE}）→ release/\n`);
for (const r of rows) {
  const size = fs.statSync(r.file).size;
  console.log(`  ${r.name.padEnd(64)} ${kb(size).padStart(10)}  ${r.note}`);
}
console.log(`\n体积自检：`);
for (const l of limits) {
  const mark = l.got <= l.limit ? 'OK  ' : 'FAIL';
  const cap = Number.isFinite(l.limit) ? l.limit.toLocaleString('en-US') : '—';
  console.log(`  ${mark} ${l.what}：${l.unit(l.got)}（上限 ${cap}）`);
}
console.log(`  OK   通用包结构：SKILL.md 在包根 · name=${flat.name}（千问显示此英文）`);
console.log(`  OK   显示名双写：顶层 display_name=${flat.displayName}（WorkBuddy 显示此中文）`);

const over = limits.filter((l) => l.got > l.limit);
if (over.length) {
  console.error(`\n体积超限，未写校验和：${over.map((l) => l.what).join('、')}`);
  process.exit(1);
}

fs.writeFileSync(path.join(REL, 'SHA256SUMS.txt'), lines.join('\n') + '\n', 'utf8');
console.log(`\nSHA256SUMS.txt：${lines.length} 行`);
fs.rmSync(TMP, { recursive: true, force: true });
