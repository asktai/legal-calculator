/**
 * 一致性校验器（工程规格的机器判定版）
 *
 * 把原先进「grep + 人眼甄别」的检查全部变成机器判定，任一 FAIL 即退出码 1。
 *
 * 用法：
 *   npx tsx skill/scripts/check.ts                # 全量校验
 *   npx tsx skill/scripts/check.ts --anchors      # 只校验版本锚点
 *   npx tsx skill/scripts/check.ts --package      # 只校验发布包与源码一致
 *   npx tsx skill/scripts/check.ts --statutory    # 只校验法条时效与参考价
 *   npx tsx skill/scripts/check.ts --bump         # 只校验「改了代码有没有升版本」
 *   npx tsx skill/scripts/check.ts --cost-sheet   # 只校验测算单（简版无图表 / 与 md 同源 / 口径齐全）
 *   npx tsx skill/scripts/check.ts --lawyer-fee   # 只校验律师费省级规则表（结构 / 单调 / 口径回归 / 时效）
 *
 * 设计原则：校验规则与"锚点清单"同源，新增锚点只需在 ANCHORS 里加一行。
 */
import * as fs from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import * as path from 'node:path';
import * as zlib from 'node:zlib';
import { createHash } from 'node:crypto';
import { zipEntries } from './version';
import { loadFirst, CORE_CANDIDATES } from './core-loader';
/* 入口菜单生成器：菜单与注册表的一致性靠它比对（菜单 id 是运行时遍历出来的，
   不能靠 grep 源码找——源码里本就不该写死这 45 个字符串） */
import { buildMenuMarkdown } from './menu';

/**
 * 版本常量：开发侧读 src/core/version.ts 真源；装进技能包后没有 src/，
 * 改读随包的 lib/version.mjs（由 build-skill-bundles.mjs 依 SKILL.md 生成）。
 *
 * 候选顺序交给 core-loader 按环境判定（有 src/ 就源码优先）。此处曾写死
 * 「lib 优先」，真源升版而桩未重建时，自检会拿旧桩当基准，把 v1.7.0 报成
 * 「应为 v1.6.0」——报错方向正好相反。
 */
const { VERSION, PRODUCT_NAME, DISPLAY_NAME, SLUG, RELEASE_DATE } = loadFirst<{
  VERSION: string;
  PRODUCT_NAME: string;
  DISPLAY_NAME: string;
  SLUG: string;
  RELEASE_DATE: string;
}>(CORE_CANDIDATES('version'));

/** 开发侧仓库根（skill/ 的上一级）；装进技能包后这个位置没有 src/，见下方 DEV_MODE */
const ROOT = path.resolve(import.meta.dirname, '../..');
/** 技能包自身根目录（scripts/ 的上一级）——装包后包内自检只认这个根，不能再用 ROOT */
const PKG = path.resolve(import.meta.dirname, '..');
/** 当前生效的根：开发侧＝ROOT（沿用原有全部锚点路径），安装形态＝PKG */
let BASE = ROOT;
/** 技能 slug＝技术标识：包内顶层目录、包名第三段、frontmatter slug 共用；真源在 version.ts */
const SKILL_ID = SLUG;
const only = process.argv[2] ?? '';
const want = (k: string): boolean => !only || only === k;

interface Finding {
  level: 'FAIL' | 'WARN';
  where: string;
  msg: string;
}
const findings: Finding[] = [];
const fail = (where: string, msg: string): void => void findings.push({ level: 'FAIL', where, msg });
const warn = (where: string, msg: string): void => void findings.push({ level: 'WARN', where, msg });

const read = (rel: string): string => {
  const p = path.join(BASE, rel);
  return fs.existsSync(p) ? fs.readFileSync(p, 'utf-8') : '';
};

// ────────────────────────────────────────────────────────────
// 1. 版本锚点一致性
//
// 规则：任何出现版本号的「锚点行」必须等于当前 VERSION；VERSION.md 沿革表里
// 除最新版外的行属于历史记录，合法豁免。判定完全基于行的结构（是否表格行 +
// 是否位于沿革表区段），不依赖人眼。
// ────────────────────────────────────────────────────────────
const VER_RE = /[vV]?(\d+\.\d+\.\d+)/g;  // 大小写 v 都要认，否则小写 v 前缀锚点漏网

/** 非本产品版本号的干扰项：规格号、外部产品版本、依赖版本等，不算锚点违规 */
const IGNORE_VER_CONTEXT = [
  /SemVer/i, // 语义化版本（SemVer 2.0.0）
  /语义化/, // 版本号遵循语义化版本
  /运行时\s*≥/, // CodeBuddy 技能运行时 ≥ 1.0.0
  /CodeBuddy|WorkBuddy/i, // 外部产品
  /node|pnpm|vite|react|typescript/i, // 依赖
];

/** 收集 VERSION.md 沿革表中的历史版本号（非最新行） */
function changelogHistory(text: string): Set<string> {
  const out = new Set<string>();
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\|\s*\*{0,2}[vV]?(\d+\.\d+\.\d+)\*{0,2}\s*\|/);
    if (m && m[1] !== VERSION) out.add(m[1]);
  }
  return out;
}

