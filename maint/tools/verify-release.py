"""四件套版本串 + 结构核验。

版本号不写死：从 src/core/version.ts 读真源，避免进位后脚本还在验旧版本（曾把 1.15.3 读成"通过"）。
"""
import zipfile, re, os, glob

ROOT = r'E:/Downloads/SKILL技能/legal-calculator'
R = os.path.join(ROOT, 'release')

# 版本真源：src/core/version.ts
vt = open(os.path.join(ROOT, 'src/core/version.ts'), encoding='utf-8').read()
VERSION = re.search(r"export const VERSION = '([0-9.]+)'", vt).group(1)
print('真源版本:', VERSION)

# 定位当前版本的四件包（目录名里的日期不写死）
cands = glob.glob(os.path.join(R, f'法律计算器大全_v{VERSION}_*_(legal-calculator-suite).skill'))
assert len(cands) == 1, f'当前版本 .skill 应恰好 1 个，实际 {len(cands)}: {cands}'
base = cands[0][:-len('.skill')]
print('核验包:', os.path.basename(base))
for ext in ['.skill', '.zip', '.html', '-src.zip']:
    assert os.path.exists(base + ext), '缺件: ' + ext

# 1) .skill 包：顶层目录、frontmatter version、lib 派生物
z = zipfile.ZipFile(base + '.skill')
names = z.namelist()
tops = sorted(set(n.split('/')[0] for n in names))
sk = [n for n in names if n.endswith('SKILL.md')][0]
txt = z.read(sk).decode('utf-8', 'replace')
ver = re.search(r'^version:\s*([0-9.]+)', txt, re.M).group(1)
print('.skill 顶层:', tops, '| SKILL version:', ver)
assert tops == ['legal-calculator-suite'], tops
assert ver == VERSION, f'.skill version={ver} 应为 {VERSION}'
lv = [n for n in names if n.endswith('lib/version.mjs')]
if lv:
    lvv = re.search(r'VERSION\s*=\s*[\'"]([0-9.]+)[\'"]', z.read(lv[0]).decode()).group(1)
    print('  lib/version.mjs:', lvv)
    assert lvv == VERSION, f'lib/version.mjs={lvv} 应为 {VERSION}'

# 2) 通用 zip：SKILL.md 在包根、frontmatter version
z2 = zipfile.ZipFile(base + '.zip')
n2 = z2.namelist()
assert 'SKILL.md' in n2, '通用包 SKILL.md 不在包根'
t2 = z2.read('SKILL.md').decode('utf-8', 'replace')
v2 = re.search(r'^version:\s*"?([0-9.]+)"?', t2, re.M).group(1)
print('通用包 SKILL.md 在包根: True | version:', v2)
assert v2 == VERSION, f'通用包 version={v2} 应为 {VERSION}'

# 3) 单文件 html 版本串：只允许当前版本
h = open(base + '.html', encoding='utf-8', errors='replace').read()
vers = sorted(set(re.findall(r'1\.15\.\d+', h)))
print('html 版本串:', vers)
assert vers == [VERSION], f'html 版本串 {vers} 应为 [{VERSION}]'

# 4) SHA256SUMS
sums = os.path.join(R, 'SHA256SUMS.txt')
assert os.path.exists(sums), '缺 SHA256SUMS.txt'
cnt = sum(1 for ln in open(sums, encoding='utf-8') if ln.strip())
print('SHA256SUMS 行数:', cnt)
assert cnt == 4, f'SHA256SUMS 应 4 行，实际 {cnt}'

print(f'\n四件套核验通过：全部 v{VERSION}，四件齐全，校验清单 4 行')
