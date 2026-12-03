#!/usr/bin/env node
/**
 * 通道探针（maint/tools/build-upload-set.mjs）
 * ============================================
 * 2026-12-03 结案：平台报 `17416: ready skill "X" cannot be overwritten by legacy latest`
 * 的病因是**同名**——技能库里已有同名技能处于就绪状态，zip 上传走 legacy 通道、不许覆盖它。
 * 与包体积、脚本、目录层级都无关：当时的四档探针里，前两档用新名字都装上了，
 * 后两档复用了第二个包的名字，才被同一守卫挡住。
 *
 * 正式件已把平台 name 统一为 `legal-calculator-suite`（`release/` 五件），
 * 不必再为"体积／层级"造探针。本脚本只留**最小通道探针**：一个不到 1 KB 的独立技能，
 * 用来回答唯一还值得问的问题——「这个入口／账号到底能不能导入任何技能」。
 *
 * 名字必须与技能库里已有的一切都不同（含正式件的 legal-calculator-suite），
 * 否则一上传就撞 17416，探针就失去意义；脚本先扫本机已装技能名做断言。
 *
 * 用法：node maint/tools/build-upload-set.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '../..');
const OUT = path.join(ROOT, 'release/upload');
const TMP = path.join(ROOT, '.uploadstage');
const HOME = process.env.HOME ?? '/root';
const SKILLS = path.join(HOME, '.codebuddy/skills');

const verSrc = fs.readFileSync(path.join(ROOT, 'src/core/version.ts'), 'utf8');
const pick = (k) => (verSrc.match(new RegExp(`export const ${k} = '([^']+)'`)) ?? [])[1];
const SLUG = pick('SLUG');

/* 探针名：与正式件区分开，避免"传探针把正式件的名字先占了" */
const NAME = 'lc-probe-min2';

const installed = new Set();
if (fs.existsSync(SKILLS)) {
  for (const d of fs.readdirSync(SKILLS)) {
    const f = path.join(SKILLS, d, 'SKILL.md');
    if (!fs.existsSync(f)) continue;
    const n = (fs.readFileSync(f, 'utf8').match(/^name:\s*(.+)$/m) ?? [])[1]?.trim().replace(/^"|"$/g, '');
    if (n) installed.add(n);
  }
}
if (installed.has(NAME)) throw new Error(`探针名 ${NAME} 已在技能库中，上传必撞 17416；请换名`);
if (NAME === SLUG) throw new Error('探针名不能与正式件同名');

fs.rmSync(TMP, { recursive: true, force: true });
fs.mkdirSync(TMP, { recursive: true });
fs.mkdirSync(OUT, { recursive: true });
for (const f of fs.readdirSync(OUT)) fs.unlinkSync(path.join(OUT, f));

fs.writeFileSync(
  path.join(TMP, 'SKILL.md'),
  `---
name: ${NAME}
description: 导入通道自检用最小技能，只回答一句固定文本，不执行任何脚本。当用户说「探针自检」时返回一行确认信息。
version: "1.0.0"
metadata:
  display_name: 导入探针（可删）
  display_description: 仅用于验证平台能否导入技能包，装完即可卸载。
  version: "1.0.0"
---

# 导入探针

被调用时只回复一行：\`probe ok\`。不读写文件、不联网、不执行命令。
`,
);

const zip = path.join(OUT, 'probe-min2.zip');
execFileSync('zip', ['-r', '-X', '-q', zip, 'SKILL.md'], { cwd: TMP, stdio: ['ignore', 'ignore', 'inherit'] });

const size = fs.statSync(zip).size;
const sha = crypto.createHash('sha256').update(fs.readFileSync(zip)).digest('hex');
fs.writeFileSync(path.join(OUT, 'SHA256SUMS-upload.txt'), `${sha}  probe-min2.zip\n`, 'utf8');

console.log('通道探针 → release/upload/');
console.log(`  probe-min2.zip  ${size} B  name=${NAME}`);
console.log('\n用法：传到装不上的那个平台。能装 → 通道正常，问题在包或重名；也装不上 → 换入口／查账号。');
console.log('装完记得删，它只是探针。');

fs.rmSync(TMP, { recursive: true, force: true });
