/**
 * 技能包脚本自足化打包（scripts/build-skill-bundles.mjs）
 * ========================================================
 * 解决的问题：`scripts/*.ts` 里的 `import '../../src/core/...'` 只在**开发侧**成立。
 * 技能包只发 `skill/`，不含 `src/`，所以包内直接跑 `tsx scripts/cli.ts` 必报
 * `Cannot find module '../../src/core/calculators'`——使用者装完包，CLI 与回归审计全哑。
 *
 * 做法：把需要真跑的核心逻辑（计算器注册表、报告导出、版本常量）**内联**成
 * 自足 bundle，随包发布；开发侧原样保留源码（源码是唯一真源，bundle 是派生物）。
 *
 * 版本常量的处理：`src/core/version.ts` 在打包时被替换成从 `skill/SKILL.md`
 * frontmatter + `skill/VERSION.md` 读出的桩，保证**包内版本号与本包一致**，
 * 不会出现"包是 v1.4.2、包内常量还是旧版"的漂移。
 *
 * 用法（开发侧执行，出包前跑）：
 *   node skill/scripts/build-skill-bundles.mjs
 * 产物（随包分发）：
 *   skill/lib/calculators.mjs   计算器注册表（CLI / 回归审计 / 冒烟共用）
 *   skill/lib/report.mjs        报告模型与多格式导出
 *   skill/lib/version.mjs       版本常量（自 SKILL.md 生成）
 *   skill/lib/costSheet.mjs     一页 A4 诉讼成本测算单模板
 * 退出码：0 成功；非 0 失败（出包链应据此中止）。
 */
import { createRequire } from 'node:module';
import * as fs from 'node:fs';
import * as path from 'node:path';

const HERE = import.meta.dirname;
const SKILL = path.resolve(HERE, '..');
const DEV_ROOT = path.resolve(SKILL, '..');
const CORE = path.join(DEV_ROOT, 'src', 'core');
const OUT = path.join(SKILL, 'lib');

/* ── 解析 esbuild（vite 的传递依赖，pnpm 布局下不能直接 import 'esbuild'） ── */
async function loadEsbuild() {
  const require = createRequire(path.join(DEV_ROOT, 'package.json'));
  try {
    return require('esbuild');
  } catch {
    /* 落到下面的 pnpm 查找 */
  }
  const pnpm = path.join(DEV_ROOT, 'node_modules', '.pnpm');
  if (fs.existsSync(pnpm)) {
    const hits = fs
      .readdirSync(pnpm)
      .filter((d) => d.startsWith('esbuild@'))
      .sort()
      .reverse();
    for (const h of hits) {
      const p = path.join(pnpm, h, 'node_modules', 'esbuild', 'lib', 'main.js');
      if (fs.existsSync(p)) return (await import(p)).default ?? (await import(p));
    }
  }
  throw new Error('找不到 esbuild：请先在开发侧执行 pnpm install');
}

/* ── 从技能包自身读出身份（包内版本号的真源是 SKILL.md，与 check.ts 同口径） ── */
function readIdentity() {
  const md = fs.readFileSync(path.join(SKILL, 'SKILL.md'), 'utf-8');
  const fmEnd = md.startsWith('---') ? md.indexOf('\n---', 3) : -1;
  const fm = fmEnd > 0 ? md.slice(3, fmEnd) : '';
  const pick = (k) => {
    const m = new RegExp(`^${k}:\\s*(.+)$`, 'm').exec(fm);
    return m ? m[1].trim().replace(/^["']|["']$/g, '') : '';
  };
  const version = pick('version');
  if (!/^\d+\.\d+\.\d+/.test(version)) throw new Error(`SKILL.md frontmatter 读不到 version（读到「${version}」）`);
  const displayName = pick('display_name') || pick('name');
  const name = pick('name') || displayName.split('·')[0].trim();
  if (!name) throw new Error('SKILL.md frontmatter 读不到 name：各平台靠它做技能身份');
  const slug = pick('slug');
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug))
    throw new Error(`frontmatter slug 不合法：「${slug}」。官方规范要求 kebab-case（小写字母数字、连字符分隔，不得下划线／首尾连字符／连续连字符）`);
  /* 2026-12-03 起 name 与 slug 同为平台技术标识（`legal-calculator-suite`）：
     平台按 name 判重名、且 zip 上传不能覆盖，中文产品名只走 display_name 与包名第一段。
     所以这里反过来了——要求两者**一致**，并强制 display_name 是中文，防止面板显示成英文。 */
  if (name !== slug)
    throw new Error(`frontmatter name 与 slug 须一致（name=${name}／slug=${slug}）：两者同为平台技术标识，改一处必须改两处`);
  if (!/[\u4e00-\u9fa5]/.test(displayName))
    throw new Error(`frontmatter display_name 必须是中文（当前「${displayName}」）：name 已是 ASCII 技术标识，面板显示全靠它`);
  const author = pick('author');
  const license = pick('license');
  const updated = pick('updated');
  return { version, name, displayName, slug, author, license, updated };
}

