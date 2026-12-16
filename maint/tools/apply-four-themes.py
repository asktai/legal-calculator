"""
把资料库《四主题实现说明.md》的四套主题移植回源码。
四主题：墨绿 teal（默认 :root）／紫 violet／红 crimson／灰金夜间 gold。
切换：右侧把手 + 四色标，data-theme 挂在 html 上，localStorage 键 lc-theme。
参照：www.workbuddy.cn/space/d/h0p6IeVWHGpfGu4ekmozY8

运行：python maint/tools/apply-four-themes.py
幂等：重复运行会断言"已应用"，不会二次改写。
"""
import io, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
IDX = os.path.join(ROOT, 'src', 'index.css')
MOB = os.path.join(ROOT, 'src', 'mobile.css')


def read(p):
    return io.open(p, encoding='utf-8').read()


def write(p, s):
    io.open(p, 'w', encoding='utf-8', newline='').write(s)


def rep(s, old, new, cnt=None, label=''):
    """精确替换并断言命中次数；cnt=None 表示至少 1 次。"""
    n = s.count(old)
    if n == 0:
        raise SystemExit(f'[FAIL] 未找到：{label or old[:60]!r}')
    if cnt is not None and n != cnt:
        raise SystemExit(f'[FAIL] {label or old[:40]!r} 命中 {n} 次，预期 {cnt}')
    return s.replace(old, new)


# ─────────────────────────────────────────────────────────
# 1. index.css：:root 换墨绿 + 补齐拆分变量；追加三套 data-theme；补 input 全局规则
# ─────────────────────────────────────────────────────────
css = read(IDX)

if 'html[data-theme="violet"]' in css:
    print('index.css 已含四主题，跳过（幂等）')
