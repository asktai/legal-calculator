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
 * 构建侧适配（2026-12-24 起）：内部一套通用源 skill/ ＋ adapters/<平台>/，
 * 出包时由适配层合成现有三件对外交付（.skill / .zip / -通用版.zip），
 * 同时同步下载页 landing-skill/downloads/ 三件，消除三包重复维护。
 * 不做分发侧适配目录（单包内不放 platforms/）。一个包同时满足两种显示：
 * 行内 name 是 ASCII 技术标识，顶层 display_name 是中文；同样的正文与 assets/lib/scripts。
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
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(import.meta.dirname, '../..');
const REL = path.join(ROOT, 'release');
const TMP = path.join(ROOT, '.buildstage');

/* 构建侧适配层：通用源＋adapters/<平台>/，合成对外交付 */
const { copyDir, loadAdapters, composePackage, verifyPackage } =
  await import(pathToFileURL(path.join(ROOT, 'adapters/index.mjs')).href);

/* 跨平台 python 命令名（Windows 无 `zip`，打包与出图都交给 python 脚本） */
const PY = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');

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
  console.log('  4. 由 adapters/<平台>/ 合成三件对外交付 → 同步下载页 downloads/ 三件');
  console.log('  5. 打包四件套 → 体积自检 → 写 SHA256SUMS.txt');
  console.log('\n以上五步本次都不执行。');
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

/* 平台差异（frontmatter 形态、短描述、校验规则）已移至 adapters/<平台>/spec.mjs */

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

/* ── 加载构建侧适配层 ── */
const adapters = await loadAdapters(ROOT);
const wb = adapters.get('workbuddy');
const uni = adapters.get('universal');
if (!wb || !uni) throw new Error('adapters 缺少 workbuddy 或 universal');
const ctx = { version: VERSION, product: PRODUCT, slug: SLUG, date: DATE };

fs.mkdirSync(REL, { recursive: true });
fs.rmSync(TMP, { recursive: true, force: true });
fs.mkdirSync(TMP, { recursive: true });

const rows = [];

/* 1) .skill —— adapters/workbuddy：顶层 <SLUG>/ 包住 skill/，真源 frontmatter */
const skillSrc = path.join(ROOT, 'skill');
composePackage(wb, skillSrc, path.join(TMP, SLUG), ctx);
const skillPath = path.join(REL, `${base}.skill`);
zipDir(TMP, SLUG, skillPath);
const wbCheck = verifyPackage(wb, skillPath, ctx);
rows.push({ name: `${base}.skill`, file: skillPath, note: `技能包（adapters/workbuddy · 顶层 ${SLUG}/）` });

/* 2) .zip —— adapters/universal：扁平通用包，SKILL.md 在包根，WorkBuddy／豆包／千问都能装 */
const flatStage = path.join(TMP, 'flat');
composePackage(uni, skillSrc, flatStage, ctx);
const flatZip = path.join(REL, `${base}.zip`);
zipFlat(flatStage, flatZip);
const uniCheck = verifyPackage(uni, flatZip, ctx);
rows.push({ name: `${base}.zip`, file: flatZip, note: '通用安装包（adapters/universal · 扁平）' });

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

/* 5) 下载页三件：由适配层合成结果直接同步，消除三包重复维护 */
const dlDir = path.join(ROOT, 'landing-skill/downloads');
if (!fs.existsSync(dlDir)) throw new Error(`缺少下载页目录 ${dlDir}`);
const dlMap = [
  [`${SLUG}.skill`, skillPath],
  [`${SLUG}.zip`, skillPath],
  [`${SLUG}-universal.zip`, flatZip],
];
for (const [name, from] of dlMap) {
  fs.copyFileSync(from, path.join(dlDir, name));
}

/* ── 体积与合规自检 ── */
const skillTotal = unzipTotal(skillPath);
const flatTotal = unzipTotal(flatZip);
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
console.log(`  OK   adapters/workbuddy：顶层 ${SLUG}/ · name=${wbCheck.name}`);
console.log(`  OK   adapters/universal：SKILL.md 在包根 · name=${uniCheck.name}（千问显示此英文）`);
console.log(`  OK   显示名双写：顶层 display_name=${uniCheck.displayName}（WorkBuddy 显示此中文）`);
console.log(`  OK   下载页三件同步：${dlMap.map(([n]) => n).join(' / ')}`);

const over = limits.filter((l) => l.got > l.limit);
if (over.length) {
  console.error(`\n体积超限，未写校验和：${over.map((l) => l.what).join('、')}`);
  process.exit(1);
}

fs.writeFileSync(path.join(REL, 'SHA256SUMS.txt'), lines.join('\n') + '\n', 'utf8');
console.log(`\nSHA256SUMS.txt：${lines.length} 行`);
fs.rmSync(TMP, { recursive: true, force: true });