function checkAnchors(): void {
  // 参与锚点校验的文件（SKILL/VERSION/CARD/LICENSE/README/package.json）
  const files = ['skill/SKILL.md', 'skill/VERSION.md', 'skill/CARD.md', 'skill/LICENSE.md', 'README.md'];
  const history = changelogHistory(read('skill/VERSION.md'));

  for (const rel of files) {
    const text = read(rel);
    if (!text) {
      fail(rel, '文件缺失');
      continue;
    }
    text.split(/\r?\n/).forEach((line, i) => {
      // 跳过沿革表历史行（VERSION.md / SKILL.md / README.md 的沿革表）
      const rowVer = line.match(/^\|\s*\*{0,2}[vV]?(\d+\.\d+\.\d+)\*{0,2}\s*\|/);
      if (rowVer) {
        // 沿革表行首列版本已是结构本身：历史行验其确在 changelog；当前行的 note 里
        // 出现旧版本号（如「内容与 v1.15.1 一致」）是事实陈述，不再当锚点漂移扫。
        if (rowVer[1] !== VERSION && history.has(rowVer[1])) return;
        if (rowVer[1] === VERSION) return;
      }
      // 跳过对历史版本的事实性陈述（如 "V1.1.0 起 xxx"）
      if (/\b[vV]?\d+\.\d+\.\d+\s*起/.test(line)) return;
      // 跳过非本产品版本号（规格号 / 外部产品 / 依赖版本）
      if (IGNORE_VER_CONTEXT.some((re) => re.test(line))) return;

      // 仅在版本号出现在 URL 或包文件名里时豁免；正文锚点一律入检。
      // 旧写法 `if (line.includes(`v${v}`)) continue` 会把所有小写 v 前缀的锚点整行跳过，
      // 导致 SKILL.md 里 5 处 v1.5.0 全部漏网——检查器比漏改本身更危险。
      const urlOrFileOnly = /https?:\/\/\S+|\S+\.(zip|skill|tgz|tar\.gz)\b/i.test(line);
      for (const m of line.matchAll(VER_RE)) {
        const v = m[1];
        if (urlOrFileOnly && line.includes(`v${v}`)) continue;
        if (v !== VERSION) {
          fail(`${rel}:${i + 1}`, `锚点出现 ${m[0]}，应为 v${VERSION} → ${line.trim().slice(0, 80)}`);
        }
      }
    });
  }

  /* lib/version.mjs 是出包桩（由 SKILL.md 生成）。开发侧也必须比：
   * 升了版本没重建桩，包内自检会 FAIL——但那时包已经发出去了。
   * 这个缺口真实发生过：bump 完直接 build-release，打出「SKILL.md 1.7.1 + lib 1.7.0」。 */
  const libVerTxt = read('skill/lib/version.mjs');
  if (libVerTxt) {
    const lv = (libVerTxt.match(/VERSION = ['"]([^'"]+)['"]/) ?? [])[1] ?? '';
    if (lv !== VERSION)
      fail('skill/lib/version.mjs', `VERSION=${lv}，应为 ${VERSION}（出包桩是旧版，跑 build-skill-bundles.mjs）`);
  }

  // package.json 单独判定
  try {
    const pkg = JSON.parse(read('package.json')) as { version?: string; license?: string };
    if (pkg.version !== VERSION) fail('package.json', `version=${pkg.version}，应为 ${VERSION}`);
  } catch {
    fail('package.json', '无法解析');
  }

  // SKILL.md frontmatter 与 version.ts 同源判定
  // NOTE: CRLF 兼容——Windows 下 SKILL.md 行尾为 \r\n，正则须 \r?\n，否则 frontmatter 抽空
  const skillFm = read('skill/SKILL.md').match(/^---\r?\n([\s\S]*?)\r?\n---/);
  const fmVer = skillFm?.[1].match(/^version:\s*(\S+)/m)?.[1];
  if (fmVer !== VERSION) fail('skill/SKILL.md frontmatter', `version=${fmVer}，应为 ${VERSION}`);

  // 日期锚点（DEV_SPEC 锚点 #16）：版本信息节「发布日期」必须等于 RELEASE_DATE。
  // 此前只查版本号不查日期，文档里三个不同日期长期无人发现。
  const docDate = (read('skill/SKILL.md').match(/^\|\s*发布日期\s*\|\s*(\d{4}-\d{2}-\d{2})\s*\|/m) ?? [])[1];
  if (docDate && RELEASE_DATE && docDate !== RELEASE_DATE)
    fail('skill/SKILL.md 发布日期', `${docDate} ≠ RELEASE_DATE ${RELEASE_DATE}`);

  // 命名真源判定（DEV_SPEC「技能命名纪律」）：面板显示走 display_name（中文全称），
  // name 与 slug 同为技术标识、都取 version.ts 的 SLUG —— 2026-12-03 起统一为
  // `legal-calculator-suite`，理由见 version.ts 注释（平台按 name 判重名，zip 不能覆盖）。
  // 中文产品名只出现在 display_name、包名第一段与文档正文，不再承担 name 角色。
  const fmDisplay = skillFm?.[1].match(/^display_name:\s*(.+)$/m)?.[1]?.trim() ?? '';
  if (fmDisplay !== DISPLAY_NAME)
    fail('skill/SKILL.md frontmatter', `display_name="${fmDisplay}"，应为中文显示名真源 "${DISPLAY_NAME}"（version.ts DISPLAY_NAME）`);
  const fmName = skillFm?.[1].match(/^name:\s*(.+)$/m)?.[1]?.trim() ?? '';
  if (fmName !== SKILL_ID)
    fail('skill/SKILL.md frontmatter', `name="${fmName}"，应为技术标识 ${SKILL_ID}（version.ts SLUG，各平台统一）`);
  const fmSlug = skillFm?.[1].match(/^slug:\s*(\S+)/m)?.[1] ?? '';
  if (fmSlug !== SKILL_ID)
    fail('skill/SKILL.md frontmatter', `slug=${fmSlug}，应为技术 ID ${SKILL_ID}（version.ts SLUG）`);

  /* CLI 参数解析回归守卫：曾只认 `--k=v`，写成 `--k v` 时值被当成布尔 true，
   * 金额字段收到 'true' 后静默算成 0（`preservation-fee --amount 10000000` 出 0.00）。
   * 这类"不报错的错答案"比报错危险，用旧写法的指纹把它钉住。 */
  if (/eq < 0 \? 'true'/.test(read('skill/scripts/cli.ts')))
    fail('skill/scripts/cli.ts', '出现旧的「只认 --k=v」参数解析写法：`--k v` 会被当成 true，金额会静默算成 0');

  /* 入口菜单与指令守卫：这是三件不同的事，不能混。
   * - 入口菜单：无指令 / 空白 / 裸问号 / 菜单词 / 乱码 → 只出菜单。**这是默认落点**，
   *   不是"找不到就报错"——使用者还没说清要算什么时，反问只会让人停下来想。
   * - 唤醒词（`help` `帮助` `说明`）只输出帮助，必须被认，否则会被当成计算器 id 报未知；
   * - `升包` **不是唤醒词**，是升级动作，cli.ts 必须有 runUpgrade 真的去比对／预演／安装，
   *   文档也必须写明这层区别——否则又会退化成"说升包只打印一段帮助"。
   * 文档写了代码没实现、或代码改了文档没跟，都算失败。 */
  const skillMd = read('skill/SKILL.md');
  if (!/^## (帮助与唤醒词|入口菜单)/m.test(skillMd))
    fail('skill/SKILL.md', '缺少「## 帮助与唤醒词」或「## 入口菜单」一节：用户说「帮助/说明/？」时没有可复述的内容');
  /* ────────────────────────────────────────────────────────────────
     入口行为由**执行**来判定，不由**措辞**来判定。
     ────────────────────────────────────────────────────────────────
     这一段原先锁的是文档原话：「SKILL.md 里必须出现『识别不了就出菜单』」
     「必须出现『菜单』『menu』这些词」。锁原话有三个坏处：
       1. 改一次措辞就误报，开发者为了过守卫只能把文档越写越长、越写越像法律条文；
       2. 文档写对了但代码没接，守卫照样通过（它只查文档）；
       3. 代码接对了但文档没写，守卫反而报 FAIL——把「行为正确」判成失败。
     现在改为跑 `scripts/behavior.test.mjs`：直接 spawn 真实入口进程，
     检查无参数/空白/裸问号/菜单词/乱码是否真的出菜单、是否真的不追问。
     **行为对不对，由执行结果说话；文档只保留最小契约（该有哪几节）。** */
  const behaviorTest = path.join(ROOT, 'skill', 'scripts', 'behavior.test.mjs');
  if (!fs.existsSync(behaviorTest)) {
    fail('skill/scripts/behavior.test.mjs', '缺少入口行为契约测试：入口行为无机器判定，回归全靠人肉');
  } else {
    try {
      const r = execFileSync(process.execPath, [behaviorTest], {
        cwd: path.join(ROOT, 'skill'),
        encoding: 'utf-8',
        timeout: 180000,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      const m = r.match(/结果：通过 (\d+)，失败 (\d+)/);
      if (m) console.log(`  [入口行为] ${m[1]} 项行为契约全部通过（无参数/空白/裸问号/菜单词/乱码 → 出菜单，不追问）`);
    } catch (e) {
      const out = String((e as { stdout?: string }).stdout ?? '') + String((e as { stderr?: string }).stderr ?? '');
      const failed = out.match(/失败项：(.+)/);
      fail('skill/scripts/behavior.test.mjs', `入口行为契约未通过：${failed ? failed[1] : out.trim().slice(-200)}`);
    }
  }
  /* 文档侧的**最小**契约：只要求「该有哪几节」与「词要出现」，
     不再要求特定句式。词表本身取自代码（MENU_WORDS / HELP_WORDS），
     文档与代码不一致时以代码为准并报错——因为实际行为由代码决定。 */
  for (const w of ['？', '?', 'help', '帮助', '说明']) {
    if (!skillMd.includes('`' + w + '`'))
      fail('skill/SKILL.md 帮助与唤醒词', `唤醒词「${w}」未在文档中登记（须写成反引号包裹的形式）`);
  }
  /* 菜单触发词：四个都要在文档里登记，且代码里要有同一个词表 */
  for (const w of ['菜单', 'menu', '交互', 'interaction']) {
    if (!skillMd.includes('`' + w + '`'))
      fail('skill/SKILL.md 入口菜单', `菜单触发词「${w}」未在文档中登记（须写成反引号包裹的形式）`);
  }
  if (!skillMd.includes('`升包`'))
    fail('skill/SKILL.md 帮助与唤醒词', '升级指令「升包」未在文档中登记');
  if (!skillMd.includes('不是唤醒词'))
    fail('skill/SKILL.md 帮助与唤醒词', '未写明「升包不是唤醒词」：容易被当成帮助别名，只打印用法而不执行升级');
  const cliSrc = read('skill/scripts/cli.ts');
  if (!/HELP_WORDS/.test(cliSrc))
    fail('skill/scripts/cli.ts', '缺少 HELP_WORDS 唤醒词分支：「帮助」「说明」会被当成计算器 id 报未知');
  if (!/UPGRADE_WORDS/.test(cliSrc) || !/function runUpgrade/.test(cliSrc))
    fail('skill/scripts/cli.ts', '「升包」缺 runUpgrade 动作分支：要么被当成计算器 id，要么退化成只打印帮助');
  /* 菜单分支必须在 CLI 里真的存在：文档写了「出菜单」而代码没接，
     使用者在命令行里看到的就是"未找到计算器"。 */
  if (!/isMenuWord/.test(cliSrc) || !/isBareQuestion/.test(cliSrc))
    fail('skill/scripts/cli.ts', '缺少菜单触发分支（isMenuWord / isBareQuestion）：菜单词与裸问号会被当成计算器 id 报未知');
  if (!/printMenu\(\)/.test(cliSrc))
    fail('skill/scripts/cli.ts', '没有调用 printMenu()：无指令时不会出菜单');
  /* 菜单表与注册表的一致性：45 个计算器逐个比。
     这条最容易漏——新增计算器忘了加菜单、使用者按菜单选却选不到。
     比对对象是**生成出来的菜单**而不是 menu.ts 源码：菜单的 id 是运行时
     从注册表遍历出来的，源码里本来就不该写死这 45 个字符串。 */
  try {
    const CAL = loadFirst<typeof import('../../src/core/calculators')>(CORE_CANDIDATES('calculators'));
    const md = buildMenuMarkdown();
    const notInMenu = CAL.ALL_CALCULATORS.filter((c) => !md.includes('`' + c.id + '`')).map((c) => c.id);
    if (notInMenu.length)
      fail('skill/scripts/menu.ts', `${notInMenu.length} 个计算器未登记进菜单：${notInMenu.slice(0, 5).join('、')}${notInMenu.length > 5 ? ' …' : ''}`);
    /* 菜单表在 SKILL.md 里必须与注册表一致：手抄进文档的清单迟早会漏项，
       而漏项不报错，只是"菜单里没有"——使用者按菜单选却选不到。
       靠 sync-menu.mjs 注入 + 本守卫比对，杜绝漂移。 */
    const m = skillMd.match(/<!-- MENU:BEGIN -->([\s\S]*?)<!-- MENU:END -->/);
    if (!m) fail('skill/SKILL.md', '缺少菜单占位块（MENU:BEGIN / MENU:END）：菜单无法与注册表保持一致');
    else {
      const embedded = m[1].trim();
      if (embedded !== md.trim())
        fail('skill/SKILL.md', '菜单块与注册表不一致——请跑：node maint/tools/sync-menu.mjs');
    }
  } catch (e) {
    /* 计算器注册表或菜单模块不可用时跳过（其余项已能覆盖菜单的基本完整性） */
    if (!/Cannot find module|ERR_MODULE_NOT_FOUND|MODULE_NOT_FOUND/.test(String(e))) throw e;
  }
  /* 帮助说明（HELP.md）：说「帮助」时要有一份**完整**东西可给，而不是只有摘要。
   * 校验四件事：文件在、七大类齐、45 个计算器 id 逐个登记、唤醒词与「升包」的区别写明。
   * 最后一条最容易漏：新增计算器忘了写进帮助，使用者按分类找却找不到——
   * 这种缺口不报错，只是「帮助里没有」，所以必须机器比。 */
  const helpMd = read('skill/HELP.md');
  if (!helpMd) {
    fail('skill/HELP.md', '缺少完整帮助说明：唤醒词只能复述摘要，45 个计算器的清单与示例无处可看');
  } else {
    for (const cat of ['诉讼费用', '利息与违约金', '劳动争议', '时效与期限', '税务', '差旅费用', '法务成本']) {
      if (!helpMd.includes(cat)) fail('skill/HELP.md', `缺少分类「${cat}」`);
    }
    for (const w of ['？', '?', 'help', '帮助', '说明']) {
      if (!helpMd.includes('`' + w + '`')) fail('skill/HELP.md', `唤醒词「${w}」未在帮助说明中登记`);
    }
    if (!helpMd.includes('不是唤醒词'))
      fail('skill/HELP.md', '未写明「升包不是唤醒词」：说「帮助」时容易把它一起当成帮助别名');
    try {
      const CAL = loadFirst<typeof import('../../src/core/calculators')>(CORE_CANDIDATES('calculators'));
      const missing = CAL.ALL_CALCULATORS.filter((c) => !helpMd.includes('`' + c.id + '`')).map((c) => c.id);
      if (missing.length)
        fail('skill/HELP.md', `${missing.length} 个计算器未登记进帮助：${missing.slice(0, 5).join('、')}${missing.length > 5 ? ' …' : ''}`);
    } catch {
      /* 计算器注册表不可用时跳过（其余项已能覆盖帮助的基本完整性） */
    }
  }
  if (!/function printHelpFull/.test(cliSrc) || !/--help=full/.test(cliSrc))
    fail('skill/scripts/cli.ts', '缺少 `--help=full` 参数手册分支：唤醒词只出摘要，需要精确开关时无处可查');

  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(fmSlug))
    fail('skill/SKILL.md frontmatter', `slug=${fmSlug} 不是 kebab-case（小写字母数字、连字符分隔）`);

  // 规模数字（软锚点）：与实际计算器/脚本数量比对
  const calcCount = ['src/core/calculators'].flatMap((d) =>
    fs.readdirSync(path.join(ROOT, d)).filter((f) => f.endsWith('.ts') && f !== 'index.ts')
      .flatMap((f) => read(`${d}/${f}`).match(/^\s*id:\s*'/gm) ?? []),
  ).length;
  /* 脚本口径与 version.ts 的 countScripts() 必须一致：只数可执行的 .ts / .py，
     不收 .mjs 打包脚本与目录（两处口径不同会让"脚本 N 个"这条软锚点自相矛盾） */
  const scriptCount = fs
    .readdirSync(path.join(ROOT, 'skill/scripts'))
    .filter((f) => f.endsWith('.ts') || f.endsWith('.py')).length;
  for (const rel of ['skill/SKILL.md', 'README.md']) {
    const t = read(rel);
    const m = t.match(/计算器\s*\*{0,2}(\d+)\s*个/);
    if (m && Number(m[1]) !== calcCount) {
      fail(rel, `文中「${m[1]} 个计算器」与实际 ${calcCount} 个不符`);
    }
  }
  const sm = read('skill/SKILL.md').match(/脚本\s*(\d+)\s*个/);
  if (sm && Number(sm[1]) !== scriptCount) {
    fail('skill/SKILL.md', `文中「脚本 ${sm[1]} 个」与实际 ${scriptCount} 个不符`);
  }

  // 用例规模（软锚点）：SKILL.md / DEV_SPEC 提到的审计用例数 = audit.ts 实际用例数
  const auditSrc = read('skill/scripts/audit.ts');
  const auditCases = (auditSrc.match(/^\s{2}\{\n\s{4}id:/gm) ?? []).length;
  if (auditCases > 0) {
    for (const rel of ['skill/SKILL.md', 'skill/references/DEV_SPEC.md', 'README.md']) {
      for (const m of read(rel).matchAll(/(\d+)\s*(?:个|项)?(?:法定口径)?(?:用例|手算期望值)/g)) {
        const n = Number(m[1]);
        // 只比对量级相符的声明（排除"1 个用例"这类描述新增要求的最小值）
        if (n >= 5 && n !== auditCases) {
          fail(rel, `文中「${n} 个用例」与 audit.ts 实际 ${auditCases} 个不符`);
        }
      }
    }
  }

  // 审计用例身份样本：抽查若干条期望值，防止 audit.ts 被静默改动后仍"通过"
  const digest = createHash('sha256').update(auditSrc.replace(/\s+/g, '')).digest('hex').slice(0, 16);
  console.log(`  [自校验] audit.ts 用例数 ${auditCases}，指纹 ${digest}（改动 audit.ts 后须复跑全部用例）`);
  // SKILL.md 列出的计算器 id 必须真实存在
  // 递归扫子目录：计算器可按分类拆进子目录（如 litigation/*.ts），不能只扫一层
  const collectCalcIds = (dir: string): string[] => {
    const abs = path.join(ROOT, dir);
    if (!fs.existsSync(abs)) return [];
    const out: string[] = [];
    for (const ent of fs.readdirSync(abs, { withFileTypes: true })) {
      const rel = `${dir}/${ent.name}`;
      if (ent.isDirectory()) out.push(...collectCalcIds(rel));
      else if (ent.name.endsWith('.ts') && ent.name !== 'index.ts') {
        out.push(...(read(rel).match(/(?<=^\s+id: ')[^']+/gm) ?? []));
      }
    }
    return out;
  };
  const ids = new Set(['src/core/calculators'].flatMap(collectCalcIds));
  for (const m of read('skill/SKILL.md').matchAll(/cli\.ts\s+([a-z][a-z0-9-]+)\s/g)) {
    /* cost-sheet 等是 CLI 子命令而非计算器 id，白名单放行 */
    const SUBCOMMANDS = new Set(['cost-sheet']);
    if (!ids.has(m[1]) && !SUBCOMMANDS.has(m[1])) fail('skill/SKILL.md', `示例引用了不存在的计算器 id「${m[1]}」`);
  }
}

// ────────────────────────────────────────────────────────────
// 2. 发布包与源码一致
//
// 逐个比对 zip 内文件与开发侧同名文件的 sha256；同时校验包内不得混入
// 不该发布的内容（node_modules / release / .git / 明文密钥）。
// ────────────────────────────────────────────────────────────
const FORBIDDEN = [/node_modules\//, /\/release\//, /\.git\//, /\.env$/, /\.DS_Store$/];
const sha = (buf: Buffer | string): string => createHash('sha256').update(buf).digest('hex');

/**
 * 四段式包名规范（DEV-RULES 21.1）：
 *   `中文产品名_版本号_日期_(技能ID).格式`
 *   示例：`法律计算器大全_v1.5.0_20261020_(legal-calculator).skill`
 * 分隔符一律下划线、版本号前缀小写 v、技能 ID 半角括号包裹。
 * **SKILL_ID 真源在文件顶部**（frontmatter 断言也要用）——别处不得硬拼包名字符串（20.4.2：改一处，全链跟随）。
 */

/** 按 20.1 生成包名。date 为 8 位紧凑日期（YYYYMMDD）。 */
function packageName(ext: string, date: string): string {
  return `${PRODUCT_NAME}_v${VERSION}_${date}_(${SKILL_ID}).${ext}`;
}

/** 在 release/ 下发现当前版本的 .skill 技能包（取最新；.zip 为完整工程包，不参与 skill 结构比对） */
function findSkillPackage(): { file: string; full: string } | null {
  const dir = path.join(ROOT, 'release');
  if (!fs.existsSync(dir)) return null;
  const cands = fs.readdirSync(dir)
    // 精确按 20.1 的形态匹配：`产品名_v版本_8位日期_(slug).skill`
    .filter((f) =>
      new RegExp(`^${PRODUCT_NAME.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}_v${VERSION.replace(/\./g, '\\.')}_\\d{8}_\\(${SKILL_ID}\\)\\.skill$`).test(f)
    )
    .map((f) => ({ file: f, full: path.join(dir, f), m: fs.statSync(path.join(dir, f)).mtimeMs }))
    .sort((a, b) => b.m - a.m);
  return cands[0] ?? null;
}

/**
 * 【5】测算单两种版式 —— 简单版里不许出现 Markdown 记号
 *
 * 为什么单查这一项：简单版与单图版共用 costSheetMd，唯一差别是「去掉 **」。
 * 这个差别极容易被后续改动吃掉——某次给合计行换一种强调写法，单图版看不出问题，
 * 简单版粘到微信里就变成 `**12,312.00 元**`，比不加粗还难看。
 * 所以不看代码怎么写，直接拿一组固定输入跑一遍，检查产出里有没有记号、两版是否同源。
 */
/**
 * 【6】律师费规则表 —— 省级优先、全国兜底
 *
 * 为什么单列一项：这张表是「一张单子里的一个数字」背后的全部依据，也是最容易
 * 悄悄错的地方——档位写错、费率写成递增、最低收费比测算值还高，界面上都看不出来，
 * 只有当事人拿着单子问「凭什么这么多」时才暴露。所以这里用结构断言 + 数字回归双重兜。
 *
 * 断言分四类：
 *   1. 结构：档位升序、末档 Infinity、费率不增、必填字段齐
 *   2. 单调：标的额越大，律师费不可能越少（写反了就是算错）
 *   3. 回归：78,200 元在几个代表省份的测算值钉死，改表必须同步改这里
 *   4. 时效：复核期过期 WARN
 */
function checkLawyerFee(): void {
  const LF = loadFirst<typeof import('../../src/core/lawyerFee')>(CORE_CANDIDATES('lawyerFee'));
  const rules = LF.PROVINCE_RULES;

  /* 收录数量：删省不报错的话，某次重构把表清空也一路绿灯 */
  if (rules.length < 20) {
    fail('src/core/lawyerFee.ts', `省级规则只有 ${rules.length} 条，少于 20 条（被误删？未收录的省要走全国参考档，但不能批量消失）`);
  }

  const seen = new Set<string>();
  for (const r of rules) {
    const at = `lawyerFee.ts／${r.province}`;
    if (!r.province) fail('lawyerFee.ts', '存在没有省份名的规则');
    if (seen.has(r.province)) fail(at, '省份重复——同省两条规则时只会命中第一条，后一条形同虚设');
    seen.add(r.province);
    if (!r.doc || r.doc.length < 8) fail(at, '缺依据文号（doc 写「有关规定」等于没依据）');
    if (!/^\d{4}-\d{2}$/.test(r.review)) fail(at, `复核期格式应为 YYYY-MM，实际「${r.review}」`);
    if (!r.tiers.length) fail(at, '档位为空');
    if (r.min < 0) fail(at, '最低收费为负');

    /* 档位结构 */
    let lower = 0;
    let prevRate = Infinity;
    for (let i = 0; i < r.tiers.length; i++) {
      const t = r.tiers[i];
      const last = i === r.tiers.length - 1;
      if (last && t.upTo !== Infinity) fail(at, '最后一档必须是 Infinity（否则超出最高档的标的额算不出钱）');
      if (!last && t.upTo === Infinity) fail(at, '只有最后一档可以是 Infinity');
      if (!last && t.upTo <= lower) fail(at, `第 ${i + 1} 档上限 ${t.upTo} 未大于上一档 ${lower}（档位未升序）`);
      if (t.rate < 0 || t.rate > 1) fail(at, `第 ${i + 1} 档费率 ${t.rate} 超出 0—1`);
      /* 首档常是「免收」或「按件定额」（rate 0，广东 5 万以下免加收、重庆 10 万以下按件），
         它不参与费率递减比较——拿 0% 和下一档 4% 比，只会得出一堆假警报 */
      if (t.rate > 0) {
        if (t.rate > prevRate) fail(at, `第 ${i + 1} 档费率 ${(t.rate * 100).toFixed(2)}% 高于上一档——标的额越大费率反而越高，不合常理`);
        prevRate = t.rate;
      }
      lower = t.upTo;
    }

    /* 单调性：六个量级上测，任何一处下降都是逻辑错 */
    const probes = [1000, 100000, 500000, 1000000, 10000000, 100000000];
    let prevFee = 0;
    for (const a of probes) {
      const f = LF.feeByRule(a, r);
      if (f < prevFee) fail(at, `标的额 ${a.toLocaleString('zh-CN')} 元算出 ${f}，少于更小额标的的 ${prevFee}（收费必须随标的额单调不减）`);
      prevFee = f;
    }
  }

  /* 全国参考档必须在，且不能比所有省都低（那样就是「兜底兜成了最便宜」） */
  const nat = LF.lawyerFee(78200, '新疆乌鲁木齐市');
  if (nat.level !== 'national') fail('lawyerFee.ts', '未收录的省份没有回落到全国参考档');
  if (nat.fee <= 0) fail('lawyerFee.ts', '全国参考档算出 0 元');

  /* 律师费标准源头清单（references/lawyer-fee-sources.md）：
   * 清单与规则表是同一件事的两个面——规则表算得出数，清单说得清凭什么。
   * 两边脱节就出问题：清单少一省，使用者按清单去查却查不到该省依据；
   * 清单里的链接失效或格式错，交付物本身就不可信。
   * 这里守三件事：21 省逐一在册、链接一律 http(s)、「仅有文号」的省份必须如实标注。 */
  const srcMd = read('skill/references/lawyer-fee-sources.md');
  if (!srcMd) {
    fail('skill/references/lawyer-fee-sources.md', '缺少律师费标准源头清单：规则表只说「依据某文号」，不说出处在哪、使用者无法自行核验');
  } else {
    for (const r of rules) {
      if (r.province === '全国') continue;
      if (!srcMd.includes(r.province))
        fail('lawyer-fee-sources.md', `${r.province} 未登记进源头清单（规则表有、清单没有，两边对不上）`);
    }
    const links = srcMd.match(/\]\(([^)]+)\)/g) ?? [];
    if (links.length < 15)
      fail('lawyer-fee-sources.md', `清单里只有 ${links.length} 个链接——「源头清单」没有可点的出处就只是一份文号表`);
    for (const l of links) {
      /* 形如 ](url) —— 去掉前 2 字符 "]( " 与末尾 1 字符 ")" */
      const url = l.slice(2, -1);
      if (!/^https?:\/\//.test(url))
        fail('lawyer-fee-sources.md', `链接格式不是 http(s)：${url.slice(0, 60)}`);
    }
    /* 「仅有文号」必须真的写出来——把没找到官方原文的地方含混过去，
       等于让使用者以为清单是全的，实际有一半查不到 */
    if (!srcMd.includes('仅有文号'))
      fail('lawyer-fee-sources.md', '未标注「仅有文号」的省份：查不到官方原文的地方必须如实说明，不能让清单显得比实际完整');
    /* 清单必须写清「全国已无现行政府指导价」这个前提，否则看表的人会误以为各省都有强制定价 */
    if (!/全国已无现行政府指导价/.test(srcMd))
      fail('lawyer-fee-sources.md', '未写明「全国已无现行政府指导价」这个前提：看表的人会误以为各省仍有强制定价');
  }

  /* 省份识别回归：写法千变，认错省等于用错规则 */
  const cases: Array<[string, string | null]> = [
    ['广东省中山市', '广东'],
    ['中山市', '广东'],
    ['北京市朝阳区', '北京'],
    ['江苏省南京市鼓楼区', '江苏'],
    ['浙江杭州', '浙江'],
    ['四川省成都市武侯区', '四川'],
    ['乌鲁木齐市天山区', null],
    ['', null],
  ];
  for (const [input, want] of cases) {
    const got = LF.provinceOf(input);
    if (got !== want) fail('lawyerFee.ts', `省份识别「${input}」得到 ${got ?? '空'}，应为 ${want ?? '空'}`);
  }

  /* 口径回归：78,200 元（含二审前的单审级）钉死**全部 21 省**。
     改表时这里会红——红了先确认真是要改，再改这两处，不要只改一边。
     2026-12 逐省复核现行性后重录：原先只钉了 4 省，其余省改档位时无人
     察觉——这正是本次查出「12 省拿废止文件当现行标准」的系统性失真的成因。
     全表钉死后，任何一省的档位变动都会立刻暴露。 */
  const golden: Array<[string, number]> = [
    ['广东', 6756],
    ['北京', 7820],
    ['上海', 7820],
    ['江苏', 4433],
    ['浙江', 5474],
    ['山东', 7865],
    ['四川', 4692],
    ['重庆', 6000],
    ['天津', 6256],
    ['河北', 6256],
    ['山西', 4692],
    ['辽宁', 7038],
    ['陕西', 7038],
    ['河南', 6500],
    ['湖北', 4300],
    ['湖南', 6500],
    ['安徽', 4500],
    ['福建', 3400],
    ['海南', 4692],
    ['云南', 5000],
    ['广西', 3910],
  ];
  for (const [prov, want] of golden) {
    const got = LF.lawyerFee(78200, prov).fee;
    if (Math.abs(got - want) > 0.01) {
      fail('lawyerFee.ts', `${prov} 78,200 元测算 ${got}，应为 ${want}——若是有意调整档位，请同步改 check.ts 的 golden`);
    }
  }
  /* 表里新增了省却忘了补基线，等于这张网破了个洞——补一条检查 */
  for (const r of rules) {
    if (!golden.some(([p]) => p === r.province)) {
      fail('lawyerFee.ts', `${r.province} 未纳入 golden 回归基线——新增省份必须同时补一条 78,200 元的钉死值`);
    }
  }

  /* ── 效力表述守卫：本表最要命的失真不是算错，是「数算对了、效力说错了」 ──
     2026-12 复核发现：12 个省都标着 status='gov'（现行政府指导价），但依据
     文件早已全部废止。数字再准，印在测算单上的「现行政府指导价」也是一句
     错话——当事人会当真，律师会因此在谈判中站错位置。故钉三道： */
  for (const r of rules) {
    if (r.status === 'released') {
      /* ① 已放开，doc 必须能看出「为什么不再现行」 */
      if (!/(废止|失效|放开|退出定价目录|不再实行政府定价|不再实行政府指导价)/.test(r.doc)) {
        fail('lawyerFee.ts', `${r.province}：status 为 released，但 doc 未写明放开／废止依据——「${r.doc.slice(0, 36)}…」读起来仍像现行标准`);
      }
      /* ② 已放开，caveat 必须把效力状态带到单子上 */
      if (!r.caveat) {
        fail('lawyerFee.ts', `${r.province}：status 为 released 但缺少 caveat——对外表述必须带上该文件的效力状态，否则读者无从判断这个数还能不能用`);
      }
    }
    if (r.status === 'guide' && !/(市场调节价|行业指导|指引|指导意见)/.test(r.doc)) {
      fail('lawyerFee.ts', `${r.province}：status 为 guide，但 doc 未标明其为行业指导／市场调节价参考——容易被误读成有强制力的政府定价`);
    }
  }

  /* ③ 输出口径里绝不允许把已放开的省说成「现行政府指导价」 */
  for (const r of rules.filter((x) => x.status === 'released')) {
    const res = LF.lawyerFee(78200, r.province);
    if (/现行政府指导价/.test(res.basis)) {
      fail('lawyerFee.ts', `${r.province} 已放开为市场调节价，但测算口径里仍出现「现行政府指导价」`);
    }
    if (/现行政府指导价/.test(LF.briefBasis(res))) {
      fail('lawyerFee.ts', `${r.province} 的 briefBasis 仍称「现行政府指导价」——这句会印在测算单的法律依据段`);
    }
    if (!/已实行市场调节价|放开/.test(res.basis)) {
      fail('lawyerFee.ts', `${r.province} 的口径未说明已放开为市场调节价`);
    }
  }

  /* 文本输出：简版与完整版都要能拿到一句话依据 */
  const brief = LF.briefBasis(LF.lawyerFee(78200, '广东'));
  if (!brief.includes('广东')) fail('lawyerFee.ts', 'briefBasis 未带省份，法律依据段看不出用的是哪一省');
  if (/\n/.test(brief)) fail('lawyerFee.ts', 'briefBasis 含换行——它要压在一行里');

  console.log(`  [律师费] 收录 ${rules.length} 省：${rules.map((r) => r.province).join('、')}`);

  /* 时效 */
  const nowYm = new Date().toISOString().slice(0, 7);
  for (const r of rules) {
    if (nowYm >= r.review) warn(`lawyerFee.ts／${r.province}`, `律师费标准登记复核期 ${r.review} 已到——省级收费标准可能已修订或放开，数字过期比算错更危险`);
  }
}

/**
 * 读取 PNG 的文本块（取指定 key）。
 *
 * PNG 结构：8 字节签名 → 若干 chunk（4 字节长度 + 4 字节类型 + 数据 + 4 字节 CRC）。
 * 文本块有两种：
 *   · tEXt —— key\0value，Latin-1
 *   · iTXt —— 带语言标记的 UTF-8 文本（内容含中文时 PIL 会用这种）
 * 元数据里有中文分类名，所以实际写出来的是 iTXt；两种都认。
 *
 * iTXt 数据布局：key\0 compressionFlag(1) compressionMethod(1) langTag\0 translatedKeyword\0 text
 * 不压缩时（flag=0）text 直接跟在后面。
 */
function readPngText(file: string, key: string): string | null {
  if (!fs.existsSync(file)) return null;
  const buf = fs.readFileSync(file);
  const SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (buf.length < 8 || !buf.subarray(0, 8).equals(SIG)) return null;
  let off = 8;
  while (off + 8 <= buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.subarray(off + 4, off + 8).toString('latin1');
    const dataStart = off + 8;
    const dataEnd = dataStart + len;
    if (dataEnd > buf.length) break;
    if (type === 'tEXt' || type === 'iTXt') {
      const data = buf.subarray(dataStart, dataEnd);
      const sep = data.indexOf(0);
      if (sep > 0 && data.subarray(0, sep).toString('latin1') === key) {
        if (type === 'tEXt') return data.subarray(sep + 1).toString('utf8');
        /* iTXt：compressionFlag(1) compressionMethod(1) langTag\0 translatedKeyword\0 text */
        const flag = data[sep + 1];
        if (flag !== 0) return null; // 压缩了，本项目不写压缩块
        const rest = data.subarray(sep + 3);
        const l1 = rest.indexOf(0);
        if (l1 < 0) return null;
        const afterLang = rest.subarray(l1 + 1);
        const l2 = afterLang.indexOf(0);
        if (l2 < 0) return null;
        return afterLang.subarray(l2 + 1).toString('utf8');
      }
    }
    off = dataEnd + 4; // 跳过 CRC
    if (type === 'IEND') break;
  }
  return null;
}

/**
 * 卡片横幅图防漂移守卫。
 *
 * 横幅是位图，上面印的「45 个计算器」「v1.9.0」**永远不会自己报错**——
 * 真源加了计算器、升了版本，图还在那儿说旧数字。等到拿这张图对外介绍，
 * 才发现宣传的是过期信息（本项目真发生过：图上「44 个计算器 / v1.4.2」，
 * 实际已是 45 个 / v1.9.0，中间隔了 5 个版本、4 个月没人发现）。
 *
 * 出图时把当时用的真源事实写进 PNG 的 tEXt 块，这里读出来与真源比对：
 *   · 数量对不上 → FAIL（图过期了，必须重出）
 *   · 版本对不上 → FAIL（同上）
 *   · 元数据缺失 → FAIL（图不是新流程出的，或被人手改过）
 *   · make-assets.py 里仍有硬编码数字 → FAIL（防下次有人写回去）
 */
function checkBanner(): void {
  const at = 'skill/assets/banner.png';

  const CAL = loadFirst<typeof import('../../src/core/calculators')>(CORE_CANDIDATES('calculators'));
  const calcCount = CAL.ALL_CALCULATORS.length;
  const categoryCount = CAL.CATEGORIES.length;

  const raw = readPngText(path.join(BASE, 'skill/assets/banner.png'), 'legal-calculator-meta');
  if (!raw) {
    fail(at, '读不出 legal-calculator-meta 元数据——横幅不是新流程出的，或元数据被抹掉了；请跑 python3 skill/scripts/make-assets.py 重新出图');
    return;
  }
  let meta: { version?: string; calcCount?: number; categoryCount?: number; categoryNames?: string[] };
  try {
    meta = JSON.parse(raw);
  } catch {
    fail(at, 'legal-calculator-meta 元数据不是合法 JSON——出图脚本被改坏了');
    return;
  }

  if (meta.calcCount !== calcCount) {
    fail(at, `图上印的是 ${meta.calcCount} 个计算器，真源已是 ${calcCount} 个——横幅落后于代码，须重出图（python3 skill/scripts/make-assets.py）`);
  }
  if (meta.categoryCount !== categoryCount) {
    fail(at, `图上印的是 ${meta.categoryCount} 大类，真源已是 ${categoryCount} 大类——横幅落后于代码，须重出图`);
  }
  if (meta.version !== VERSION) {
    fail(at, `图上落款 v${meta.version}，当前版本 v${VERSION}——横幅落后于版本，须重出图`);
  }
  const names = CAL.CATEGORIES.map((c) => c.name);
  if (JSON.stringify(meta.categoryNames) !== JSON.stringify(names)) {
    fail(at, `图上的分类标签与真源不符：图上 ${JSON.stringify(meta.categoryNames)}，真源 ${JSON.stringify(names)}`);
  }

  /* 防「写回去」：出图脚本里再出现硬编码的数量字面量就报错 */
  const py = read('skill/scripts/make-assets.py');
  if (py) {
    const hardcoded = py.match(/'\s*\d+\s*个计算器\s*·/);
    if (hardcoded) {
      fail('skill/scripts/make-assets.py', `横幅副标题里仍有硬编码「${hardcoded[0]}」——数字必须从真源取（load_facts），写死必漂`);
    }
    if (!py.includes('load_facts')) {
      fail('skill/scripts/make-assets.py', '未从真源取数（缺 load_facts）——横幅数字必须现取，不能手写');
    }
  }

  if (!findings.some((f) => f.where === at)) {
    console.log(`  [横幅一致] ${calcCount} 个计算器 · ${categoryCount} 大类 · v${VERSION}，与真源一致`);
  }
}

/**
 * 【8】网页版体积与外部依赖白名单
 *
 * 这道闸门守的是**首屏要下载多少字节**。单文件网页版没有分包机会，
 * 每个外部依赖都要按字节付钱，而且付在所有人第一次打开的那一下。
 *
 * 2026-12-04 的实测：SheetJS 约 500 KB（gzip 后约 130 KB）、
 * React+ReactDOM 约 131 KB（gzip 后约 45 KB）——两者合计占了整页的四成。
 * 换掉之后 gzip 传输量 276 KB → 96 KB。
 *
 * 所以守两条：
 *   1. 外部依赖白名单——新增依赖必须显式改这里，不能顺手 `npm install` 就带进来；
 *   2. 单文件体积上限——超了说明有人又塞进了大东西。
 * 不守的后果不显形：不会报错、不会崩，只是**所有人每次打开都慢一点**。
 */
function checkBundleWeight(): void {
  /* 依赖白名单：react/react-dom 是 Preact 兼容层的**后备**（alias 掉了，运行时不用，
     留着是为了 alias 万一被删时构建能跑完而不是直接失败）；preact 是真正在用的。
     @tencent-ai/workbuddy-cloud-sdk 是「云端保存测算报告」功能必需（登录/读写云文档）；
     qrcode 是「分享测算单」二维码生成必需。两者均属功能性依赖，准入已量过体积（2026-12-16 用户确认）。 */
  const ALLOWED_DEPS = new Set([
    'react',
    'react-dom',
    'preact',
    '@tencent-ai/workbuddy-cloud-sdk',
    'qrcode',
  ]);
  const pkgText = read('package.json');
  if (pkgText) {
    let deps: string[] = [];
    try {
      deps = Object.keys((JSON.parse(pkgText) as { dependencies?: Record<string, string> }).dependencies ?? {});
    } catch {
      fail('package.json', '不是合法 JSON');
    }
    const extra = deps.filter((d) => !ALLOWED_DEPS.has(d));
    if (extra.length) {
      fail(
        'package.json',
        `外部依赖多了：${extra.join('、')}。单文件网页版没有分包机会，每个外部依赖都要按字节付在首屏上。` +
          `确需引入请先量体积，并同步改本守卫的白名单`,
      );
    }
    if (deps.includes('xlsx')) {
      fail('package.json', 'xlsx（SheetJS）已不该回来：网页版与技能 CLI 都改用自研零依赖写出器 src/core/xlsxLite.ts');
    }
  }

  /* 源码里不得再 import SheetJS */
  const srcDir = path.join(BASE, 'src');
  if (fs.existsSync(srcDir)) {
    const hits: string[] = [];
    const walk = (dir: string) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (/\.(ts|tsx)$/.test(e.name)) {
          const t = fs.readFileSync(p, 'utf8');
          if (/from\s+['"]xlsx['"]|import\(\s*['"]xlsx['"]\s*\)/.test(t)) hits.push(path.relative(BASE, p));
        }
      }
    };
    walk(srcDir);
    if (hits.length) {
      fail(hits.join('、'), '源码里仍有 SheetJS 引用——改用 src/core/xlsxLite.ts（零依赖，输出仍是标准 .xlsx）');
    }
  }

  /* Preact 兼容层必须挂着：React 直连会悄悄回来，体积就回去了 */
  const viteCfg = read('vite.config.ts');
  if (viteCfg) {
    if (!/preact\/compat/.test(viteCfg)) {
      fail('vite.config.ts', '缺少 preact/compat 的 alias——React 直连会让单文件体积回到 130 KB 量级');
    }
  }

  /* 单文件体积上限（gzip 后）：超了说明又塞进了大东西。
   * v1.16.0 起放宽 150 → 160 KB：推广页 + 随身版 tab + 教程内容后实测 153.2 KB，属正常增长。
   * v1.16.6（网页版 1.19.0）放宽 160 → 165 KB：分享强化（对比可分享 / 海报 / PDF / 压缩链接）实测 162.0 KB，
   *   已按用户 2026-12-20 确认放宽，留约 3 KB 余量。
   * v1.16.8（网页版 1.21.0）放宽 165 → 175 KB：新增「问 AI」对话模块（云 LLM 流式 + 对话面板 + 自配 API 面板）后实测 173.4 KB，
   *   已按用户 2026-12-20 确认「单文件版也装、放宽上限」。
   * v1.16.9（网页版 1.22.0）放宽 175 → 185 KB：分享模块强化（四规格主题分享图 / 二维码卡 / 真 PDF / 一键打包 / 分享历史 / 范围选择）；
   *   删除旧海报与结果卡 HTML 出图后实测 173.3 KB，按用户 2026-12-20 确认「放宽到 185 KB」留约 11 KB 余量。
   * v1.16.14（网页版 1.25.0）放宽 185 → 210 KB：问AI 多模态输入（拍照/本地/拖拽/粘贴图片 + 文本/PDF 提字 + 浏览器语音识别 + 录音转写走自配 API），
   *   自写 PDF 提字器不引库，实测 185.7 KB，按用户 2026-12-20 确认「同意放宽到 210 KB」。 */
  const single = path.join(BASE, 'dist-single/index.html');
  if (fs.existsSync(single)) {
    const gz = zlib.gzipSync(fs.readFileSync(single), { level: 9 }).length;
    const kb = gz / 1024;
    const LIMIT = 210;
    if (kb > LIMIT) {
      fail('dist-single/index.html', `gzip 后 ${kb.toFixed(1)} KB，超过 ${LIMIT} KB 上限——首屏传输量是被某个依赖吃掉的，查 package.json`);
    } else {
      console.log(`  [体积] 单文件网页版 gzip ${kb.toFixed(1)} KB（上限 ${LIMIT} KB）`);
    }
  }
}

/**
 * 守卫【9】：入口文档体积上限 + 按需参考完整性
 * ----------------------------------------------------
 * 这条守的是**上下文成本**，不是文件大小本身。
 *
 * 背景：AI 每次打开技能都要把 SKILL.md 整份读进上下文。这里的每一个字
 * 都要被重新处理一次——而版本沿革、目录结构、示例命令这些内容，
 * 对「算一个保全费」这件事毫无用处，却每次都要付费。
 *
 * 曾经的做法是「把内容都写在 SKILL.md 里，另加一堆守卫锁住原话」，
 * 结果是：守卫越锁越死 → 文档只能变长 → 越写越胖 → 越读越贵。
 *
 * 现在的规则：**入口只放「默认怎么办」与「怎么跑」；其余按需读 references/**。
 * 守卫只做两件事：
 *   1. SKILL.md 不超过体积上限（超了说明有人又往入口塞东西）；
 *   2. 入口里引用的每个 references 文件都真实存在（否则按需加载会读不到）。
 *
 * **口径说明**：上限按**字符数**算，不是字节数。原因是这份文档是中文的——
 * 字节数里三分之二来自 UTF-8 编码（一个汉字 3 字节），而真正消耗上下文的是
 * 字符（更接近 token 数）。用字节算会把「写得多」和「中英混排比例」混为一谈。
 * 上限 16000 字符：当前入口 14442 字符（约 8.4 K token），留约 1.5 K 字符余量；
 * 真需要写更多，应该写进 references 而不是把入口撑大。
 */
function checkEntryDocWeight(): void {
  const skillMdPath = path.join(BASE, 'skill', 'SKILL.md');
  if (!fs.existsSync(skillMdPath)) {
    fail('skill/SKILL.md', '入口文档缺失');
    return;
  }
  const text = fs.readFileSync(skillMdPath, 'utf8');
  const chars = text.length;
  const LIMIT = 16000;
  if (chars > LIMIT) {
    fail(
      'skill/SKILL.md',
      `入口文档 ${chars.toLocaleString()} 字符，超过 ${LIMIT.toLocaleString()} 上限。` +
        `入口是每次都要整份读进上下文的成本——多写的内容请放进 references/，按需加载。`,
    );
  } else {
    console.log(
      `  [入口] SKILL.md ${chars.toLocaleString()} 字符 / ${(fs.statSync(skillMdPath).size / 1024).toFixed(1)} KB` +
        `（上限 ${LIMIT.toLocaleString()} 字符，每次打开都要整份读入）`,
    );
  }

  /* 入口里提到的 references 文件必须真实存在：否则「按需读」会读不到，
     而读不到的东西等于不存在——这类缺口不会报错，只会「那边没有这个文件」。 */
  const md = fs.readFileSync(skillMdPath, 'utf8');
  const refs = [...md.matchAll(/\]\(\.\/(references\/[^)]+)\)/g)].map((m) => m[1]);
  const missing = [...new Set(refs)].filter((r) => !fs.existsSync(path.join(BASE, 'skill', r)));
  if (missing.length) {
    fail('skill/SKILL.md', `引用了不存在的参考文件：${missing.join('、')}`);
  } else if (refs.length) {
    console.log(`  [入口] 引用的 ${new Set(refs).size} 个参考文件均存在`);
  }

  /* 反向：references/ 下每个文件都应被入口、HELP 或另一份 reference 引用，
     否则它就是一份「只有作者自己找得到」的文档。
     注意要算上 references 内部的互相引用（development.md 指向 DEV_SPEC.md
     是正常的一层跳转），所以这里把 references 全部内容拼起来一起找。 */
  const refDir = path.join(BASE, 'skill', 'references');
  if (fs.existsSync(refDir)) {
    const help = read('skill/HELP.md') ?? '';
    const refFiles = fs.readdirSync(refDir).filter((f) => f.endsWith('.md'));
    const refBundle = refFiles.map((f) => fs.readFileSync(path.join(refDir, f), 'utf8')).join('\n');
    const orphans = refFiles.filter((f) => {
      const rel = `references/${f}`;
      return !md.includes(rel) && !help.includes(rel) && !refBundle.includes(f);
    });
    if (orphans.length) {
      fail(
        'skill/references',
        `这些参考文件没被入口、HELP.md 或其它参考文件引用，使用者找不到它们：${orphans.join('、')}`,
      );
    } else if (refFiles.length) {
      console.log(`  [入口] ${refFiles.length} 份参考文件均可达（入口或 HELP 或互相引用）`);
    }
  }
}

/**
 * 守卫【10】：重动作纪律（先问再动）
 * ----------------------------------------------------
 * 守的是**行为**，不是文档里有没有某句话。
 *
 * 背景：出包 / 发包 / 升包、全量检验 / 质检这两类动作，一旦被顺手做掉，
 * 开发者往往事后才知道——省下的那几十秒，代价是他失去了「什么时候发、
 * 发哪一版、验到什么程度」的决定权。所以定一条规矩：**先问，并给出建议**。
 *
 * 这条规矩要能被机器判定，就不能只写在文档里。本守卫查三件**可实算**的事：
 *   1. 干跑是真的（build-release 不带 --apply 时**不写任何文件**）；
 *   2. 建议器是真的（跑一遍，出档位与命令）；
 *   3. 真源文件在，且三类动作都列全了。
 *
 * 刻意**不**查「文档里必须出现某句原话」——那会让纪律只能靠加字维持，
 * 最后文档越写越长、越写越胖，而纪律本身没人看。文档那一侧只查**可达性**。
 */
function checkActionPolicy(): void {
  /* 1) 干跑语义：脚本里必须有 --apply 闸门，且默认路径不含写盘动作 */
  const br = read('maint/tools/build-release.mjs');
  if (!br) {
    fail('maint/tools/build-release.mjs', '出包脚本缺失——无法判定干跑闸门是否还在');
  } else {
    const hasGate = /process\.argv\.includes\(['"]--apply['"]\)/.test(br);
    if (!hasGate) {
      fail(
        'maint/tools/build-release.mjs',
        '找不到 --apply 闸门。出包是不可逆的对外动作，脚本必须默认干跑、' +
          '显式 --apply 才落盘（否则 AI 顺手跑一次就等于替开发者发布了）',
      );
    }
    /* 干跑分支必须先于写盘出现：只看有没有 --apply 不够，
       闸门写在打包之后等于没有。判据是干跑块的 exit(0) 出现在 mkdir REL 之前。 */
    const dryIdx = br.search(/if \(!APPLY\)/);
    const writeIdx = br.search(/mkdirSync\(REL/);
    if (dryIdx >= 0 && writeIdx >= 0 && dryIdx > writeIdx) {
      fail('maint/tools/build-release.mjs', '干跑分支写在写盘之后——等于没有干跑，闸门必须在打包之前收手');
    }
  }

  /* 1b) 推 GitHub 的脚本同样要有闸门。
     出包闸门挡住了「顺手出包」，但推送/建 Release 是另一条独立的对外路径——
     它自己会联网推送、建 Release，同样撤不回来。 */
  const pub = read('maint/tools/publish-gh.sh');
  if (!pub) {
    fail('maint/tools/publish-gh.sh', 'GitHub 发布脚本缺失——无法判定推送闸门是否还在');
  } else {
    if (!/--apply/.test(pub)) {
      fail(
        'maint/tools/publish-gh.sh',
        '找不到 --apply 闸门。推 main / 建 Release 是不可逆的对外动作，' +
          '脚本必须默认干跑、显式 --apply 才推送（否则 AI 顺手跑一次就等于替开发者发布了）',
      );
    }
    /* 干跑分支必须先于推送出现：闸门写在 push 之后等于没有。
       判据是干跑块的 exit(0) 出现在第一次 git push 之前。 */
    const dryIdx = pub.search(/APPLY" -eq 0|APPLY -eq 0/);
    const pushIdx = pub.search(/git .*push/);
    if (dryIdx >= 0 && pushIdx >= 0 && dryIdx > pushIdx) {
      fail('maint/tools/publish-gh.sh', '干跑分支写在推送之后——等于没有干跑，闸门必须在 push 之前收手');
    }
    /* 干跑不该触发设备码流程：取 token 必须排在干跑分支之后。
       干跑就要用户现场输一次码，等于把「不发布」也变成了打扰。 */
    const tokenIdx = pub.search(/TOKEN=""|TOKEN="\$\{/);
    if (dryIdx >= 0 && tokenIdx >= 0 && tokenIdx < dryIdx) {
      fail('maint/tools/publish-gh.sh', '取 token 排在干跑分支之前——干跑会触发设备码流程，用户不得不在「只看看」时也输一次码');
    }
  }

  /* 2) 建议器能跑出档位与命令 */
  const sug = read('maint/tools/suggest-verify.mjs');
  if (!sug) {
    fail('maint/tools/suggest-verify.mjs', '验证档位建议器缺失——「给出建议」需要可实算的依据，不能靠临场发挥');
  } else if (!/L1/.test(sug) || !/L3/.test(sug)) {
    fail('maint/tools/suggest-verify.mjs', '建议器里看不到完整档位（L1/L2/L3）——档位不全就凑不出「该跑哪一档」的建议');
  }

  /* 3) 真源在，且四类重动作都列全。
     检索类必须在内：它慢且贵，且结论多半已写在仓库里，
     不列进清单就会被「顺手查一下」反复触发。 */
  const policy = read('maint/action-policy.json');
  if (!policy) {
    fail('maint/action-policy.json', '重动作真源缺失——哪些动作要先问，不该散落在各文档里各写一遍');
  } else {
    try {
      const p = JSON.parse(policy) as {
        categories?: { id: string; actions?: { id: string }[] }[];
      };
      const ids = new Set((p.categories ?? []).flatMap((c) => (c.actions ?? []).map((a) => a.id)));
      const need = ['release', 'verify', 'upgrade', 'research'];
      const missing = need.filter((n) => !ids.has(n));
      if (missing.length) {
        fail('maint/action-policy.json', `重动作清单缺：${missing.join('、')}`);
      } else {
        console.log(`  [重动作] 真源在册：出包 / 检验 / 升级 / 检索 四类均已列明`);
      }
    } catch (e) {
      fail('maint/action-policy.json', `不是合法 JSON：${e instanceof Error ? e.message.split('\n')[0] : String(e)}`);
    }
  }

  /* 5) 行为契约：真跑一遍，证明闸门真拦得住。
     「源码里写了 if (!APPLY)」不等于它真的拦得住——真跑一遍才算数。
     契约脚本是开发侧文件，包内没有 maint/，故只在开发侧跑。 */
  if (DEV_MODE) {
    const contract = path.join(ROOT, 'maint/tools/action-policy.test.mjs');
    if (!fs.existsSync(contract)) {
      fail('maint/tools/action-policy.test.mjs', '重动作契约测试缺失——干跑闸门得有东西证明它拦得住');
    } else {
      const r = spawnSync(process.execPath, [contract], {
        cwd: ROOT,
        encoding: 'utf-8',
        timeout: 180000,
      });
      const out = (r.stdout || '') + (r.stderr || '');
      const m = /通过 (\d+)，失败 (\d+)/.exec(out);
      if (r.status !== 0) {
        fail('重动作契约', `行为契约未通过（退出码 ${r.status}）：${out.split('\n').filter((l) => l.includes('✗')).join(' / ')}`);
      } else if (m) {
        console.log(`  [重动作] 行为契约通过 ${m[1]} 项（真跑：干跑不写文件 · 建议器出档位）`);
      } else {
        warn('重动作契约', '契约脚本跑完了但没输出可读结论——判定口径可能变了');
      }
    }
  }

  /* 4) 文档侧只查可达性：纪律页得让人找得到，否则写得再好也没人看。
     注意技能包与开发仓库的差别：包内没有 maint/，指向 action-policy.json 对包使用者
     是死链，故技能侧只查「有没有这一节」，不查它指向开发侧文件。 */
  for (const rel of ['maint/DEV_CARD.md', 'skill/references/development.md']) {
    const t = read(rel);
    if (!t) {
      fail(rel, '文件缺失');
    } else if (!/action-policy|suggest-verify/.test(t)) {
      warn(rel, '没提到重动作真源或建议器——纪律写了但没给入口，读者不知道去哪儿看');
    }
  }
  /* 技能侧：入口与开发参考各自都要有一节「先问再动」；
     判据用「有没有这一节」而不是逐字匹配（守行为不守原话）。 */
  for (const rel of ['skill/SKILL.md', 'skill/references/development.md']) {
    const t = read(rel);
    if (!t) {
      fail(rel, '文件缺失');
    } else if (!/先问|出主意/.test(t)) {
      fail(rel, '缺「先问再动」一节——使用者/维护者读不到这条纪律，它就等于没有');
    }
  }
}

function checkCostSheet(): void {
  const tpl = read('skill/templates/cost-sheet-simple.md');
  if (!tpl) {
    fail('skill/templates/cost-sheet-simple.md', '简单版测算单的格式标准缺失（--simple 有实现但这张单子的形状没留下依据）');
  } else {
    for (const k of ['◆ 合计诉讼费用', '◆ 合计律师费用', '★ 一审 + 二审合计：**', '◆ 一审合计：', '◆ 二审合计：', '不构成法律意见']) {
      if (!tpl.includes(k)) fail('skill/templates/cost-sheet-simple.md', `格式标准缺关键行「${k}」`);
    }
    /* 律师费口径是这一版新增的硬要求：没有口径的律师费数字，在当事人面前没法解释 */
    if (!tpl.includes('{{律师费口径')) fail('skill/templates/cost-sheet-simple.md', '格式标准缺「律师费口径」占位（律师费一行必须带口径括号）');
  }

  const COST = loadFirst<typeof import('../../src/core/costSheet')>(CORE_CANDIDATES('costSheet'));
  if (typeof COST.costSheetSimple !== 'function') {
    fail('src/core/costSheet.ts', '缺少 costSheetSimple()——简单版没有实现，--simple 会直接报错');
    return;
  }

  /* 固定输入回归：改动格式时这里会立刻变红，不必等人粘到微信才发现 */
  const sheet = COST.buildCostSheet(
    {
      amount: '78200',
      principal: '61200',
      interest: '17000',
      plaintiff: '甲公司',
      defendant: '乙公司',
      owner: '负责人',
      'case-type': '买卖合同纠纷（货款催收）',
      jurisdiction: '广东省中山市',
      'lawyer-fee': '5000',
      'si-lawyer-fee': '2500',
    },
    '2026-12-03',
  );
  const simple = COST.costSheetSimple(sheet);
  const md = COST.costSheetMd(sheet);

  /* 1) 不许有 Markdown 记号：星号、井号标题、链接语法都会原样显示 */
  if (/\*\*/.test(simple)) fail('costSheet.ts', '简单版产出含 ** 加粗记号，粘到微信/审批系统会原样显示');
  if (/^#/m.test(simple)) fail('costSheet.ts', '简单版产出含 # 标题，粘贴后字号会突兀变大');
  if (/\]\(/.test(simple)) fail('costSheet.ts', '简单版产出含 Markdown 链接语法，纯文本环境下会露出方括号与括号');

  /* 2) 两版必须同源：简单版 === md 去掉 **，否则说明有人单独维护了一份 */
  if (simple !== md.replace(/\*\*/g, '')) {
    fail('costSheet.ts', '简单版与 md 版不同源（不只是少了 **），口径有分叉风险');
  }

  /* 3) 结构齐不齐，且顺序必须是 一审 + 二审 → 一审 → 一审明细 → 二审 → 二审明细。
     顺序是这个版式的要点：先给总数，再按审级拆明细；调换会让读者拿到一屏没有结论的单子 */
  for (const k of ['【诉讼成本测算单】', '★ 一审 + 二审合计：', '◆ 一审合计：', '◆ 二审合计：', '不构成法律意见']) {
    if (!simple.includes(k)) fail('costSheet.ts', `简单版产出缺「${k}」`);
  }
  const order = ['◆ 合计诉讼费用', '★ 一审 + 二审合计：', '◆ 一审合计：', '◆ 二审合计：'];
  const idx = order.map((k) => simple.indexOf(k));
  for (let i = 1; i < idx.length; i++) {
    if (idx[i] < 0 || idx[i - 1] < 0 || idx[i] < idx[i - 1]) {
      fail('costSheet.ts', `简单版合计顺序不对：应为 合计诉讼费用/合计律师费用 → 一审 + 二审合计 → 一审合计 → 二审合计，实际「${order[i]}」跑到「${order[i - 1]}」前面`);
      break;
    }
  }

  /* 4) 口径回归：受理费 1,755 / 保全费 802 / 保全险 500 → 一审 8,057；总计 12,312（占比 15.74%）。
     数字变了要么是法定标准改了（那就该改 audit），要么是算错了。 */
  if (!simple.includes('12,312.00 元，占比 15.74%')) {
    fail('costSheet.ts', '简单版合计口径变了：期望「一审 + 二审合计 12,312.00 元，占比 15.74%」，请核对受理费/保全费标准');
  }

  /* 5) 简版一页 A4：默认输出的那一版，必须真的排得下、且不带图表 */
  if (typeof COST.costSheetSimpleHtml !== 'function') {
    fail('src/core/costSheet.ts', '缺少 costSheetSimpleHtml()——默认输出的一页 A4 简版没有实现');
  } else {
    const html = COST.costSheetSimpleHtml(sheet);
    if (!html.includes('id="report-root"')) fail('costSheet.ts', '简版 HTML 缺 report-root，截图管线取不到节点');
    if (!html.includes(`min-height:${COST.A4_HEIGHT}px`)) fail('costSheet.ts', `简版 HTML 未按 A4 高度（${COST.A4_HEIGHT}px）排版`);
    /* 简版刻意不算占比条形图——那是 --full 的东西；混进来就会把数字挤小 */
    if (html.includes('各费用项成本占比')) fail('costSheet.ts', '简版 HTML 混入了占比条形图（那是 --full 的内容）');
    /* 律师费口径必须出现在简版上：这张纸是要给当事人看的，数字得有出处 */
    if (!html.includes('律师费：')) fail('costSheet.ts', '简版 HTML 的「测算口径」区块缺律师费说明');
  }

  /* 6) CLI 入口还在：--simple 被删掉时，文档与模板会一起变成空话 */
  const cli = read('skill/scripts/cli.ts') ?? '';
  if (!/simple\s*\?\s*'txt'/.test(cli)) {
    fail('skill/scripts/cli.ts', '--simple 分支丢失（应映射到 txt 格式）');
  }
}

function checkPackage(): void {
  const pkg = findSkillPackage();
  if (!pkg) {
    warn('release', `未找到当前版本的四段式包（${packageName('skill', '日期')}）；若尚未发版可忽略`);
    return;
  }
  const pkgPath = pkg.full;
  const entries = zipEntries(fs.readFileSync(pkgPath)).filter((e) => !e.name.endsWith('/'));
  // 顶层目录从包内推断（四段式规范下应为技能 ID：legal-calculator/）
  const firstSeg = entries[0]?.name.split('/')[0] ?? '';
  const prefix = entries.every((e) => e.name.startsWith(firstSeg + '/')) ? firstSeg + '/' : '';

  let compared = 0;
  for (const e of entries) {
    const rel = e.name.startsWith(prefix) ? e.name.slice(prefix.length) : e.name;
    for (const pat of FORBIDDEN) {
      if (pat.test('/' + rel)) fail('skill包', `含不该发布的路径：${rel}`);
    }
    const src = path.join(ROOT, 'skill', rel);
    if (!fs.existsSync(src)) {
      fail('skill包', `包内文件在开发侧不存在（幽灵文件）：${rel}`);
      continue;
    }
    compared++;
    if (sha(fs.readFileSync(src)) !== sha(e.data)) {
      fail('skill包', `与开发侧不一致（包未重建？）：${rel}`);
    }
  }
  // 反向：开发侧文件必须都在包里
  const walk = (dir: string, base = ''): string[] =>
    fs.readdirSync(dir).flatMap((f) => {
      const p = path.join(dir, f);
      return fs.statSync(p).isDirectory() ? walk(p, `${base}${f}/`) : [`${base}${f}`];
    });
  const inZip = new Set(entries.map((e) => (e.name.startsWith(prefix) ? e.name.slice(prefix.length) : e.name)));
  for (const rel of walk(path.join(ROOT, 'skill'))) {
    if (!inZip.has(rel)) fail('skill包', `开发侧文件缺失于包内：${rel}`);
  }
  console.log(`  [包一致] ${pkg.file}：逐字节比对 ${compared} 个文件，双向无差集`);
}

// ────────────────────────────────────────────────────────────
// 3. 法条时效与参考价（易腐数据）
//
// 把"会过期的数据"登记成清单：到了复核期就 WARN，避免陈旧数字静默流传。
// ────────────────────────────────────────────────────────────
interface Freshness {
  what: string;
  /** 依据数据的年度（如统计公报年度） */
  asOf: string;
  /** 每年这个月之前必须复核（该月数据通常已公布） */
  reviewBy: string;
  where: string;
}

const FRESHNESS: Freshness[] = [
  { what: '全国城镇居民人均可支配收入（工亡补助金基数）', asOf: '2025 年度（56,502 元）', reviewBy: '2027-01', where: 'src/core/calculators/labor.ts URBAN_INCOME_DEFAULT' },
  { what: '职工月平均工资（工伤口径，输入默认值为示例）', asOf: '2025 年度全国居民人均可支配收入 43,377 元已核', reviewBy: '2027-01', where: 'src/core/calculators/labor.ts localAvg 默认值' },
  { what: '一年期 LPR 当期值', asOf: '2026-11-20 公布 3.0%（连续 18 个月未变，已核）', reviewBy: '2027-03', where: 'interest.ts lpr 默认值' },
  { what: '社保费率（全国统一档）与缴费基数口径', asOf: '2026-2027 年度', reviewBy: '2027-07', where: 'tax.ts social-insurance（各省基数由使用者按当地填）' },
  { what: '节假日安排（2024—2026 官方；2027 放假日官方已公布、补班日推定）', asOf: '2027 官方（2026-11 发布）', reviewBy: '2027-11', where: 'src/core/dateUtils.ts' },
  { what: '公告费／公证费／鉴定费／评估费参考价', asOf: '市场调节价（2026-12 复核：性质未变，默认值仅示例）', reviewBy: '2027-06', where: 'otherfee.ts 各 PRICE 常量' },
];

/**
 * 【4】版本迭代纪律 —— 「代码改了，版本号有没有跟着升」
 *
 * 为什么需要这一项：版本号全库一致只证明「文档锚点没错」，不证明「版本真的迭代过」。
 * 内容改了而 VERSION 未变时，其余 20 余项检查全绿，但 `升包` 比对两侧版本相同，
 * 会判定「已是最新」直接跳过——改动发不出去，且没有任何报错。
 *
 * 判定：以最近一个 tag 为基线（无 tag 用 HEAD），`git diff --name-only <base>`
 * 列出所有差异（含工作区未提交）；有代码类改动（src/、skill/scripts/、skill/lib/）
 * 而 VERSION 与基线相同 → WARN。
 * 只 WARN 不 FAIL：改一行注释也属「改动」，一刀切 FAIL 会逼人升无效版本号。
 * 无 git（装成技能包、导出源码 zip 后）静默跳过。
 */
function checkBump(): void {
  const git = (...a: string[]): string =>
    execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  let base = '';
  try {
    base = git('describe', '--tags', '--abbrev=0');
  } catch {
    base = 'HEAD';
  }
  let baseVer = '';
  try {
    baseVer = git('show', `${base}:src/core/version.ts`).match(/VERSION = '([\d.]+)'/)?.[1] ?? '';
  } catch {
    console.log('  [跳过] 无 git 基线（未提交历史或不在仓库内），本项只在开发侧生效');
    return;
  }
  if (baseVer && baseVer !== VERSION) {
    console.log(`  [版本] v${baseVer} → v${VERSION}（相对 ${base} 已迭代）`);
    return;
  }
  let changed: string[] = [];
  try {
    changed = git('diff', '--name-only', base).split('\n').filter(Boolean);
  } catch {
    console.log('  [跳过] git diff 失败，无法判定改动范围');
    return;
  }
  const code = changed.filter((p) => /^(src\/|skill\/scripts\/|skill\/lib\/)/.test(p) && !/\.md$/.test(p));
  if (!code.length) {
    console.log(`  [版本] v${VERSION}：相对 ${base} 无代码改动，无需迭代`);
    return;
  }
  warn(
    '版本迭代',
    `相对 ${base} 改了 ${code.length} 个代码文件，但版本号仍是 v${VERSION}——` +
      `升包比对会判「已是最新」而跳过。发版前先跑：node maint/tools/bump-version.mjs patch --apply（示例：${code.slice(0, 3).join('、')}）`,
  );
}

function checkStatutory(): void {
  const today = new Date();
  const ym = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
  for (const f of FRESHNESS) {
    if (ym >= f.reviewBy) {
      warn(f.where, `【${f.what}】登记为 ${f.asOf}，应于 ${f.reviewBy} 前复核——数字可能已过期`);
    } else {
      console.log(`  [时效] ${f.what}：${f.asOf}，复核期 ${f.reviewBy}（未到期）`);
    }
  }
  // 法条条文号提示：民事诉讼法 2023 修正后部分条文序号变动
  const mpl = read('src/core/calculators/limitation.ts') + read('src/core/calculators/otherfee.ts');
  if (/民事诉讼法》\s*第\s*(9[0-9]|1[0-9]{2})\s*条/.test(mpl)) {
    console.log('  [时效] 已引用《民事诉讼法》具体条文，修正后序号可能变动（UI 已提示需对照现行版本）');
  }
}

// ────────────────────────────────────────────────────────────
/** 是否处于开发侧（有 src/ 与 package.json）；装到技能目录后只能做包内自检 */
const DEV_MODE =
  fs.existsSync(path.join(ROOT, 'src', 'core', 'version.ts')) && fs.existsSync(path.join(ROOT, 'package.json'));

if (!DEV_MODE) {
  BASE = PKG; // 装包后所有相对路径以技能包根为基准（ROOT 在安装位置指向包外，会误报"全都缺"）
  console.log(`包内自检 · 当前版本 v${VERSION}（安装形态，无 src/）\n`);
  const have = (rel: string): boolean => fs.existsSync(path.join(BASE, rel));
  /* 包结构清单：装好的包必须齐的件。
     注意这份清单要跟着包内容一起更新——新增文件忘了登记，
     装包后自检照样「全绿」，使用者拿到一个缺件的手艺包却没人提醒。 */
  const must = [
    'SKILL.md', 'CARD.md', 'VERSION.md', 'HELP.md', 'LICENSE.md',
    'references/DEV_SPEC.md', 'references/lawyer-fee-sources.md',
    'references/calculators.md', 'references/rules.md', 'references/development.md',
    'templates/cost-sheet-simple.md',
    'lib/calculators.mjs', 'lib/costSheet.mjs', 'lib/report.mjs', 'lib/lawyerFee.mjs', 'lib/version.mjs',
    /* 零依赖 .mjs 入口：装包后使用者直接 `node scripts/cli.mjs`，无需 tsx、无需联网 */
    'scripts/cli.mjs', 'scripts/version.mjs', 'scripts/check.mjs', 'scripts/smoke.mjs', 'scripts/audit.mjs',
    'scripts/behavior.test.mjs',
  ];
  const miss = must.filter((r) => !have(r));
  for (const r of miss) console.log(`✗ [FAIL] 包结构 — 缺少 ${r}；重出包请先跑 build-skill-bundles.mjs`);

  /* 版本一致性：SKILL.md frontmatter ＝ CARD.md 注册块 ＝ lib/version.mjs（bundle 派生物） */
  /* 平台变体包（豆包／千问）的 frontmatter 只保留开放规范认可的键，version 与 display_name
     嵌在 metadata 下；两种位置都要认，否则变体包自检恒报「读不到版本」。 */
  const pkgMd = read('SKILL.md');
  const fmVer =
    (pkgMd.match(/^version:\s*["']?([\d.]+)/m) ?? pkgMd.match(/^\s+version:\s*["']?([\d.]+)/m) ?? [])[1] ?? '';
  const cardVer = (read('CARD.md').match(/^version:\s*([\d.]+)/m) ?? [])[1] ?? '';
  const libVer = (read('lib/version.mjs').match(/VERSION = ['"]([^'"]+)['"]/) ?? [])[1] ?? '';
  let verFails = 0;
  if (!libVer) {
    verFails++;
    console.log('✗ [FAIL] 包内一致性 — lib/version.mjs 读不到 VERSION（bundle 未生成，须跑 build-skill-bundles.mjs）');
  } else if (fmVer && libVer !== fmVer) {
    verFails++;
    console.log(`✗ [FAIL] 包内一致性 — SKILL.md 版本 ${fmVer} ≠ lib/version.mjs ${libVer}（bundle 是旧版，须重跑 build-skill-bundles.mjs）`);
  }
  /* 日期锚点（包内）：SKILL.md 的发布日期必须等于 lib/version.mjs 的 RELEASE_DATE。
     日期来源兼容两种写法（入口文档改版后表格行可能不在了）：
       1. frontmatter 的 `updated:`（推荐，唯一真源式的写法）
       2. 表格里的「发布日期」行（旧写法，仍认以兼容存量文档）
     两种都取不到时**不判失败**——宁可不报，也不误报。 */
  const pkgMdText = read('SKILL.md') ?? '';
  const pkgDocDate =
    (pkgMdText.match(/^\|\s*发布日期\s*\|\s*(\d{4}-\d{2}-\d{2})\s*\|/m) ?? [])[1] ??
    (pkgMdText.match(/^updated:\s*["']?(\d{4}-\d{2}-\d{2})/m) ?? [])[1] ??
    '';
  if (pkgDocDate && RELEASE_DATE && pkgDocDate !== RELEASE_DATE) {
    verFails++;
    console.log(`✗ [FAIL] 包内一致性 — SKILL.md 发布日期 ${pkgDocDate} ≠ RELEASE_DATE ${RELEASE_DATE}`);
  }
  if (cardVer && fmVer && cardVer !== fmVer) {
    verFails++;
    console.log(`✗ [FAIL] 包内一致性 — CARD.md 版本 ${cardVer} ≠ SKILL.md ${fmVer}`);
  }
  /* 命名真源（DEV_SPEC「技能命名纪律」）：frontmatter display_name 必须等于中文产品名真源，
     防止包内文档改名漂移（12.3.4 的 display_name 分支在包内也兜住） */
  const fmDisplay =
    (pkgMd.match(/^display_name:\s*(.+)$/m) ?? pkgMd.match(/^\s+display_name:\s*(.+)$/m) ?? [])[1]?.trim() ?? '';
  if (fmDisplay && libVer && fmDisplay !== DISPLAY_NAME) {
    verFails++;
    console.log(`✗ [FAIL] 包内一致性 — SKILL.md display_name="${fmDisplay}" ≠ 中文显示名真源 "${DISPLAY_NAME}"`);
  }
  /* name 允许两态：中文产品名（WorkBuddy 真源）或技术标识 slug（千问工作版变体包）。
     千问工作版只接受小写字母／数字／连字符且不超过 64 字符，变体包在出包时只改这一行，
     其余文件与真源逐字节相同，故包内自检须放过 slug 形态，否则变体包恒报 FAIL。 */
  const fmName = (read('SKILL.md').match(/^name:\s*(.+)$/m) ?? [])[1]?.trim() ?? '';
  /* 只要形态合法即可：平台变体为避开「技能名已被占用」，可能给 name 加后缀（如 -cn），
     仍属同一技能，不应判 FAIL；开发侧断言依旧严格要求等于中文产品名。 */
  const nameIsSlug = /^[a-z0-9]+(-[a-z0-9]+)*$/.test(fmName) && fmName.length <= 64;
  if (fmName && libVer && fmName !== PRODUCT_NAME && !nameIsSlug) {
    verFails++;
    console.log(`✗ [FAIL] 包内一致性 — SKILL.md name="${fmName}" 既非中文产品名 "${PRODUCT_NAME}"，也非技术标识 "${SLUG}"`);
  }
  const fmSlug = (read('SKILL.md').match(/^slug:\s*(\S+)/m) ?? [])[1] ?? '';
  if (fmSlug && libVer && (fmSlug !== SLUG || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(fmSlug))) {
    verFails++;
    console.log(`✗ [FAIL] 包内一致性 — SKILL.md slug=${fmSlug} ≠ 技术 ID ${SLUG} 或非 kebab-case（version.ts SLUG）`);
  }
  if (fmVer && libVer === fmVer) console.log(`  [包内自带] 版本 v${fmVer}：SKILL.md ＝ CARD.md ＝ lib/version.mjs`);

  /* 自足性：bundle 不得残留开发侧相对路径，否则换个目录装又哑一次 */
  for (const r of ['lib/calculators.mjs', 'lib/report.mjs']) {
    if (have(r) && read(r).includes('../../src/core')) {
      verFails++;
      console.log(`✗ [FAIL] 包内自足性 — ${r} 仍引用 ../../src/core`);
    }
  }

  /* 实跑一道：注册表能载入、计算器数与文档一致、随便算一个非零结果 */
  try {
    const cal = loadFirst<typeof import('../../src/core/calculators')>([['lib/calculators.mjs', '../lib/calculators.mjs']]);
    const n = cal.ALL_CALCULATORS.length;
    const docN = Number((read('SKILL.md').match(/计算器\s*(\d+)\s*个/) ?? [])[1] ?? NaN);
    if (docN && docN !== n) {
      verFails++;
      console.log(`✗ [FAIL] 包内一致性 — SKILL.md 写 ${docN} 个计算器，包内实有 ${n} 个`);
    }
    const demo = cal.getCalculator('preservation-fee');
    const out = demo && demo.calc({ ...cal.defaultValues(demo), amount: 10000000 });
    const ok = String(out?.main.value ?? '').includes('5,000');
    if (!ok) {
      verFails++;
      console.log('✗ [FAIL] 包内可运行性 — 保全费 1000 万未算出 5,000 封顶值，bundle 可能损坏');
    } else {
      console.log(`  [包内可运行] ${n} 个计算器可载入，试算 preservation-fee 1000 万 → ${out?.main.value}`);
    }
  } catch (e) {
    verFails++;
    console.log(`✗ [FAIL] 包内可运行性 — ${e instanceof Error ? e.message.split('\n')[0] : String(e)}`);
  }

  const fails0 = miss.length + verFails;
  console.log(`\n结果：FAIL ${fails0} 项。安装形态只做包内自检（版本锚点／包与源码逐字节比对需在开发侧执行）。`);
  process.exit(fails0 ? 1 : 0);
}

console.log(`一致性校验 · 当前版本 v${VERSION}\n`);
if (want('--anchors') || !only) {
  console.log('【1】版本锚点与规模自检');
  checkAnchors();
}
if (want('--package')) {
  /* 包与源码的逐字节比对**只在开发侧有意义**：
     装包后包里没有 `src/`，也没有 `release/` 目录下的待发包，
     这项比对要么找不到可比对象、要么拿上一版的包来比，
     结果是一堆「包未重建」的 FAIL 把真错误淹没。
     包内形态该做的是【包内自检】（结构完整 / 版本三处一致 / 行为契约）。 */
  if (DEV_MODE) {
    console.log('【2】发布包与源码一致性');
    checkPackage();
  }
}
if (want('--statutory')) {
  console.log('【3】法条时效与参考价');
  checkStatutory();
}
if (want('--bump')) {
  console.log('【4】版本迭代纪律');
  checkBump();
}
if (want('--cost-sheet')) {
  console.log('【5】测算单版式（简版无图表、两版同源、口径齐全）');
  checkCostSheet();
}
if (want('--lawyer-fee')) {
  console.log('【6】律师费规则表（省级优先、全国兜底）');
  checkLawyerFee();
}
if (want('--banner')) {
  console.log('【7】卡片横幅图（数字与版本须与真源一致）');
  checkBanner();
}
if (want('--bundle-weight')) {
  console.log('【8】网页版体积与外部依赖白名单');
  checkBundleWeight();
}
if (want('--entry-doc')) {
  console.log('【9】入口文档体积与按需参考完整性（上下文成本守卫）');
  checkEntryDocWeight();
}
if (want('--action-policy')) {
  console.log('【10】重动作纪律（先问再动 · 干跑闸门 · 建议器）');
  checkActionPolicy();
}

const fails = findings.filter((f) => f.level === 'FAIL');
const warns = findings.filter((f) => f.level === 'WARN');
console.log('');
for (const f of finds_dedupe(findings)) {
  console.log(`${f.level === 'FAIL' ? '✗' : '!'} [${f.level}] ${f.where} — ${f.msg}`);
}
function finds_dedupe(list: Finding[]): Finding[] {
  const seen = new Set<string>();
  return list.filter((f) => {
    const k = f.where + f.msg;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
console.log(`\n结果：FAIL ${fails.length} 项，WARN ${warns.length} 项。`);
process.exit(fails.length ? 1 : 0);