else:
    old_root = """:root {
  --bg: #f6f7fb;
  --surface: #ffffff;
  --surface-2: #fafbfd;
  --border: #e4e7ec;
  --border-strong: #d0d5dd;
  --text: #101828;
  --text-2: #475467;
  --text-3: #98a2b3;
  --primary: #5b3df5;
  --primary-soft: #f1edff;
  --primary-hover: #4a2fd8;
  --danger: #d92d20;
  --danger-soft: #fef3f2;
  /* 标的额卡片专用柔红系：跟主紫并置不刺眼 */
  --rose-bg: #fff6f7;
  --rose-border: #f0aeb8;
  --rose-line: #e3778c;
  --rose-ink: #b84b60;
  --success: #039855;
  --success-soft: #ecfdf3;
  --warn: #b54708;
  --warn-soft: #fffaeb;
"""
    new_root = """/* ── 四主题皮肤：墨绿 teal（默认）／紫 violet／红 crimson／灰金夜间 gold
   变量拆分原则：底色与文字色分离（--primary 底色 / --primary-ink 文字 / --on-primary 底上字），
   渐变中段用 --brand-2 不用 hover 色；灰金覆盖全部变量含语义色。详见资料库《四主题实现说明》。 */
:root {
  /* 基底 8 */
  --bg: #f6f7fb;
  --surface: #ffffff;
  --surface-2: #fafbfd;
  --border: #e4e7ec;
  --border-strong: #d0d5dd;
  --text: #101828;
  --text-2: #475467;
  --text-3: #98a2b3;
  /* 主色 6 —— 墨绿（默认） */
  --primary: #0f766e;
  --primary-soft: #ecfdf5;
  --primary-hover: #0d6459;
  --primary-ink: #0f766e;
  --primary-line: #0f766e;
  --on-primary: #ffffff;
  /* 品牌 10 */
  --brand-1: #14b8a6;
  --brand-2: #0d6459;
  --brand-3: #115e59;
  --brand-light: #2dd4bf;
  --brand-line: #99f6e4;
  --brand-deep: #134e4a;
  --brand-wash: #f0fdfa;
  --brand-unit: #0d9488;
  --brand-ink: #115e59;
  --on-brand: #ffffff;
  /* 三个 tint */
  --tint-warm: #fffdf6;
  --tint-cool: #eef2ff;
  --tint-cream: #fff9e6;
  /* 语义状态色 11 */
  --danger: #d92d20;
  --danger-soft: #fef3f2;
  --success: #039855;
  --success-soft: #ecfdf3;
  --warn: #b54708;
  --warn-soft: #fffaeb;
  --warn-line: #fedf89;
  --rose-bg: #fff6f7;
  --rose-border: #f0aeb8;
  --rose-line: #e3778c;
  --rose-ink: #b84b60;
  /* 扩展：报告中心金边 */
  --gold: #b8860b;
"""
    css = rep(css, old_root, new_root, 1, ':root 变量块')

    # 三套主题覆盖 + 全局 input 规则，插在 :root 之后
    anchor = """  --sidebar-w: 288px;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Hiragino Sans GB',
    'Microsoft YaHei', 'Source Han Sans SC', sans-serif;
}
"""
    themes = anchor + """
/* ── 紫 violet（原设计值）── */
html[data-theme="violet"] {
  --primary:#5b3df5; --primary-soft:#f1edff; --primary-hover:#4a2fd8;
  --primary-ink:#5b3df5; --primary-line:#5b3df5; --on-primary:#fff;
  --brand-1:#6c4df6; --brand-2:#4a2fd8; --brand-3:#3730a3;
  --brand-light:#8b5cf6; --brand-line:#ddd6fe; --brand-deep:#4c1d95;
  --brand-wash:#f5f3ff; --brand-unit:#6366f1; --brand-ink:#3730a3; --on-brand:#fff;
}
/* ── 红 crimson（克制版：红只在实底块出现，渐变两端压深）── */
html[data-theme="crimson"] {
  --primary:#b42318; --primary-soft:#fdf4f3; --primary-hover:#96180f;
  --primary-ink:#a32118; --primary-line:#d8a49e; --on-primary:#fff;
  --brand-1:#8f2a20; --brand-2:#5e1710; --brand-3:#3f0f0a;
  --brand-light:#c4553f; --brand-line:#f0cfc8; --brand-deep:#5c1710;
  --brand-wash:#fdf6f5; --brand-unit:#b42318; --brand-ink:#8f2018; --on-brand:#fff;
  --tint-warm:#fffaf6; --tint-cool:#f7f4f2; --tint-cream:#fdf6ec;
}
/* ── 灰金夜间 gold（灰为主、金为饰；底色用中性偏暖深灰不用纯黑）── */
html[data-theme="gold"] {
  --bg:#1b1b1e; --surface:#232326; --surface-2:#2a2a2e;
  --border:#38383f; --border-strong:#4b4b54;
  --text:#e9e6e0; --text-2:#aca79f; --text-3:#7d7973;
  /* 金：实底较深，配深字 */
  --primary:#b8934f; --on-primary:#17150f; --primary-soft:#2c2517;
  --primary-hover:#c9a961; --primary-ink:#d9b978; --primary-line:#5e4c2a;
  /* 大面积渐变：深古铜，配暖白字 */
  --brand-1:#8a6c33; --brand-2:#6b5220; --brand-3:#3d2d10; --on-brand:#f5ebd8;
  --brand-light:#e2c992; --brand-line:#4d3f24; --brand-deep:#2b2214;
  --brand-wash:#241f16; --brand-unit:#d9b978; --brand-ink:#e2c992;
  --tint-warm:#221e16; --tint-cool:#1e1e22; --tint-cream:#282113;
  /* 语义色随夜间翻转，否则浅粉警告条在暗底上更刺眼 */
  --danger:#f0645a; --danger-soft:#2e1a18;
  --success:#4ade80; --success-soft:#16281c;
  --warn:#f0a92e; --warn-soft:#2b2314; --warn-line:#5e4c2a;
  --rose-bg:#281a1c; --rose-border:#5c373c; --rose-line:#8b5560; --rose-ink:#f0a8b4;
  --gold:#b8934f;
  color-scheme: dark;
}
/* 全局控件底色：容器有背景但 input 自身没有时，夜间会露白块 */
input, textarea, select {
  background: var(--surface);
  color: var(--text);
  border-color: var(--border-strong);
}
"""
    css = rep(css, anchor, themes, 1, '主题覆盖块锚点')

    # 硬编码色 → 变量
    pairs = [
        ('background: linear-gradient(135deg, #6c4df6, #4a2fd8);\n  color: #fff;',
         'background: linear-gradient(135deg, var(--brand-1), var(--brand-2));\n  color: var(--on-brand);', 'brand-mark'),
        ('var(--gold, #b8860b)', 'var(--gold)', 'gold fallback'),
        ('linear-gradient(135deg, #fff9e6, #fffdf6)', 'linear-gradient(135deg, var(--tint-cream), var(--tint-warm))', 'srq bg'),
        ('linear-gradient(135deg, #f3e8ff, #fffdf6)', 'linear-gradient(135deg, var(--primary-soft), var(--tint-warm))', 'srq hover'),
        ('var(--primary-2, #6d28d9)', 'var(--primary-ink)', 'primary-2 fallback'),
        ('background: #f3e8ff;', 'background: var(--primary-soft);', 'srq count bg'),
        ("""background: linear-gradient(135deg, #6c4df6 0%, #4a2fd8 60%, #3730a3 100%);
  border-radius: 16px;
  padding: 32px 36px;
  color: #fff;""",
         """background: linear-gradient(135deg, var(--brand-1) 0%, var(--brand-2) 60%, var(--brand-3) 100%);
  border-radius: 16px;
  padding: 32px 36px;
  color: var(--on-brand);""", 'hero'),
        ('linear-gradient(135deg, #f5f3ff 0%, #eef2ff 100%)', 'linear-gradient(135deg, var(--brand-wash), var(--tint-cool))', 'result-hero bg'),
        ('border: 1px solid #ddd6fe;', 'border: 1px solid var(--brand-line);', 'result-hero border'),
        ('color: #5b21b6;', 'color: var(--brand-ink);', 'result label'),
        ('color: #3730a3;', 'color: var(--brand-deep);', 'result value'),
        ('color: #6366f1;', 'color: var(--brand-unit);', 'result unit'),
        ('color: #6d28d9;', 'color: var(--brand-ink);', 'result sub'),
        ('border: 1px solid #fedf89;', 'border: 1px solid var(--warn-line);', 'disclaimer border'),
        ('border: 1px solid #fde68a;', 'border: 1px solid var(--brand-light);', 'fab border'),
        ("""background: linear-gradient(135deg, #6d28d9, #8b5cf6);
    color: #fff;""",
         """background: linear-gradient(135deg, var(--brand-1), var(--brand-2));
    color: var(--on-primary);""", 'fab bg'),
        ('box-shadow: 0 6px 20px rgba(76, 29, 149, 0.4);', 'box-shadow: 0 6px 20px rgba(0, 0, 0, 0.28);', 'fab shadow'),
        ('background: #fde68a;\n    color: #4c1d95;', 'background: var(--brand-light);\n    color: var(--brand-deep);', 'fab count'),
        ('var(--bg-soft, #faf9fd)', 'var(--surface-2)', 'bg-soft fallback'),
        ('background: #fff1f4;', 'background: var(--rose-bg);', 'qa-chip bg'),
        ('background: #fff0f2;', 'background: var(--rose-bg);', 'qa bg'),
    ]
    for old, new, label in pairs:
        css = rep(css, old, new, None, label)

    # 白底统一到 surface（浅色主题下值仍是白，视觉不变；夜间不再露白块）
    n1 = css.count('background: #fff;')
    n2 = css.count('background-color: #fff;')
    css = css.replace('background: #fff;', 'background: var(--surface);')
    css = css.replace('background-color: #fff;', 'background-color: var(--surface);')
    write(IDX, css)
    print(f'index.css 完成：四主题块 + {len(pairs)} 处变量替换 + 白底 {n1+n2} 处')

