/**
 * 报告的「渲染 / 表格化」部分（从 report.ts 拆出）：
 * Markdown、纯文本、HTML、Word(.doc)、Sheets 表格、HTML 工作簿。
 * 纯函数，不依赖 DOM（buildHtmlWorkbook 只构造 Blob）。
 */
import type { CalcValues, CalculatorDef } from './types';
import { isSharedField } from './compare';
import { money } from './format';
import { PRODUCT_NAME } from './version';
import { buildXlsx } from './xlsxLite';
import type { ResolvedReport, SheetRow } from './report';
import { metaRows, partiesBySide } from './report';

/* ────────────── Markdown ────────────── */

function mdTable(headers: string[], rows: string[][]): string {
  const esc = (s: string) => String(s).replace(/\|/g, '\\|').replace(/\n/g, '<br>');
  const head = `| ${headers.map(esc).join(' | ')} |`;
  const sep = `| ${headers.map(() => '---').join(' | ')} |`;
  const body = rows.map((r) => `| ${r.map(esc).join(' | ')} |`).join('\n');
  return [head, sep, body].join('\n');
}

/** 参数表格行：只包含当前可见字段 */
function paramRows(def: CalculatorDef, values: CalcValues): string[][] {
  const rows: string[][] = [];
  for (const f of def.fields) {
    if (f.visibleWhen && !f.visibleWhen(values)) continue;
    const raw = values[f.key];
    let display: string;
    if (f.type === 'switch') {
      display = raw === true || raw === 'true' ? '是' : '否';
    } else if (f.type === 'select') {
      display = f.options?.find((o) => String(o.value) === String(raw))?.label ?? String(raw ?? '');
    } else {
      display = String(raw ?? '');
    }
    rows.push([f.label, display + (f.unit ? ` ${f.unit}` : '')]);
  }
  return rows;
}

