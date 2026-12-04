/**
 * 法律计算器 CLI
 *
 * 用法：
 *   npx tsx skill/scripts/cli.ts --list
 *   npx tsx skill/scripts/cli.ts --search 违约金
 *   npx tsx skill/scripts/cli.ts <计算器id> --参数=值 ...
 *   npx tsx skill/scripts/cli.ts --report report.json --format md|html|word|excel|pdf|png|txt [--out 文件或目录]
 *
 * 说明：核心计算逻辑位于 src/core，与网页端共用同一份实现。
 * **两种跑法**：开发侧直接跑本文件（引用 src/core 真源码）；装进技能包后跑
 * 自带的 `lib/` bundle（见 build-skill-bundles.mjs）——包内不含 src/，因此下面
 * 先试 lib，再回落到源码。两条路径指向同一份实现，改口径只需改 src/core。
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';
import type { CalcValues } from '../../src/core/types';
import type { ExportFormat, Party } from '../../src/core/report';
import { loadFirst, CORE_CANDIDATES } from './core-loader';
/* 升级动作复用 version.ts 的比对／预演／安装实现，避免在 cli 里另写一套路径与 zip 解析 */
import { main as versionMain } from './version';
/* 入口菜单：内容从计算器注册表现取，不另抄一份名单（详见 menu.ts 头部说明） */
import { printMenu, isBlank, isBareQuestion, isMenuWord } from './menu';

/* 三类核心能力分别装：计算器注册表、报告导出、版本常量。
   每个都"先包内 lib、再开发侧 src"，装到哪都能跑（见 core-loader.ts）。 */
const CORE = loadFirst<typeof import('../../src/core/calculators')>(CORE_CANDIDATES('calculators'));
const REPORT = loadFirst<typeof import('../../src/core/report')>([
  ['lib/report.mjs', '../lib/report.mjs'],
  ['src/core/report', '../../src/core/report'],
]);
const VERSION_MOD = loadFirst<typeof import('../../src/core/version')>(CORE_CANDIDATES('version'));
const {
  ALL_CALCULATORS,
  CATEGORIES,
  getCalculator,
  defaultValues,
  searchCalculators,
} = CORE;
const { VERSION_LINE } = VERSION_MOD;
/* 诉讼成本测算单模板（一页 A4）：与报告同走「先包内 lib、再开发侧 src」 */
const COST = loadFirst<typeof import('../../src/core/costSheet')>(CORE_CANDIDATES('costSheet'));
const {
  resolveReport,
  exportBaseName,
  reportToMarkdown,
  reportToPlainText,
  reportToHtmlFile,
  reportToWordHtml,
  reportToSheets,
  reportToPngHtml,
  buildXlsx,
} = REPORT;

const arg = process.argv.slice(2);

/**
 * 使用者帮助（唤醒词 `？` `?` `help` `帮助` `说明` 与 `--help` 都走这里）
 *
 * 与 `printHelpFull()` 的分工：这里是**人话**——能算什么、要给我什么、怎么问、怎么导出；
 * 参数细节收在 `--help=full`。此前唤醒词直接打印整张参数表，使用者说「帮助」
 * 看到的是一屏 `--format` / `--out` 开关，等于让他先学命令再提问。
 * 完整说明另见包内 `HELP.md`（同一份内容的可读版本）。
 */
function printHelp(): void {
  const cats = CATEGORIES.map((c) => {
    const n = ALL_CALCULATORS.filter((x) => x.category === c.id).length;
    return `  ${pad(`${c.name}（${n}）`, 18)}${c.desc}`;
  }).join('\n');

  console.log(`${VERSION_LINE} · 共 ${ALL_CALCULATORS.length} 个计算器 / ${CATEGORIES.length} 大类

说一句话就能算，结果带分步明细、法律依据与实务提示。

【能算什么】
${cats}

【要给我什么】缺了会追问；能按默认值算的，会在结果里写明用了什么默认值
  金额  标的额 / 本金 / 欠款 / 月薪
  时间  起算日、截止日，或「至今」
  期间  工作年限、入职离职日、伤残等级（1—10 级）、竞业限制月数
  地区  律师费、差旅、社保基数的地方标准
  程序  简易 / 普通、一审 / 二审、小额诉讼

【怎么问】照抄就能用
  100 万标的的买卖合同纠纷，一审受理费多少？走简易程序能省多少？
  申请保全 500 万，保函 2.5‰/年、保 1 年，保全费加担保费一共多少？
  月薪 2 万、2019 年 3 月入职，月底被违法辞退，2N 能主张多少？
  本金 300 万、日万分之五，从 2025-01-01 拖到今天，违约金多少？会被调减吗？

【命令行】
  --list                列出全部计算器（含 id 与一句话说明）
  --search <关键词>      按关键词找，如 --search 违约金
  <id> --参数=值         直接算，如 civil-fee --amount=1000000
  --report <json>       汇总报告；--format md|word|excel|html|pdf|png|txt 可逗号多选

【导出】Markdown · Word · Excel · HTML · PDF · 纯文本 · PNG 长图

完整说明：HELP.md        参数细节：--help=full

「升包」不是唤醒词——它查更新并安装新版：升包 [源] [--apply]
`);
}