# ─────────────────────────────────────────────────────────
# 2. mobile.css：门面页紫金变量改为跟随主主题变量，硬编码品牌色变量化
# ─────────────────────────────────────────────────────────
mob = read(MOB)
if '--ml-primary: var(--primary)' in mob:
    print('mobile.css 已跟随主题，跳过（幂等）')
else:
    old_mv = """:root {
  --ml-bg: #faf8f4;
  --ml-surface: #ffffff;
  --ml-ink: #2b2440;
  --ml-ink-2: #6b6480;
  --ml-primary: #7c3aed;
  --ml-primary-2: #6d28d9;
  --ml-gold: #b8860b;
  --ml-border: #ece7f3;
  --ml-radius: 14px;
}"""
    new_mv = """:root {
  /* 门面页变量跟随主四主题，切主题时英雄区/按钮/金标一起换色 */
  --ml-bg: var(--bg);
  --ml-surface: var(--surface);
  --ml-ink: var(--text);
  --ml-ink-2: var(--text-2);
  --ml-primary: var(--brand-1);
  --ml-primary-2: var(--brand-deep);
  --ml-gold: var(--brand-light);
  --ml-border: var(--border);
  --ml-radius: 14px;
}"""
    mob = rep(mob, old_mv, new_mv, 1, 'mobile 变量块')
    mpairs = [
        ('linear-gradient(160deg, #4c1d95 0%, #6d28d9 55%, #8b5cf6 100%)',
         'linear-gradient(160deg, var(--brand-3) 0%, var(--brand-2) 55%, var(--brand-1) 100%)', 'ml hero'),
        ('box-shadow: 0 8px 28px rgba(76, 29, 149, 0.25);',
         'box-shadow: 0 8px 28px rgba(0, 0, 0, 0.25);', 'ml shadow'),
        ('color: #faf5ff;', 'color: var(--on-brand);', 'ml hero text'),
        ('border: 1.5px solid #fde68a;', 'border: 1.5px solid var(--brand-light);', 'ml gold border'),
        ('color: #fde68a;', 'color: var(--brand-light);', 'ml gold text'),
        ('border-color: #d8c7f7;', 'border-color: var(--brand-line);', 'ml brand line 1'),
        ('border: 1px solid #d8c7f7;', 'border: 1px solid var(--brand-line);', 'ml brand line 2'),
        ('background: #f7f3ff;', 'background: var(--brand-wash);', 'ml wash'),
        ('background: #f1eafe;', 'background: var(--tint-cool);', 'ml cool'),
        ('color: #a29bb0;', 'color: var(--text-3);', 'ml muted'),
        ('background: #fff9e6;', 'background: var(--tint-cream);', 'ml cream'),
    ]
    for old, new, label in mpairs:
        mob = rep(mob, old, new, None, label)
    n = mob.count('background: #fff;') + mob.count('background-color: #fff;')
    mob = mob.replace('background: #fff;', 'background: var(--surface);')
    mob = mob.replace('background-color: #fff;', 'background-color: var(--surface);')
    write(MOB, mob)
    print(f'mobile.css 完成：变量跟随 + {len(mpairs)} 处替换 + 白底 {n} 处')

print('DONE')