export function reportToMarkdown(r: ResolvedReport): string {
  const { options, items } = r;
  const L: string[] = [];

  L.push(`# ${options.title}`, '');

  const meta: string[] = [];
  if (options.subject) meta.push(`**项目 / 客户**：${options.subject}`);
  if (options.author) meta.push(`**编制人**：${options.author}`);
  meta.push(`**日期**：${options.date}`);
  L.push(meta.join('　|　'), '');

  if (options.summary?.trim()) {
    L.push('## 总体说明', '', options.summary.trim(), '');
  }

  if (items.length === 0) {
    L.push('> 尚未选择任何计算项目。', '');
  }

  if (items.length > 1) {
    L.push('## 测算概览', '');
    L.push(
      mdTable(
        ['序号', '项目名称', '我方', '对方', '时间', '项目人', '代理人', '结果项', '结果数值'],
        items.map((it, i) => [
          String(i + 1),
          it.title,
          partiesBySide(it.parties, 'us'),
          partiesBySide(it.parties, 'opposite'),
          it.date ?? '',
          it.owner ?? '',
          it.agent ?? '',
          it.output.main.label,
          `${it.output.main.value}${it.output.main.unit ? ' ' + it.output.main.unit : ''}`,
        ]),
      ),
      '',
    );
  }

  items.forEach((it, idx) => {
    L.push(`## ${idx + 1}. ${it.title}`, '');
    L.push(`> ${it.def.summary}`, '');

    const mRows = metaRows(it);
    if (mRows.length) {
      L.push(mdTable(['项目档案', ''], mRows), '');
    }

    // 多方案比对：先给对比表，再给每个方案的明细
    if (it.comparison) {
      const c = it.comparison;
      const headers = ['对比项', ...c.options.map((o) => o.name)];
      const rows: string[][] = [];
      rows.push([`${c.options[0]?.mainLabel ?? '结果'}`, ...c.options.map((o) => `${o.mainValue}${o.mainUnit ? ' ' + o.mainUnit : ''}`)]);
      if (c.comparable && !c.uniform) {
        rows.push([
          '与最低方案差额',
          ...c.options.map((o) =>
            o.amount === null ? '—' : o.amount === c.min ? '基准（最低）' : `+${money(o.amount - (c.min ?? 0))}`,
          ),
        ]);
      }
      for (const f of it.def.fields) {
        if (isSharedField(it.def, f.key)) continue;
        const vals = c.options.map((o) => o.values[f.key]);
        const show = (v: CalcValues[string]) =>
          f.type === 'switch'
            ? v === true || v === 'true'
              ? '是'
              : '否'
            : f.type === 'select'
              ? (f.options?.find((o) => String(o.value) === String(v))?.label ?? String(v ?? ''))
              : `${String(v ?? '')}${f.unit ? ' ' + f.unit : ''}`;
        rows.push([f.label, ...vals.map(show)]);
      }
      L.push('### 方案对比', '', mdTable(headers, rows), '');
      if (c.comparable && !c.uniform) {
        L.push(`> 最大差额 **${money((c.max ?? 0) - (c.min ?? 0))}**，最低方案为「${c.options.find((o) => o.amount === c.min)?.name}」。`, '');
      }
      if (options.includeSteps) {
        for (const o of c.options) {
          if (!o.steps.length) continue;
          L.push(
            `#### ${o.name} 计算明细`,
            '',
            mdTable(['步骤', '计算过程'], o.steps.map((x) => [x.label, x.value])),
            '',
          );
        }
      }
      if (it.note) L.push('### 结论备注', '', it.note, '');
      if (options.includeBasis && it.output.basis.length) {
        L.push('### 法律依据', '');
        it.output.basis.forEach((b) => L.push(`- **${b.law}${b.article ? ` ${b.article}` : ''}**：${b.text}`));
        L.push('');
      }
      if (options.includeTips && it.output.tips?.length) {
        L.push('### 实务提示', '');
        it.output.tips.forEach((t) => L.push(`- ${t}`));
        L.push('');
      }
      return;
    }

    // 主结果
    L.push(`### 计算结果`, '');
    L.push(`**${it.output.main.label}：${it.output.main.value}${it.output.main.unit ? ' ' + it.output.main.unit : ''}**`);
    if (it.output.main.sub) L.push('', `> ${it.output.main.sub}`);
    L.push('');

    if (it.output.blocks?.length) {
      L.push(
        mdTable(
          ['项目', '数值'],
          it.output.blocks.map((b) => [b.label, `${b.value}${b.unit ? ' ' + b.unit : ''}${b.sub ? `（${b.sub}）` : ''}`]),
        ),
        '',
      );
    }

    if (options.includeParams) {
      const rows = paramRows(it.def, it.values);
      if (rows.length) {
        L.push('### 输入参数', '', mdTable(['参数', '取值'], rows), '');
      }
    }

    if (options.includeSteps && it.output.steps.length) {
      L.push(
        '### 计算明细',
        '',
        mdTable(
          ['步骤', '计算过程'],
          it.output.steps.map((s) => [s.label, s.value + (s.note ? `　*${s.note}*` : '')]),
        ),
        '',
      );
    }

    if (it.note) {
      L.push('### 结论备注', '', it.note, '');
    }

    if (options.includeBasis && it.output.basis.length) {
      L.push('### 法律依据', '');
      it.output.basis.forEach((b) => {
        L.push(`- **${b.law}${b.article ? ` ${b.article}` : ''}**：${b.text}`);
      });
      L.push('');
    }

    if (options.includeTips && it.output.tips?.length) {
      L.push('### 实务提示', '');
      it.output.tips.forEach((t) => L.push(`- ${t}`));
      L.push('');
    }
  });

  L.push('---', '');
  L.push(
    `> **免责声明**：本报告由${PRODUCT_NAME}工具自动生成，计算结果基于上述输入参数与现行法律法规的一般性规则，仅供参考，不构成法律意见。个案处理请结合当地最新规定、司法实践口径与专业判断。`,
    '',
  );

  return L.join('\n');
}