/** 生成 version 桩：字段与 src/core/version.ts 一一对应，缺一个都会让使用者看到 undefined */
function versionStub(id, productName) {
  return `// 自动生成（build-skill-bundles.mjs）——勿手改；改版本请改 SKILL.md 并重出包
export const VERSION = ${JSON.stringify(id.version)};
export const RELEASE_DATE = ${JSON.stringify(id.updated)};
export const RELEASE_CHANNEL = 'Stable';
export const MIN_RUNTIME = '1.0.0';
export const LICENSE = ${JSON.stringify(id.license)};
export const LICENSE_SUMMARY = '专有作品、非开源；个人自用授权，商业使用须事先取得作者书面授权';
export const AUTHOR = ${JSON.stringify(id.author)};
export const PRODUCT_NAME = ${JSON.stringify(productName)};
export const SLUG = ${JSON.stringify(id.slug)};
export const DISPLAY_NAME = ${JSON.stringify(id.displayName)};
export const CARD_TAGLINE = '';
export const VERSION_LINE = \`\${PRODUCT_NAME} V\${VERSION}（\${RELEASE_DATE}，\${RELEASE_CHANNEL}）· \${LICENSE}\`;
`;
}

/* ── 把 ../../src/core/version 重定向到桩；其余 ../../src/core/* 一律指向开发侧真源 ── */
function coreResolver(stubPath) {
  return {
    name: 'core-resolver',
    setup(build) {
      build.onResolve({ filter: /^\.\.\/\.\.\/src\/core\// }, (args) => {
        const name = args.path.replace(/^\.\.\/\.\.\/src\/core\//, '');
        if (name === 'version') return { path: stubPath };
        const file = path.join(CORE, `${name}.ts`);
        if (!fs.existsSync(file)) throw new Error(`技术性模块不存在：src/core/${name}.ts（${args.importer} 引用）`);
        return { path: file };
      });
    },
  };
}

/**
 * 「脚本层」bundle：把 scripts/*.ts 打成可由 node 直跑的 .mjs。
 *
 * 为什么要有它：技能包里原本只有 .ts，使用者（或 AI 代跑）每次都得
 * `npx tsx scripts/cli.ts`——首次执行要从 npm 拉 tsx（**需要联网**），
 * 之后每次启动也要 0.5 s。而纯计算根本不需要 TypeScript 运行时。
 * 打成 .mjs 后包内可直接 `node scripts/cli.mjs ...`：零依赖、零联网、22 ms。
 *
 * 关键设计：**内核不内联**。
 * scripts/*.ts 通过 core-loader 用 createRequire 动态加载 `../lib/${name}.mjs`，
 * 那条路径是**模板字符串**（`../lib/${name}.mjs`），esbuild 静态分析时无法解析，
 * 因此天然留在运行时按 bundle 文件自身位置解析——落在 skill/scripts/ 时正好命中
 * skill/lib/*.mjs。内联反而会让包体积翻倍（lib 已是 minify 过的 930 KB）。
 */
async function bundleScript(esbuild, entry, outfile, isEntry) {
  await esbuild.build({
    entryPoints: [entry],
    outfile,
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node18',
    minify: true,
    keepNames: true,
    legalComments: 'none',
    /* __ENTRY__ 注入：告诉被内联的模块「本文件是不是入口」。
       version.ts 靠它决定要不要自动跑 main()——不注入就只能在运行时猜文件名，
       而 bundle 会把 version.ts 内联进 cli.mjs，文件名推断必然出错。 */
    define: { __ENTRY__: isEntry ? 'true' : 'false' },
    banner: {
      js:
        `#!/usr/bin/env node\n` +
        `// 由 skill/scripts/build-skill-bundles.mjs 自开发侧生成，随技能包分发；请勿手改。\n` +
        `// 零依赖直跑：node scripts/cli.mjs <计算器id> --参数=值\n`,
    },
  });
}

async function bundle(esbuild, entry, outfile, stubPath) {
  await esbuild.build({
    entryPoints: [entry],
    outfile,
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node18',
    /* 技能库导入接口对**解压后总大小**有 5 MiB 上限（5242880 B），
     * 未压缩的 bundle 占了大头（report.mjs 单文件 2.3 MB）。minify 后体积腰斩，
     * 给后续加计算器留余量；keepNames 保住类/函数名，避免依赖 Function.name 的逻辑被破坏。 */
    minify: true,
    keepNames: true,
    legalComments: 'none',
    banner: { js: `// 由 skill/scripts/build-skill-bundles.mjs 自开发侧生成，随技能包分发；请勿手改。` },
    plugins: [coreResolver(stubPath)],
  });
}

async function main() {
  if (!fs.existsSync(path.join(CORE, 'calculators', 'index.ts'))) {
    throw new Error(`开发侧核心源码不存在：${CORE}。本脚本只能在开发仓库内执行。`);
  }
  const esbuild = await loadEsbuild();
  const id = readIdentity();
  /* 中文产品名取 display_name 的「·」之前一段：name 现在是 ASCII 技术标识
     （legal-calculator-suite），不能再拿它当产品名，否则报告抬头会印出 slug。 */
  const productName = id.displayName.split('·')[0].trim() || id.name;

  fs.mkdirSync(OUT, { recursive: true });
  const stubPath = path.join(OUT, 'version.mjs');
  fs.writeFileSync(stubPath, versionStub(id, productName), 'utf-8');
  console.log(`  version.mjs    v${id.version}（自 SKILL.md 生成）`);

  /* calculators：注册表 + 默认值 + 检索。audit/smoke/cli 三处共用同一份，
     避免"审计过的实现"与"CLI 实际跑的实现"是两份代码 */
  const calcEntry = path.join(OUT, '.calculators.entry.ts');
  fs.writeFileSync(calcEntry, `export * from ${JSON.stringify(path.join(CORE, 'calculators', 'index.ts'))};\n`, 'utf-8');
  await bundle(esbuild, calcEntry, path.join(OUT, 'calculators.mjs'), stubPath);
  fs.rmSync(calcEntry);

  /* report：报告模型与多格式导出（报告类 CLI 与网页端共用一套排版） */
  const repEntry = path.join(OUT, '.report.entry.ts');
  fs.writeFileSync(repEntry, `export * from ${JSON.stringify(path.join(CORE, 'report.ts'))};\n`, 'utf-8');
  await bundle(esbuild, repEntry, path.join(OUT, 'report.mjs'), stubPath);
  fs.rmSync(repEntry);

  /* costSheet：一页 A4 诉讼成本测算单模板（CLI cost-sheet 子命令） */
  const csEntry = path.join(OUT, '.costSheet.entry.ts');
  fs.writeFileSync(csEntry, `export * from ${JSON.stringify(path.join(CORE, 'costSheet.ts'))};\n`, 'utf-8');
  await bundle(esbuild, csEntry, path.join(OUT, 'costSheet.mjs'), stubPath);
  fs.rmSync(csEntry);

  /* lawyerFee：省级律师费规则表。
     这块原先漏打了——check.ts 的律师费校验在**装包形态下一直是哑的**：
     core-loader 找 `../lib/lawyerFee.mjs` 找不到，抛「核心模块装载失败」，
     于是包内自检跑到第【6】组就崩。使用者拿到包后跑 check 只会看到一个
     与文档承诺不符的报错。补上这一份，lib/ 才真正覆盖 scripts/ 的全部依赖。 */
  const lfEntry = path.join(OUT, '.lawyerFee.entry.ts');
  fs.writeFileSync(lfEntry, `export * from ${JSON.stringify(path.join(CORE, 'lawyerFee.ts'))};\n`, 'utf-8');
  await bundle(esbuild, lfEntry, path.join(OUT, 'lawyerFee.mjs'), stubPath);
  fs.rmSync(lfEntry);

  /* ── 脚本层 bundle：让包内能 `node scripts/cli.mjs` 零依赖直跑 ──
     这五个是使用者与 AI 真正会执行的入口；源 .ts 一并保留（开发侧走 tsx，
     包内保留 .ts 是为了让「源码即真源」这件事在包里也看得见）。

     __ENTRY__ 的取值有讲究：只有「单独执行 version.mjs」时为 true——
     因为 version.ts 被内联进 cli.mjs / check.mjs 时，它只是被调用的工具模块，
     不该自动跑 main()（否则跑 cli.mjs 会先打印版本信息然后退出）。
     cli.mjs 本身不需要 __ENTRY__（cli.ts 没有入口自检逻辑，末尾直接 main()）。 */
  const SCRIPT_OUT = path.join(SKILL, 'scripts');
  for (const name of ['cli', 'version', 'check', 'smoke', 'audit']) {
    const src = path.join(SCRIPT_OUT, `${name}.ts`);
    if (!fs.existsSync(src)) throw new Error(`脚本源码不存在：${src}`);
    await bundleScript(esbuild, src, path.join(SCRIPT_OUT, `${name}.mjs`), name === 'version');
  }
  console.log(`  scripts/*.mjs  5 个零依赖入口（node scripts/cli.mjs …，无需 tsx、不联网）`);

  /* 产物自检：不得残留开发侧相对路径，否则装到别处又哑一次 */
  for (const f of ['calculators.mjs', 'report.mjs', 'costSheet.mjs', 'lawyerFee.mjs']) {
    const t = fs.readFileSync(path.join(OUT, f), 'utf-8');
    if (t.includes('../../src/core')) throw new Error(`${f} 仍残留 ../../src/core 引用，打包未自足`);
    const kb = (fs.statSync(path.join(OUT, f)).size / 1024).toFixed(1);
    console.log(`  ${f.padEnd(14)} ${kb} KB`);
  }
  console.log(`  → ${OUT}`);
}

main().catch((e) => {
  console.error(`✗ 打包失败：${e instanceof Error ? e.message : String(e)}`);
  process.exit(1);
});