/** 完整参数手册：`--help=full`（给需要精确开关的人；唤醒词不走这里） */
function printHelpFull(): void {
  console.log(`${VERSION_LINE} · 共 ${ALL_CALCULATORS.length} 个计算器

用法：
  --version                    显示版本号
  --list                       列出全部计算器
  --search <关键词>             搜索计算器
  <id> --参数=值                执行单个计算
  --report <json>               生成汇总报告
      --format md|html|word|excel|pdf|png|txt
                                    单格式输出一个文件；逗号分隔多选批量导出并逐项校验，
                                    如 --format md,excel,png
      --out <文件或目录>            单格式＝文件路径；多格式＝输出目录
      文件名自动按「当事方简称_事项_费用类型_生成时间」四段式生成（与网页端一致）；
      items[].parties[] 支持 short 简称字段用于命名，重名自动追加 -2 / -3。
      Excel 导出零依赖，输出标准 .xlsx（OOXML），无需额外安装任何包。
      PNG 导出为整页长图（需本机 Chromium；找不到浏览器时降级为同名 .shot.html）。
  cost-sheet                      诉讼成本测算单（一审二审分列）：默认简版＝一页 A4 图 + 可复制 MD；
                                  --full 出含占比图表与法律依据的完整版；--simple 出纯文本
      --amount=元                 必填：涉案标的金额
      --title --plaintiff --defendant --owner --agent --case-no
                                  标题、原告、被告、项目负责人、代理人、案号（可空）
      --principal --interest      本金 / 利息拆分（可空，空则以「—」示）
      --court-fee --preservation-fee --insurance-fee --lawyer-fee
                                  一审费用手填；不填则按标的自动测算；=none 显式置空
      --announcement-fee --notarization-fee --travel-fee --other-fee
                                  一审公告 / 公证 / 差旅 / 其他（可空）
      --si-court-fee --si-lawyer-fee --si-other-fee
                                  二审费用手填；受理费不填则按一审同标准预估（第十七条）
      --notes 备注                备注文字
      --format md|txt|html|png    md＝可复制的单页文本（默认）；txt＝纯文本无 Markdown 记号；
                                  html/png＝一页 A4 版式
      --full                      完整版：一页 A4 加各费用占比条形图与法律依据全文（默认是简版：
                                  同样两张表与合计口径，去掉图表与法条尾巴，只留一行文号出处）
      --simple                    只出纯文本（无 ** 记号）并直接打印到终端，粘微信／短信用
      --out <文件或目录>
      示例：cost-sheet --amount=55821 --plaintiff=甲公司 --defendant=乙公司 --case-type=合同纠纷--货款催收 --jurisdiction=广东中山市 --format md,png
  --help                       显示本帮助
  help / 帮助 / 说明 / ？        唤醒词：同 --help（直接说就行，不必加参数）
  升包 [源] [--apply]           升级指令（不是唤醒词）：比对版本 → 预演 → 加 --apply 才安装

示例：
  npx tsx skill/scripts/cli.ts civil-fee --amount=1000000
  npx tsx skill/scripts/cli.ts contract-penalty --principal=1000000 --dailyRate=5 \\
      --startDate=2025-01-01 --endDate=2026-06-30
  npx tsx skill/scripts/cli.ts --report report.json --format md --out 报告.md
`);
}

/**
 * 升级指令：`升包 [源] [--apply]`
 *
 * 它**不是唤醒词的别名**。唤醒词（`？` `help` `帮助` `说明`）只输出帮助；
 * `升包` 走的是真实动作：比对版本 → 预演覆盖计划 →（加 `--apply` 才）安装。
 *
 * 默认只读：不给 `--apply` 时一个字节都不动，沿用 version.ts 的保护规则
 * （examples/ 永不覆盖、目标侧多余文件一律保留、安装前整目录备份）。
 */
function runUpgrade(args: string[]): void {
  const w = args.indexOf('--watch');
  if (w >= 0 && args[w + 1]) {
    versionMain(['--watch', args[w + 1]]);
    return;
  }

  const src = args.find((a) => !a.startsWith('-')) ?? '';
  const apply = args.includes('--apply');
  /* 安装目录＝本脚本所在 scripts/ 的上一级；被 tsx 以相对路径调起时同样成立 */
  const root = path.dirname(path.dirname(path.resolve(process.argv[1] ?? '.')));

  console.log(VERSION_LINE);
  console.log('');

  if (!src) {
    /* 没给源：用 --watch 登记过的那个；没登记时 version.ts 会提示怎么登记（返回 2） */
    const code = versionMain(['--check']);
    if (code === 2) {
      console.log('');
      console.log('  升包 <新版目录或 .skill / .zip>   与指定源比对');
      console.log('  升包 --watch <源>                 登记更新源，以后直接说「升包」');
      console.log('  升包 <源> --apply                 比对无误后真正装上去');
    }
    return;
  }

  const c = versionMain(['--check', src]);
  /* 只有"确实有更新"（退出码 1）才继续：
     0 已是最新、2 源不可用、3 源版本更低、4 同版本但内容不同；
     四种情况 version.ts 都已说清，此时再提示 --apply 是误导。 */
  if (c === 4) {
    console.log('');
    console.log('  拦住的原因：源与本机**版本号相同、内容不同**——装上去事后分不清新旧。');
    console.log('  先升版本号再出包：node maint/tools/bump-version.mjs patch --apply（开发侧执行）');
  }
  if (c !== 1) return;
  if (apply) {
    /* --apply 时 upgrade 自己会先打印覆盖／新增／保留清单，再备份、再写入，顺序不变 */
    versionMain(['--upgrade', src, '--target', root, '--apply']);
  } else {
    console.log(`  要装上去：升包 ${src} --apply   （先打印覆盖清单，再备份、再写入）`);
  }
}

/** 本机时区的今天（YYYY-MM-DD），避免 toISOString 的 UTC 偏移导致日期差一天 */
function localToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function pad(s: string, n: number): string {
  // 中文按两个字符宽度计算
  const width = [...s].reduce((w, ch) => w + (ch.charCodeAt(0) > 127 ? 2 : 1), 0);
  return s + ' '.repeat(Math.max(0, n - width));
}

/* ── --out 语义判定（runReport 与 runCostSheet 共用） ──
   两种写法：`--out=报告.md`（文件）与 `--out=output/`（目录，自动拼文件名）。
   只按「结尾斜杠」或「已存在目录」判定，纯字符串不含扩展名不猜——`--out=报告`
   是合法文件名，不能因为没写后缀就改判成目录。 */
function isDirLike(p?: string): boolean {
  if (!p) return false;
  if (/[\\/]$/.test(p)) return true;
  try {
    return fs.statSync(p).isDirectory();
  } catch {
    return false;
  }
}

/* ── PNG 截图管线（模块级：runReport 与 runCostSheet 共用） ── */