/** 精简纯文本版：适合微信 / 钉钉 / 飞书直接粘贴 */
export function reportToPlainText(r: ResolvedReport): string {
  const { options, items } = r;
  const L: string[] = [];
  L.push(`【${options.title}】`);
  if (options.subject) L.push(`项目：${options.subject}`);
  L.push(`日期：${options.date}`);
  L.push('');
  if (options.summary?.trim()) L.push(options.summary.trim(), '');
  items.forEach((it, i) => {
    L.push(`${i + 1}. ${it.title}`);
    metaRows(it).forEach((m) => L.push(`   [${m[0]}] ${m[1]}`));
    L.push(`   ${it.output.main.label}：${it.output.main.value}${it.output.main.unit ? ' ' + it.output.main.unit : ''}`);
    if (it.output.main.sub) L.push(`   ${it.output.main.sub}`);
    if (it.output.blocks?.length) {
      it.output.blocks.slice(0, 4).forEach((b) => {
        L.push(`   · ${b.label}：${b.value}${b.unit ? ' ' + b.unit : ''}`);
      });
    }
    if (it.note) L.push(`   备注：${it.note}`);
    L.push('');
  });
  L.push(`（本结果由${PRODUCT_NAME}生成，仅供参考，不构成法律意见。）`);
  return L.join('\n');
}

/* ────────────── HTML ────────────── */

const HTML_STYLE = `
  body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI','PingFang SC','Microsoft YaHei',sans-serif;
    line-height:1.7;color:#101828;max-width:900px;margin:0 auto;padding:36px 28px;background:#fff;}
  h1{font-size:25px;margin:0 0 10px;letter-spacing:-.4px;}
  h2{font-size:18px;margin:30px 0 12px;padding-bottom:8px;border-bottom:2px solid #5b3df5;color:#3730a3;}
  h3{font-size:14px;margin:20px 0 8px;color:#475467;}
  .meta{color:#667085;font-size:13px;margin-bottom:24px;}
  .summary{background:#f9fafb;border-left:3px solid #5b3df5;padding:12px 16px;margin:16px 0;font-size:14px;}
  blockquote{margin:8px 0;padding:8px 14px;background:#f5f3ff;border-left:3px solid #8b5cf6;
    color:#5b21b6;font-size:13px;}
  .hero{background:linear-gradient(135deg,#f5f3ff,#eef2ff);border:1px solid #ddd6fe;border-radius:10px;
    padding:18px 20px;margin:14px 0;}
  .hero-label{font-size:13px;color:#5b21b6;font-weight:600;margin-bottom:6px;}
  .hero-value{font-size:26px;font-weight:700;color:#3730a3;letter-spacing:-.5px;}
  .hero-sub{font-size:12px;color:#6d28d9;margin-top:6px;}
  table{width:100%;border-collapse:collapse;margin:10px 0 18px;font-size:13px;}
  th{background:#f9fafb;text-align:left;padding:8px 10px;border:1px solid #e4e7ec;font-weight:600;color:#475467;}
  td{padding:8px 10px;border:1px solid #e4e7ec;vertical-align:top;}
  tr.emph td{color:#5b3df5;font-weight:600;}
  .basis{background:#f9fafb;border-left:3px solid #5b3df5;padding:10px 14px;margin-bottom:8px;font-size:12.5px;color:#475467;}
  .basis b{color:#5b3df5;}
  ul{padding-left:20px;font-size:13px;color:#475467;}
  li{margin-bottom:6px;}
  table.meta-table{width:auto;min-width:340px;margin:12px 0 16px;}
  table.meta-table td{padding:5px 12px;font-size:12.5px;}
  table.meta-table td.mk{width:88px;color:#667085;background:#f9fafb;font-weight:600;}
  .footnote{margin-top:34px;padding-top:14px;border-top:1px solid #e4e7ec;font-size:11.5px;color:#98a2b3;}
  @media print{body{padding:0;max-width:none;}h2{page-break-after:avoid;}table{page-break-inside:avoid;}}
`;

function escHtml(s: string): string {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/** 生成报告正文 HTML 片段（不含 <html> 外壳） */
export function reportToHtmlBody(r: ResolvedReport): string {
  const { options, items } = r;
  const P: string[] = [];

  P.push(`<h1>${escHtml(options.title)}</h1>`);
  const meta: string[] = [];
  if (options.subject) meta.push(`项目 / 客户：${escHtml(options.subject)}`);
  if (options.author) meta.push(`编制人：${escHtml(options.author)}`);
  meta.push(`日期：${escHtml(options.date)}`);
  P.push(`<div class="meta">${meta.join('　|　')}</div>`);

  if (options.summary?.trim()) {
    P.push(`<div class="summary">${escHtml(options.summary).replace(/\n/g, '<br>')}</div>`);
  }

  if (items.length > 1) {
    P.push('<h2>测算概览</h2>');
    P.push(
      `<table><thead><tr><th>序号</th><th>项目名称</th><th>我方</th><th>对方</th><th>时间</th><th>项目人</th><th>代理人</th><th>结果项</th><th>结果数值</th></tr></thead><tbody>${items
        .map(
          (it, i) =>
            `<tr><td>${i + 1}</td><td>${escHtml(it.title)}</td><td>${escHtml(
              partiesBySide(it.parties, 'us'),
            )}</td><td>${escHtml(partiesBySide(it.parties, 'opposite'))}</td><td>${escHtml(it.date ?? '')}</td><td>${escHtml(
              it.owner ?? '',
            )}</td><td>${escHtml(it.agent ?? '')}</td><td>${escHtml(it.output.main.label)}</td><td><b>${escHtml(
              it.output.main.value,
            )}${it.output.main.unit ? ' ' + escHtml(it.output.main.unit) : ''}</b></td></tr>`,
        )
        .join('')}</tbody></table>`,
    );
  }

  items.forEach((it, idx) => {
    P.push(`<h2>${idx + 1}. ${escHtml(it.title)}</h2>`);
    P.push(`<blockquote>${escHtml(it.def.summary)}</blockquote>`);

    const mRows = metaRows(it);
    if (mRows.length) {
      P.push(
        `<table class="meta-table"><tbody>${mRows
          .map(
            (r) =>
              `<tr><td class="mk">${escHtml(r[0])}</td><td>${escHtml(r[1])}</td></tr>`,
          )
          .join('')}</tbody></table>`,
      );
    }

    // 多方案比对：先出对比表，再列各方案明细
    if (it.comparison) {
      const c = it.comparison;
      const head = `<tr><th>对比项</th>${c.options.map((o) => `<th>${escHtml(o.name)}</th>`).join('')}</tr>`;
      const bodyRows: string[] = [];
      bodyRows.push(
        `<tr><td><b>${escHtml(c.options[0]?.mainLabel ?? '结果')}</b></td>${c.options
          .map((o) => `<td><b>${escHtml(o.mainValue)}${o.mainUnit ? ' ' + escHtml(o.mainUnit) : ''}</b></td>`)
          .join('')}</tr>`,
      );
      if (c.comparable && !c.uniform) {
        bodyRows.push(
          `<tr><td>与最低方案差额</td>${c.options
            .map((o) =>
              o.amount === null
                ? '<td>—</td>'
                : o.amount === c.min
                  ? '<td>基准（最低）</td>'
                  : `<td style="color:#d92d20">+${money(o.amount - (c.min ?? 0))}</td>`,
            )
            .join('')}</tr>`,
        );
      }
      for (const f of it.def.fields) {
        if (isSharedField(it.def, f.key)) continue;
        const vals = c.options.map((o) => o.values[f.key]);
        const show = (v: CalcValues[string]) =>
          f.type === 'switch'
            ? v === true || v === 'true'
              ? '是'
              : '否'
            : f.type === 'select'
              ? (f.options?.find((o) => String(o.value) === String(v))?.label ?? String(v ?? ''))
              : `${String(v ?? '')}${f.unit ? ' ' + f.unit : ''}`;
        bodyRows.push(`<tr><td>${escHtml(f.label)}</td>${vals.map((v) => `<td>${escHtml(show(v))}</td>`).join('')}</tr>`);
      }
      P.push('<h3>方案对比</h3>', `<table><thead>${head}</thead><tbody>${bodyRows.join('')}</tbody></table>`);
      if (c.comparable && !c.uniform) {
        P.push(
          `<blockquote>最大差额 <b>${money((c.max ?? 0) - (c.min ?? 0))}</b>，最低方案为「${escHtml(
            c.options.find((o) => o.amount === c.min)?.name ?? '',
          )}」。</blockquote>`,
        );
      }
      if (options.includeSteps) {
        for (const o of c.options) {
          if (!o.steps.length) continue;
          P.push(
            `<h3>${escHtml(o.name)} 计算明细</h3>`,
            `<table><thead><tr><th style="width:38%">步骤</th><th>计算过程</th></tr></thead><tbody>${o.steps
              .map((x) => `<tr><td>${escHtml(x.label)}</td><td>${escHtml(x.value)}</td></tr>`)
              .join('')}</tbody></table>`,
          );
        }
      }
      if (it.note) P.push('<h3>结论备注</h3>', `<p>${escHtml(it.note)}</p>`);
      if (options.includeBasis && it.output.basis.length) {
        P.push('<h3>法律依据</h3>', '<ul>', ...it.output.basis.map((b) => `<li><b>${escHtml(b.law)}${b.article ? ' ' + escHtml(b.article) : ''}</b>：${escHtml(b.text)}</li>`), '</ul>');
      }
      if (options.includeTips && it.output.tips?.length) {
        P.push('<h3>实务提示</h3>', '<ul>', ...it.output.tips.map((t) => `<li>${escHtml(t)}</li>`), '</ul>');
      }
      return;
    }

    P.push('<div class="hero">');
    P.push(`<div class="hero-label">${escHtml(it.output.main.label)}</div>`);
    P.push(
      `<div class="hero-value">${escHtml(it.output.main.value)}${
        it.output.main.unit ? ` <span style="font-size:14px">${escHtml(it.output.main.unit)}</span>` : ''
      }</div>`,
    );
    if (it.output.main.sub) P.push(`<div class="hero-sub">${escHtml(it.output.main.sub)}</div>`);
    P.push('</div>');

    if (it.output.blocks?.length) {
      P.push(
        `<table><thead><tr><th>项目</th><th>数值</th></tr></thead><tbody>${it.output.blocks
          .map(
            (b) =>
              `<tr><td>${escHtml(b.label)}</td><td>${escHtml(b.value)}${
                b.unit ? ' ' + escHtml(b.unit) : ''
              }${b.sub ? `<br><span style="color:#98a2b3;font-size:11px">${escHtml(b.sub)}</span>` : ''}</td></tr>`,
          )
          .join('')}</tbody></table>`,
      );
    }

    if (options.includeParams) {
      const rows = paramRows(it.def, it.values);
      if (rows.length) {
        P.push(
          '<h3>输入参数</h3>',
          `<table><thead><tr><th>参数</th><th>取值</th></tr></thead><tbody>${rows
            .map((r2) => `<tr><td>${escHtml(r2[0])}</td><td>${escHtml(r2[1])}</td></tr>`)
            .join('')}</tbody></table>`,
        );
      }
    }

    if (options.includeSteps && it.output.steps.length) {
      P.push(
        '<h3>计算明细</h3>',
        `<table><thead><tr><th style="width:38%">步骤</th><th>计算过程</th></tr></thead><tbody>${it.output.steps
          .map(
            (s) =>
              `<tr class="${s.emphasis ? 'emph' : ''}"><td>${escHtml(s.label)}</td><td>${escHtml(s.value)}${
                s.note ? `<br><span style="color:#98a2b3;font-size:11px">${escHtml(s.note)}</span>` : ''
              }</td></tr>`,
          )
          .join('')}</tbody></table>`,
      );
    }

    if (it.note) P.push('<h3>结论备注</h3>', `<p style="font-size:13.5px">${escHtml(it.note).replace(/\n/g, '<br>')}</p>`);

    if (options.includeBasis && it.output.basis.length) {
      P.push('<h3>法律依据</h3>');
      it.output.basis.forEach((b) => {
        P.push(
          `<div class="basis"><b>${escHtml(b.law)}${b.article ? ' ' + escHtml(b.article) : ''}</b><br>${escHtml(b.text)}</div>`,
        );
      });
    }

    if (options.includeTips && it.output.tips?.length) {
      P.push('<h3>实务提示</h3>', `<ul>${it.output.tips.map((t) => `<li>${escHtml(t)}</li>`).join('')}</ul>`);
    }
  });

  P.push(
    `<div class="footnote">本报告由${PRODUCT_NAME}工具自动生成，计算结果基于上述输入参数与现行法律法规的一般性规则，仅供参考，不构成法律意见。个案处理请结合当地最新规定、司法实践口径与专业判断。</div>`,
  );

  return P.join('\n');
}

/** 完整独立 HTML 文件（可直接下载、浏览器打开、分享） */
export function reportToHtmlFile(r: ResolvedReport): string {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escHtml(r.options.title)}</title>
<style>@page { size: A4; margin: 16mm 14mm; } ${HTML_STYLE}</style>
</head>
<body>
${reportToHtmlBody(r)}
</body>
</html>`;
}

/** Word 文档：以 Word 兼容的 HTML 封装，扩展名 .doc，Word / WPS 可直接打开并另存为 docx */
export function reportToWordHtml(r: ResolvedReport): string {
  return `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head>
<meta charset="UTF-8">
<title>${escHtml(r.options.title)}</title>
<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom></w:WordDocument></xml><![endif]-->
<style>${HTML_STYLE}
@page{size:A4;margin:2cm;}
</style>
</head>
<body>
${reportToHtmlBody(r)}
</body>
</html>`;
}

/* ────────────── Excel ────────────── */


/** 把报告拆成表格数据：概览 + 每个计算器一张明细表 */
export function reportToSheets(r: ResolvedReport): SheetRow[] {
  const { options, items } = r;
  const sheets: SheetRow[] = [];

  const overview: string[][] = [
    [options.title],
    [],
    ['项目 / 客户', options.subject ?? ''],
    ['编制人', options.author ?? ''],
    ['日期', options.date],
    ['计算项目数', String(items.length)],
    [],
    ['序号', '项目名称', '我方', '对方', '第三方', '时间', '项目人', '代理人', '所属分类', '结果项', '结果数值', '单位'],
  ];
  items.forEach((it, i) => {
    overview.push([
      String(i + 1),
      it.title,
      partiesBySide(it.parties, 'us'),
      partiesBySide(it.parties, 'opposite'),
      partiesBySide(it.parties, 'third'),
      it.date ?? '',
      it.owner ?? '',
      it.agent ?? '',
      it.def.category,
      it.output.main.label,
      it.output.main.value,
      it.output.main.unit ?? '',
    ]);
  });
  if (options.summary?.trim()) {
    overview.push([], ['总体说明', options.summary.trim()]);
  }
  sheets.push({ sheet: '测算概览', rows: overview });

  items.forEach((it, i) => {
    const rows: string[][] = [];
    const safeName = `${i + 1}-${it.title}`.replace(/[\\/?*\[\]:]/g, '_').slice(0, 28);
    rows.push([it.title]);
    rows.push([it.def.summary]);
    const mRows = metaRows(it);
    if (mRows.length) {
      mRows.forEach((m) => rows.push([m[0], m[1]]));
    }
    rows.push([]);
    rows.push([it.output.main.label, `${it.output.main.value}${it.output.main.unit ? ' ' + it.output.main.unit : ''}`]);
    if (it.output.main.sub) rows.push(['', it.output.main.sub]);
    rows.push([]);

    if (it.output.blocks?.length) {
      rows.push(['分项结果']);
      rows.push(['项目', '数值', '单位', '说明']);
      it.output.blocks.forEach((b) => rows.push([b.label, b.value, b.unit ?? '', b.sub ?? '']));
      rows.push([]);
    }

    if (options.includeParams) {
      const pr = paramRows(it.def, it.values);
      if (pr.length) {
        rows.push(['输入参数']);
        rows.push(['参数', '取值']);
        pr.forEach((p) => rows.push([p[0], p[1]]));
        rows.push([]);
      }
    }

    if (options.includeSteps) {
      rows.push(['计算明细']);
      rows.push(['步骤', '计算过程', '备注']);
      it.output.steps.forEach((s) => rows.push([s.label, s.value, s.note ?? '']));
      rows.push([]);
    }

    if (it.note) {
      rows.push(['结论备注', it.note]);
      rows.push([]);
    }

    if (options.includeBasis) {
      rows.push(['法律依据']);
      rows.push(['法规', '条文', '内容']);
      it.output.basis.forEach((b) => rows.push([b.law, b.article ?? '', b.text]));
      rows.push([]);
    }

    if (options.includeTips) {
      rows.push(['实务提示']);
      it.output.tips?.forEach((t) => rows.push([t]));
    }

    sheets.push({ sheet: safeName, rows });
  });

  return sheets;
}

/**
 * Excel 导出：自研零依赖 xlsx 写出器（xlsxLite）
 *
 * 2026-12-04 换掉 SheetJS：SheetJS 整包约 500 KB（gzip 后约 130 KB），
 * 在单文件网页版里被整体内联进首屏 HTML，占了全页传输量的近一半，
 * 而它只在用户点「导出 Excel」那一瞬间才用得上。xlsxLite 约 4 KB，
 * 输出仍是标准 .xlsx（OOXML + deflate），Excel / WPS / Numbers 均可直接打开。
 * 写出失败时仍降级为 Excel 2003 XML 工作簿（.xls）。
 */
export async function buildExcelBlob(r: ResolvedReport, filename: string): Promise<{ blob: Blob; ext: string }> {
  const sheets = reportToSheets(r);
  try {
    const buf = await buildXlsx(sheets, filename);
    return {
      blob: new Blob([buf as BlobPart], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }),
      ext: 'xlsx',
    };
  } catch {
    /* 降级：Excel 2003 XML 工作簿 */
  }
  return { blob: buildHtmlWorkbook(sheets, filename), ext: 'xls' };
}

/** 降级方案：Excel 2003 XML 电子表格格式，纯文本，Excel / WPS 可直接打开 */
export function buildHtmlWorkbook(sheets: SheetRow[], title: string): Blob {
  const xmlEscape = (s: string) =>
    String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const sheetXml = sheets
    .map((sh) => {
      const rows = sh.rows
        .map((row) => {
          const cells = row
            .map((c) => {
              const isNum = typeof c === 'string' && c !== '' && !Number.isNaN(Number(String(c).replace(/,/g, ''))) && /^[\d,.\-+%]+$/.test(String(c));
              return `<Cell><Data ss:Type="${isNum ? 'Number' : 'String'}">${xmlEscape(String(c ?? ''))}</Data></Cell>`;
            })
            .join('');
          return `<Row>${cells}</Row>`;
        })
        .join('');
      return `<Worksheet ss:Name="${xmlEscape(sh.sheet.slice(0, 31))}"><Table>${rows}</Table></Worksheet>`;
    })
    .join('');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
<DocumentProperties xmlns="urn:schemas-microsoft-com:office:office"><Title>${xmlEscape(title)}</Title></DocumentProperties>
${sheetXml}
</Workbook>`;
  return new Blob(['\ufeff' + xml], { type: 'application/vnd.ms-excel;charset=utf-8' });
}