/** PNG 校验：读 IHDR 宽高挡「半张图」，高度门槛 600px（任何报告/测算单都不可能低于此） */
function pngCheck(buf: Buffer, size: string, items: string): { ok: boolean; check: string } {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (buf.length < 33 || !sig.every((b, i) => buf[i] === b)) return { ok: false, check: `不是合法的 PNG（文件头不符，${size}）` };
  const w = buf.readUInt32BE(16);
  const h = buf.readUInt32BE(20);
  if (!w || !h || w < 200) return { ok: false, check: `PNG 尺寸异常（${w}×${h}）` };
  if (h < 600) return { ok: false, check: `图片过矮（${w}×${h}），疑似只渲染了局部` };
  return { ok: true, check: `PNG 长图 ${w}×${h}px，${size}，${items}` };
}

/**
 * 纯 Node 裁剪 PNG 高度（保留顶部 targetH 行，去掉底部空白）。
 * 原理：解压 IDAT → 按行裁剪（行内含 filter byte，原样保留不影响解码）→ 重压缩 →
 *       改写 IHDR 高度并重算 CRC。仅支持 Chromium 输出的 8-bit 非交错 RGB/RGBA。
 * 返回 null 表示裁剪失败（调用方回落整图）。
 */
function cropPngHeight(src: Buffer, targetH: number): Buffer | null {
  const crcTable = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();
  const crc32 = (buf: Buffer): number => {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  try {
    let pos = 8;
    const ihdrPos = { pos: 0 };
    const idatParts: Buffer[] = [];
    while (pos + 8 <= src.length) {
      const len = src.readUInt32BE(pos);
      const type = src.toString('latin1', pos + 4, pos + 8);
      if (type === 'IHDR') ihdrPos.pos = pos;
      else if (type === 'IDAT') idatParts.push(src.subarray(pos + 8, pos + 8 + len));
      pos += 12 + len;
    }
    if (!ihdrPos.pos || !idatParts.length) return null;
    const ihdr = src.subarray(ihdrPos.pos + 8, ihdrPos.pos + 8 + 13);
    const width = ihdr.readUInt32BE(0);
    const height = ihdr.readUInt32BE(4);
    if (targetH >= height) return null;
    if (ihdr[8] !== 8 || ihdr[12] !== 0 || ![2, 6].includes(ihdr[9])) return null;
    const stride = width * (ihdr[9] === 6 ? 4 : 3);
    const raw = zlib.inflateSync(Buffer.concat(idatParts));
    if (raw.length < targetH * (stride + 1)) return null;
    const idat2 = zlib.deflateSync(raw.subarray(0, targetH * (stride + 1)), { level: 6 });
    const ihdr2 = Buffer.from(ihdr);
    ihdr2.writeUInt32BE(targetH, 4);
    const out: Buffer[] = [src.subarray(0, 8)];
    for (const [type, data] of [
      ['IHDR', ihdr2],
      ['IDAT', idat2],
      ['IEND', Buffer.alloc(0)],
    ] as Array<[string, Buffer]>) {
      const head = Buffer.alloc(8);
      head.writeUInt32BE(data.length, 0);
      head.write(type, 4, 'latin1');
      out.push(head, data);
      const crcBuf = Buffer.concat([Buffer.from(type, 'latin1'), data]);
      const crc = Buffer.alloc(4);
      crc.writeUInt32BE(crc32(crcBuf), 0);
      out.push(crc);
    }
    return Buffer.concat(out);
  } catch {
    return null;
  }
}

/** Chromium 无头截图（三步法：探针量高 → 宽窗口截全 → 裁剪到目标高度）。
 *  为什么不直接按内容高开窗：Chromium 无头在「窗口与内容高差值过小」时，
 *  视口底部一块内容不会被合成（实测窗口 1273 / 内容 1241 时法律依据尾部 ~30px
 *  丢失；窗口加宽到内容 +160 即完整）。因此先宽松开窗截全，再用纯 Node 裁掉
 *  底部空白，PNG 尺寸仍精确等于目标高度（如一页 A4 的 1273×2）。
 *  返回 contentHeight = 探针实测内容高度，供「一页 A4」校验。 */
function shotToPng(htmlPath: string, pngPath: string, opts: { minHeight?: number } = {}): { ok: boolean; fallback?: string; browser?: string; height?: number; contentHeight?: number } {
  const candidates = ['chromium', 'chromium-browser', 'google-chrome', 'google-chrome-stable'];
  const PROBE =
    '<script>(function(){function put(){var r=document.getElementById("report-root");' +
    'if(r)document.title="RCHEIGHT:"+Math.ceil(Math.max(r.getBoundingClientRect().height,r.scrollHeight));}' +
    'setTimeout(put,400);})();</script></body>';

  for (const c of candidates) {
    if (spawnSync(c, ['--version'], { timeout: 15000 }).status !== 0) continue;

    /* ① 量高：探针写 title → dump-dom → 正则读回 */
    const html = fs.readFileSync(htmlPath, 'utf-8');
    if (!/<\/body>/i.test(html)) return { ok: false, fallback: htmlPath };
    const probePath = htmlPath.replace(/\.html$/i, '.probe.html');
    fs.writeFileSync(probePath, html.replace(/<\/body>/i, PROBE));
    const dump = spawnSync(
      c,
      ['--headless', '--disable-gpu', '--no-sandbox', '--virtual-time-budget=6000', '--dump-dom', `file://${probePath}`],
      { timeout: 60000, maxBuffer: 64 * 1024 * 1024 },
    );
    fs.unlinkSync(probePath);
    const m = /RCHEIGHT:(\d+)/.exec(dump.stdout.toString());
    if (dump.status !== 0 || !m) return { ok: false, fallback: htmlPath };
    const contentH = parseInt(m[1], 10);
    /* 宽窗口：内容 + 160px 余量（兜住合成怪癖），且不低于 minHeight 下限 */
    const wideH = Math.max(800, contentH + 160, opts.minHeight ?? 0);
    /* 裁剪目标：内容 ≤ minHeight（如一页 A4）→ 裁到 minHeight 保持精确比例；否则裁到内容高+8 */
    const limit = opts.minHeight ?? Infinity;
    const cropH = contentH + 8 <= limit ? Math.max(limit, contentH + 8) : contentH + 8;

    /* ② 宽窗口截全（临时文件） */
    const shotPath = htmlPath.replace(/\.html$/i, '.shot.html');
    const tmpPng = pngPath.replace(/(\.png)?$/i, '.tmp.png');
    fs.writeFileSync(shotPath, html.replace(/<\/body>/i, '<div style="height:160px" aria-hidden="true"></div></body>'));
    const r = spawnSync(
      c,
      [
        '--headless', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
        '--force-device-scale-factor=2',
        `--window-size=900,${wideH}`,
        `--screenshot=${tmpPng}`,
        `file://${shotPath}`,
      ],
      { timeout: 120000 },
    );
    try { fs.unlinkSync(shotPath); } catch { /* 清理失败不阻断 */ }
    if (r.status !== 0 || !fs.existsSync(tmpPng)) return { ok: false, fallback: htmlPath };

    /* ③ 裁剪到目标高度；失败则整图回落 */
    const buf = fs.readFileSync(tmpPng);
    if (buf.length < 33 || buf[0] !== 0x89 || buf[1] !== 0x50) return { ok: false, fallback: htmlPath };
    const cropped = cropPngHeight(buf, Math.round(cropH * 2));
    fs.writeFileSync(pngPath, cropped ?? buf);
    try { fs.unlinkSync(tmpPng); } catch { /* 清理失败不阻断 */ }
    return { ok: true, browser: c, height: cropH, contentHeight: contentH };
  }
  return { ok: false, fallback: htmlPath };
}

function listAll(): void {
  for (const cat of CATEGORIES) {
    const list = ALL_CALCULATORS.filter((c) => c.category === cat.id);
    console.log(`\n【${cat.name}】${cat.desc}`);
    for (const c of list) {
      console.log(`  ${pad(c.id, 22)}${c.name}  —  ${c.summary}`);
    }
  }
  console.log(`\n共 ${ALL_CALCULATORS.length} 个计算器。`);
}

function search(kw: string): void {
  const r = searchCalculators(kw);
  if (!r.length) {
    console.log(`未找到匹配「${kw}」的计算器。`);
    return;
  }
  console.log(`找到 ${r.length} 个结果：`);
  r.forEach((c) => console.log(`  ${pad(c.id, 22)}${c.name}  —  ${c.summary}`));
}

/**
 * 判断输入是「像 id 的正经输入」还是「认不出来的乱码」。
 *
 * 为什么要分两类：
 *   · 像 id 的（如 `civil-fe`、`foo-bar`）——用户八成是想调某个计算器但写错了，
 *     这时**报「未找到」是对的**：脚本化调用能据此返回非零退出码，
 *     人也立刻知道「名字错了，不是你不会用」。
 *   · 乱码（如 `???!!!`、`asdkjh`、`🎉`）——用户根本没在想 id，
 *     是在乱按或试探。这时**报「未找到计算器『asdkjh』」是错的态度**：
 *     它把用户的随手一按说成了用户的输入错误，而用户此刻真正需要的是
 *     「能做什么」的那份清单。
 *
 * 判据（按顺序）：
 *   1. 含中文、空格或非 ASCII 字母数字 → 乱码（中文需求走语义理解那条路，
 *      不该落到 id 匹配里报错）；
 *   2. 长度超过 40 → 乱码（没哪个 id 会那么长）；
 *   3. **与注册表里任一 id 足够接近**（编辑距离 ≤ 2）→ 像 id 的正经输入。
 *      这一条是关键：`asdkjhaskdjh` 看着像乱码，但它跟真 id 的距离远，
 *      按第 3 条应判为乱码；而 `civil-fee` 拼错成 `civil-fee2` 时
 *      距离只有 1，就该报「未找到」并提示改名。
 *   4. 其余（短、纯 ASCII、但和任何 id 都不像）→ 仍按乱码处理。
 */
function looksLikeCalcId(s: string): boolean {
  if (!/^[A-Za-z0-9_-]+$/.test(s)) return false;   // 含中文/空格/符号 → 乱码
  if (s.length > 40) return false;                  // 过长 → 乱码
  return ALL_CALCULATORS.some((c) => editDistance(s.toLowerCase(), c.id.toLowerCase()) <= 2);
}

/** 标准编辑距离（Levenshtein）——两段都很短，DP 足够 */
function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  const prev = new Array(b.length + 1).fill(0).map((_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    for (let j = 0; j <= b.length; j++) prev[j] = cur[j];
  }
  return prev[b.length];
}

/** 找出最接近的 id（用于「你是不是想找 X」提示） */
function nearestId(s: string): { id: string; name: string } | null {
  let best: { id: string; name: string; d: number } | null = null;
  for (const c of ALL_CALCULATORS) {
    const d = editDistance(s.toLowerCase(), c.id.toLowerCase());
    if (!best || d < best.d) best = { id: c.id, name: c.name, d };
  }
  return best && best.d <= 2 ? { id: best.id, name: best.name } : null;
}

function runOne(id: string, rawFlags: Record<string, string>): void {
  const def = getCalculator(id);
  if (!def) {
    /* 认不出来的输入不追问、不猜测，直接把「能算什么」摆出来。 */
    if (looksLikeCalcId(id)) {
      /* 像 id 的正经输入但不存在：这是「名字写错了」，该说清楚。
         退出码 1：脚本化调用要能据此判断「这个 id 不存在」。 */
      console.error(`未找到计算器「${id}」。`);
      const near = nearestId(id);
      if (near) console.error(`你是不是想找「${near.id}」（${near.name}）？`);
      printMenu();
      process.exit(1);
    }
    /* 乱码：不报「未找到」，只出菜单，退出码 0。
       用户随手按了几下，不该被告知「你输入的计算器不存在」——
       那是把用户的问题当成了用户的错。菜单本身就是答案。 */
    printMenu();
    process.exit(0);
  }

  const values: CalcValues = defaultValues(def);
  for (const [k, v] of Object.entries(rawFlags)) {
    if (!(k in values)) {
      console.error(`警告：未知参数「${k}」，已忽略。`);
      continue;
    }
    values[k] = v === 'true' ? true : v === 'false' ? false : Number.isNaN(Number(v)) ? v : Number(v);
  }

  let output;
  try {
    output = def.calc(values);
  } catch (e) {
    console.error(`计算失败：${String(e)}`);
    process.exit(1);
  }

  const L: string[] = [];
  L.push('═'.repeat(60));
  L.push(`  ${def.name}`);
  L.push(`  ${def.summary}`);
  L.push('═'.repeat(60));
  L.push('');
  L.push(`【${output.main.label}】`);
  L.push(`    ${output.main.value}${output.main.unit ? ' ' + output.main.unit : ''}`);
  if (output.main.sub) L.push(`    ${output.main.sub}`);
  L.push('');

  if (output.blocks?.length) {
    L.push('── 分项结果 ──');
    for (const b of output.blocks) {
      L.push(`  ${pad(b.label, 26)}${b.value}${b.unit ? ' ' + b.unit : ''}${b.sub ? `  （${b.sub}）` : ''}`);
    }
    L.push('');
  }

  if (output.steps.length) {
    L.push('── 计算明细 ──');
    for (const s of output.steps) {
      L.push(`  ${s.label}`);
      L.push(`      ${s.value}`);
      if (s.note) L.push(`      ※ ${s.note}`);
    }
    L.push('');
  }

  if (output.basis.length) {
    L.push('── 法律依据 ──');
    for (const b of output.basis) {
      L.push(`  ${b.law}${b.article ? ' ' + b.article : ''}`);
      L.push(`    ${b.text}`);
    }
    L.push('');
  }

  if (output.tips?.length) {
    L.push('── 实务提示 ──');
    output.tips.forEach((t) => L.push(`  · ${t}`));
    L.push('');
  }

  L.push(`计算结果仅供参考，不构成法律意见。`);
  console.log(L.join('\n'));
}

async function runReport(jsonPath: string, formatSpec: string, out?: string): Promise<void> {
  const abs = path.resolve(jsonPath);
  if (!fs.existsSync(abs)) {
    console.error(`报告配置文件不存在：${abs}`);
    process.exit(1);
  }
  const parsed = JSON.parse(fs.readFileSync(abs, 'utf-8'));
  const options = {
    title: parsed.title ?? '法务测算报告',
    subject: parsed.subject,
    author: parsed.author,
    date: parsed.date ?? localToday(),
    summary: parsed.summary,
    items: (parsed.items ?? []).map((it: Record<string, unknown>) => {
      const def = getCalculator(String(it.calcId));
      return {
        calcId: String(it.calcId),
        title: it.title as string | undefined,
        date: it.date as string | undefined,
        owner: it.owner as string | undefined,
        agent: it.agent as string | undefined,
        parties: it.parties as Party[] | undefined,
        note: it.note as string | undefined,
        values: { ...(def ? defaultValues(def) : {}), ...((it.values as Record<string, unknown>) ?? {}) },
      };
    }),
    includeParams: parsed.includeParams ?? true,
    includeSteps: parsed.includeSteps ?? true,
    includeBasis: parsed.includeBasis ?? true,
    includeTips: parsed.includeTips ?? true,
  };

  const resolved = resolveReport(options);
  if (!resolved.items.length) {
    console.error('报告中没有有效的计算项目，请检查 items 中的 calcId。');
    process.exit(1);
  }

  /* 四段式导出命名：当事方简称_事项_费用类型_生成时间（与 Web 端共用 exportBaseName） */
  const base = exportBaseName(resolved);

  /** 自动命名时的重名避让：目标已存在则追加 -2 / -3…；用户显式 --out 指定时直接覆盖 */
  function uniqueTarget(p: string): string {
    if (!fs.existsSync(p)) return p;
    const dir = path.dirname(p);
    const ext = path.extname(p);
    const stem = path.basename(p, ext);
    for (let i = 2; i < 1000; i++) {
      const q = path.join(dir, `${stem}-${i}${ext}`);
      if (!fs.existsSync(q)) return q;
    }
    return p;
  }

  /* ── 格式解析：支持逗号分隔多选，兼容旧别名 doc / xlsx / text ── */
  const FORMAT_ALIASES: Record<string, ExportFormat> = {
    md: 'md', markdown: 'md',
    html: 'html', htm: 'html',
    word: 'word', doc: 'word',
    excel: 'excel', xlsx: 'excel',
    pdf: 'pdf',
    png: 'png', image: 'png', img: 'png',
    txt: 'txt', text: 'txt',
  };
  const FORMAT_LABEL: Record<ExportFormat, string> = {
    md: 'Markdown', html: 'HTML', word: 'Word', excel: 'Excel', pdf: 'PDF', png: '图片', txt: '纯文本',
  };
  const formats = formatSpec
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
    .map((s) => FORMAT_ALIASES[s]);
  if (formats.some((f) => !f)) {
    console.error(`不支持的格式，可选：md | html | word | excel | pdf | png | txt（可逗号分隔多选）`);
    process.exit(1);
  }

  function bytesLabel(n: number): string {
    return n >= 1024 ? `${(n / 1024).toFixed(1)} KB` : `${n} B`;
  }

  /** 单格式内容构建（pdf 走打印管线、png 走截图管线，均不在此列） */
  async function buildContent(format: ExportFormat): Promise<{ content: string | Buffer; ext: string }> {
    switch (format) {
      case 'md':
        return { content: reportToMarkdown(resolved), ext: 'md' };
      case 'html':
        return { content: reportToHtmlFile(resolved), ext: 'html' };
      case 'word':
        return { content: reportToWordHtml(resolved), ext: 'doc' };
      case 'txt':
        return { content: reportToPlainText(resolved), ext: 'txt' };
      case 'excel': {
        const sheets = reportToSheets(resolved);
        /* 2026-12-04 改用自研零依赖写出器（xlsxLite）：
           原来这里要使用者自己在技能目录 `npm i xlsx`——装包即用的技能不该把
           依赖甩给使用者。现在输出仍是标准 .xlsx（OOXML + deflate），
           Node 18+ 均可运行（不支持 deflate-raw 时自动退回 store 压缩，仍是合法 ZIP）。 */
        const buf = await buildXlsx(sheets, base);
        return { content: Buffer.from(buf), ext: 'xlsx' };
      }
      default:
        throw new Error(`${format} 不走 buildContent`);
    }
  }

  /**
   * PNG：Chromium 无头「截图」路线已提为模块级 shotToPng()——runReport 与
   * cost-sheet 子命令共用同一条管线（探针量高 + 精确截图），见文件前部。
   */

  /** 导出校验机制（CLI 落地）：写盘后读回核对结构特征，机器判定不靠人眼 */
  function verifyFile(format: ExportFormat, file: string): { ok: boolean; check: string } {
    const buf = fs.readFileSync(file);
    const size = bytesLabel(buf.length);
    const items = `${resolved.items.length} 个计算项`;
    const head = buf.subarray(0, 512).toString('utf-8');
    const tail = buf.subarray(Math.max(0, buf.length - 64)).toString('utf-8');
    switch (format) {
      case 'md':
        return /^#\s/m.test(head) && buf.length > 200
          ? { ok: true, check: `标题与分项结构完整，${size}，${items}` }
          : { ok: false, check: `缺少 Markdown 一级标题或内容过短（${size}）` };
      case 'html':
      case 'word':
        return /<!doctype html|<html[\s>]/i.test(head) && /<\/html>/i.test(tail)
          ? { ok: true, check: `完整 HTML 文档（doctype + 闭合），${size}，${items}` }
          : { ok: false, check: `HTML 结构不完整（${size}）` };
      case 'excel': {
        const isZip = buf.subarray(0, 2).toString('latin1') === 'PK';
        const isXml = head.includes('mso-application') || head.includes('<?xml');
        return isZip || isXml
          ? { ok: true, check: `${isZip ? 'OOXML(xlsx) zip 容器' : 'SpreadsheetML(xls)'} 结构完整，${size}，${items}` }
          : { ok: false, check: `不是合法的 Excel 文件（${size}）` };
      }
      case 'pdf':
        return buf.subarray(0, 5).toString('latin1') === '%PDF-'
          ? { ok: true, check: `PDF 文件头正确（%PDF-），${size}，${items}` }
          : { ok: false, check: `PDF 文件头缺失（${size}）` };
      case 'txt':
        return buf.length >= 100
          ? { ok: true, check: `纯文本完整，${size}，${items}` }
          : { ok: false, check: `精简文本过短（${size}），疑似生成异常` };
      case 'png':
        return pngCheck(buf, size, items);
    }
  }

  /** PDF：Chromium 无头打印（--print-to-pdf），未找到浏览器时降级输出打印视图 HTML */
  function printToPdf(htmlPath: string, pdfPath: string): { ok: boolean; fallback?: string; browser?: string } {
    const candidates = ['chromium', 'chromium-browser', 'google-chrome', 'google-chrome-stable'];
    for (const c of candidates) {
      const probe = spawnSync(c, ['--version'], { timeout: 15000 });
      if (probe.status !== 0) continue;
      const r = spawnSync(
        c,
        ['--headless', '--disable-gpu', '--no-sandbox', '--no-pdf-header-footer', `--print-to-pdf=${pdfPath}`, `file://${htmlPath}`],
        { timeout: 120000 },
      );
      if (r.status === 0 && fs.existsSync(pdfPath) && fs.readFileSync(pdfPath).subarray(0, 5).toString('latin1') === '%PDF-') {
        return { ok: true, browser: c };
      }
      return { ok: false, fallback: htmlPath };
    }
    return { ok: false, fallback: htmlPath };
  }

  const asDir = formats.length > 1 || isDirLike(out);
  const outDir = asDir ? out ?? '.' : path.dirname(out ?? `${base}.md`);
  if (asDir && !fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

  const results: Array<{ format: ExportFormat; file: string; ok: boolean; check: string; size: number }> = [];
  for (const format of formats) {
    try {
      if (format === 'pdf') {
        // 打印管线：写打印视图 HTML → Chromium 转 PDF → 校验 → 清理临时文件
        // 多格式＝输出目录（重名避让）；单格式显式 --out＝文件路径（覆盖）；单格式无 --out＝自动命名（重名避让）
        const pdfTarget =
          asDir
            ? uniqueTarget(path.join(outDir, `${base}.pdf`))
            : out ?? uniqueTarget(path.join(outDir, `${base}.pdf`));
        const printHtml = pdfTarget.replace(/\.pdf$/i, '.print.html');
        fs.writeFileSync(printHtml, reportToHtmlFile(resolved));
        const pdfPath = path.resolve(pdfTarget);
        const r = printToPdf(path.resolve(printHtml), pdfPath);
        if (r.ok) {
          fs.unlinkSync(printHtml);
          const v = verifyFile('pdf', pdfPath);
          results.push({ format, file: pdfPath, ...v, size: fs.statSync(pdfPath).size });
        } else {
          results.push({
            format,
            file: r.fallback!,
            ok: false,
            check: `未找到可用的 Chromium / Chrome，无法直接生成 PDF；已降级输出打印视图 ${path.basename(r.fallback!)}，用浏览器打开后 Ctrl+P「另存为 PDF」`,
            size: fs.statSync(r.fallback!).size,
          });
        }
        continue;
      }
      if (format === 'png') {
        /* 截图路线：先落一份自包含 HTML，交给 Chromium 排版并截图，成功后删临时 HTML */
        const pngTarget =
          asDir
            ? uniqueTarget(path.join(outDir, `${base}.png`))
            : out ?? uniqueTarget(path.join(outDir, `${base}.png`));
        const shotHtml = pngTarget.replace(/\.png$/i, '.shot.html');
        fs.writeFileSync(shotHtml, reportToPngHtml(resolved));
        const pngPath = path.resolve(pngTarget);
        const r = shotToPng(path.resolve(shotHtml), pngPath);
        if (r.ok) {
          fs.unlinkSync(shotHtml);
          const v = verifyFile('png', pngPath);
          results.push({ format, file: pngPath, ...v, size: fs.statSync(pngPath).size });
        } else {
          results.push({
            format,
            file: r.fallback!,
            ok: false,
            check: `未找到可用的 Chromium / Chrome，无法直接截图；已降级输出长图版 HTML ${path.basename(r.fallback!)}，浏览器打开后 Ctrl+S 或改用 --format html,pdf`,
            size: fs.statSync(r.fallback!).size,
          });
        }
        continue;
      }
      const { content, ext } = await buildContent(format);
      const target =
        asDir
          ? uniqueTarget(path.join(outDir, `${base}.${ext}`))
          : out ?? uniqueTarget(`${base}.${ext}`);
      fs.writeFileSync(path.resolve(target), content);
      const v = verifyFile(format, path.resolve(target));
      results.push({ format, file: path.resolve(target), ...v, size: fs.statSync(path.resolve(target)).size });
    } catch (e) {
      results.push({ format, file: '', ok: false, check: `导出失败：${String(e)}`, size: 0 });
    }
  }

  console.log(`报告「${options.title}」共 ${resolved.items.length} 个计算项目，导出 ${formats.length} 种格式：`);
  for (const r of results) {
    const name = r.file ? path.basename(r.file) : '—';
    console.log(`  ${r.ok ? '✓' : '✗'} ${FORMAT_LABEL[r.format].padEnd(8)} ${name.padEnd(28)} ${r.check}`);
  }
  const okCount = results.filter((r) => r.ok).length;
  console.log(`\n导出校验：${okCount}/${results.length} 通过${okCount === results.length ? '' : '（存在未通过项，见上）'}`);
  if (okCount !== results.length) process.exit(1);
}

/* ── cost-sheet 子命令：一页 A4 诉讼成本测算单（上文字 + 下图表 + 法律依据） ── */
function runCostSheet(flags: Record<string, string>, formatSpec: string, out?: string, stdoutOnly = false, full = false): void {
  const fmts = (formatSpec || 'md,png')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  if (fmts.some((f) => !['md', 'txt', 'html', 'png'].includes(f))) {
    console.error('cost-sheet 支持 md | txt | html | png（可逗号分隔多选），如 --format md,png');
    process.exit(1);
  }

  const sheet = COST.buildCostSheet(flags, localToday());
  const { total, ratio } = COST.costRatio(sheet);
  const fmt = (n: number | null): string => (n === null ? '—' : Number(n).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));

  /* 文件名：标题_原告_时间（去掉文件系统非法字符与空白） */
  const safe = (s: string) => s.replace(/[\\/:*?"<>|\s]+/g, '');
  const stamp = sheet.date.replace(/-/g, '') + '-' + new Date().toTimeString().slice(0, 5).replace(':', '');
  const base = safe(`${sheet.title}_${sheet.plaintiff}_${stamp}`).slice(0, 100) || `cost-sheet_${stamp}`;

  const results: Array<{ f: string; file: string; ok: boolean; note: string }> = [];
  const outIsDir = fmts.length > 1 || isDirLike(out);
  const dir = outIsDir ? out ?? '.' : path.dirname(out ?? `${base}.md`);
  if (outIsDir && !fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  /* --out 指向目录时自动拼文件名，指向文件时按原样写入（单格式） */
  const at = (ext: string): string => (outIsDir ? path.join(dir, `${base}.${ext}`) : out ?? `${base}.${ext}`);

  for (const f of fmts) {
    try {
      if (f === 'md') {
        const target = at('md');
        const md = COST.costSheetMd(sheet);
        fs.writeFileSync(path.resolve(target), md);
        results.push({ f, file: target, ok: md.length > 120 && /【.+】/.test(md), note: `紧凑可复制版（${md.length} 字符）` });
      } else if (f === 'txt') {
        /* 简单版：纯文本、无 ** 记号。--simple 且未给 --out 时直接打到终端，
           省掉「先落文件再打开」这一步——微信/邮件粘贴只要那几行字。 */
        const txt = COST.costSheetSimple(sheet);
        if (stdoutOnly) {
          console.log('\n' + txt);
          results.push({ f, file: '(直接输出)', ok: txt.length > 120, note: `简单版（${txt.length} 字符，未写文件）` });
        } else {
          const target = at('txt');
          fs.writeFileSync(path.resolve(target), txt);
          results.push({ f, file: target, ok: txt.length > 120 && !/\*\*/.test(txt), note: `简单版纯文本（${txt.length} 字符，无 Markdown 记号）` });
        }
      } else if (f === 'html') {
        const target = at('html');
        const html = full ? COST.costSheetHtml(sheet) : COST.costSheetSimpleHtml(sheet);
        fs.writeFileSync(path.resolve(target), html);
        results.push({ f, file: target, ok: /<\/html>/i.test(html), note: `${full ? '完整版' : '简版'}一页 A4 HTML（浏览器打开可另存为 PDF）` });
      } else if (f === 'png') {
        const target = at('png');
        const shotHtml = String(target).replace(/\.png$/i, '.shot.html');
        fs.writeFileSync(path.resolve(shotHtml), full ? COST.costSheetHtml(sheet) : COST.costSheetSimpleHtml(sheet));
        const r = shotToPng(path.resolve(shotHtml), path.resolve(target), { minHeight: COST.A4_HEIGHT });
        if (r.ok) {
          fs.unlinkSync(path.resolve(shotHtml));
          const h = r.contentHeight ?? 0;
          const a4ok = h > 0 && h <= COST.A4_HEIGHT;
          results.push({ f, file: target, ok: true, note: `${full ? '完整版' : '简版'} 1800×${(r.height ?? h) * 2}px · ${a4ok ? `一页 A4 ✓（${h}/${COST.A4_HEIGHT} CSS px）` : `超出 A4 一页（${h} / ${COST.A4_HEIGHT} CSS px），请精简缺项或备注`}` });
        } else {
          results.push({ f, file: r.fallback ?? target, ok: false, note: '未找到 Chromium/Chrome，已降级输出同名 .shot.html' });
        }
      }
    } catch (e) {
      results.push({ f, file: '', ok: false, note: String(e) });
    }
  }

  /* 简单版已把整份单子打到终端，再补一段摘要等于同一件事说两遍 */
  if (stdoutOnly) return;

  console.log(`\n【${sheet.title}】`);
  console.log(`  原告（我方）：${sheet.plaintiff}　被告（对方）：${sheet.defendant}`);
  console.log(`  负责人：${sheet.owner || '—'}　代理人：${sheet.agent || '—'}　案号：${sheet.caseNo || '—'}`);
  console.log(`  涉案标的：${fmt(sheet.amount)} 元（本金 ${fmt(sheet.principal)}；利息 ${fmt(sheet.interest)}）`);
  console.log(`  费用总计：${fmt(total)} 元　诉讼成本占比：${(ratio * 100).toFixed(2)}%`);
  console.log(`\n导出 ${fmts.length} 种格式：`);
  for (const r of results) {
    console.log(`  ${r.ok ? '✓' : '✗'} ${r.f.toUpperCase().padEnd(6)} ${path.basename(r.file).padEnd(36)} ${r.note}`);
  }
  if (results.some((r) => !r.ok)) process.exit(1);
}

async function main(): Promise<void> {
  /* 三件事，三套词，不能混：
     - 唤醒词 HELP_WORDS：输出帮助说明（用户手打中文是常态，不能让「帮助」被当成计算器 id 报未知）；
     - 指令 UPGRADE_WORDS：`升包` 不是唤醒词，它执行升级动作（比对 → 预演 → --apply 才安装）。
     - 入口菜单：无指令 / 空白 / 裸问号 / 菜单词 / 无法识别的输入 → 只出菜单，不追问、不猜测。 */
  const HELP_WORDS = ['help', '帮助', '说明'];
  const UPGRADE_WORDS = ['升包', '升级', 'update'];
  if (arg[0] && UPGRADE_WORDS.includes(arg[0].toLowerCase())) {
    runUpgrade(arg.slice(1));
    return;
  }
  /* 完整参数表要先判：`--help=full` 是独立字符串，不会被下面的 `--help` 命中，
     但两个分支必须分开放，否则参数细节会跟着唤醒词一起打印出来 */
  if (arg.includes('--help=full') || arg.includes('--help-full') || arg.includes('-H')) {
    printHelpFull();
    return;
  }
  /* 入口菜单：使用者还没说清要算什么时，最该做的是把「能算什么」摆出来让他挑，
     而不是反问「你想计算什么」——问题会让人停下来想，菜单是扫一眼就能对上号的东西。
     判定顺序：显式菜单词 → 裸问号 → 全空白 → 无参数 → 帮助词。
     裸问号（`?` / `？`）走菜单而非帮助：问号在聊天里是「我不太确定你能不能做」的手势，
     答案就是那份能做什么的清单。 */
  if (arg[0] && isMenuWord(arg[0])) {
    printMenu();
    return;
  }
  if (arg[0] && isBareQuestion(arg[0])) {
    printMenu();
    return;
  }
  if (!arg.length || arg.every((a) => isBlank(a))) {
    printMenu();
    return;
  }
  if (arg.includes('--help') || arg.includes('-h') || (arg[0] && HELP_WORDS.includes(arg[0].toLowerCase()))) {
    printHelp();
    return;
  }

  if (arg[0] === '--version' || arg[0] === '-v') {
    console.log(VERSION_LINE);
    return;
  }

  if (arg[0] === '--list') {
    listAll();
    return;
  }

  if (arg[0] === '--search') {
    search(arg[1] ?? '');
    return;
  }

  /* 取值同时兼容「--out x」与「--out=x」两种写法（此前只认空格形式，
   *  写成 --out=output 会被静默忽略、文件落到当前目录） */
  const pick = (name: string): string | undefined => {
    const eqHit = arg.find((a) => a.startsWith(`--${name}=`));
    if (eqHit) return eqHit.slice(name.length + 3);
    const i = arg.indexOf(`--${name}`);
    return i >= 0 ? arg[i + 1] : undefined;
  };

  /**
   * 收集 `--k=v` 与 `--k v` 两种写法。此前只认等号形式，写成空格时值被当成 `'true'`：
   * 金额字段收到 'true' → 解析成 NaN/0，**不报错地算出 0**，比报错更危险
   * （`preservation-fee --amount 10000000` 会静默输出 0.00）。
   * 这里统一按「下一个 token 不以 -- 开头就当作值」处理，两种写法结果一致。
   */
  const collectFlags = (args: string[]): Record<string, string> => {
    const out: Record<string, string> = {};
    for (let i = 0; i < args.length; i += 1) {
      const a = args[i];
      if (!a.startsWith('--')) continue;
      const body = a.slice(2);
      const eq = body.indexOf('=');
      if (eq >= 0) {
        out[body.slice(0, eq)] = body.slice(eq + 1);
        continue;
      }
      const next = args[i + 1];
      if (next !== undefined && !next.startsWith('--')) {
        out[body] = next;
        i += 1;
      } else {
        out[body] = 'true';
      }
    }
    return out;
  };

  if (arg[0] === '--report') {
    const jsonPath = pick('report') ?? arg[1];
    await runReport(jsonPath, pick('format') ?? 'md', pick('out'));
    return;
  }

  /* cost-sheet 子命令：一页 A4 诉讼成本测算单（费用缺项可空） */
  if (arg[0] === 'cost-sheet') {
    const flags = collectFlags(arg.slice(1));
    const simple = 'simple' in flags;
    /* 默认简版：一页 A4 图 + 可复制 MD（内容与格式见 templates/cost-sheet-simple.md）。
       --full 才出完整版（加各费用占比条形图与法律依据全文）；--simple 出纯文本粘微信。 */
    const full = 'full' in flags;
    const out = pick('out');
    runCostSheet(flags, simple ? 'txt' : pick('format') ?? 'md,png', out, simple && !out, full);
    return;
  }

  const id = arg[0];
  runOne(id, collectFlags(arg.slice(1)));
}

main().catch((e) => {
  console.error(String(e));
  process.exit(1);
});
