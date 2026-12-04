/**
 * 零依赖最小 xlsx 写出器（OOXML SpreadsheetML）
 * ===================================================================
 * 为什么自己写：网页版把 SheetJS（xlsx 包）整包内联进单文件 HTML，
 * 压缩前约 500 KB、gzip 后约 130 KB——占整页传输量的近一半，
 * 而它只在用户点「导出 Excel」那一瞬间才用得上。
 *
 * 本模块只做「把这几张表写成 .xlsx」这一件事：
 * ZIP 打包（deflate-raw，浏览器原生 CompressionStream）+
 * OOXML 五个必需部件。代码约 4 KB（min+gzip 后不足 2 KB），
 * 换来的是整页体积减半。
 *
 * 格式要点：
 * - 字符串走 inlineStr，不建 sharedStrings（省一个部件、少一次索引）
 * - 数字单元格不带 t 属性（OOXML 默认即 number），文本列仍可求和
 * - CompressionStream 不可用时退回 store（method 0），仍是合法 ZIP
 */

export interface SheetRow {
  sheet: string;
  rows: unknown[][];
}

const enc = new TextEncoder();

/* ────────────── CRC32 ────────────── */

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/* ────────────── ZIP ────────────── */

interface ZipFile {
  name: string;
  data: Uint8Array;
}

async function deflateRaw(data: Uint8Array): Promise<{ bytes: Uint8Array; method: number }> {
  const CS = (globalThis as { CompressionStream?: new (fmt: string) => TransformStream }).CompressionStream;
  if (typeof CS !== 'function') return { bytes: data, method: 0 };
  try {
    const stream = new Blob([data as BlobPart]).stream().pipeThrough(new CS('deflate-raw'));
    const buf = await new Response(stream).arrayBuffer();
    const out = new Uint8Array(buf);
    return { bytes: out, method: 8 };
  } catch {
    return { bytes: data, method: 0 };
  }
}

/** DOS 时间/日期（本地时间） */
function dosStamp(d: Date): { time: number; date: number } {
  return {
    time: ((d.getHours() & 31) << 11) | ((d.getMinutes() & 63) << 5) | ((d.getSeconds() / 2) & 31),
    date: (((d.getFullYear() - 1980) & 127) << 9) | (((d.getMonth() + 1) & 15) << 5) | (d.getDate() & 31),
  };
}

async function zip(files: ZipFile[]): Promise<Uint8Array> {
  const now = dosStamp(new Date());
  const chunks: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;

  for (const f of files) {
    const nameBytes = enc.encode(f.name);
    const crc = crc32(f.data);
    const { bytes: comp, method } = await deflateRaw(f.data);

    const lh = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(lh.buffer);
    lv.setUint32(0, 0x04034b50, true); // local file header
    lv.setUint16(4, 20, true); // version needed
    lv.setUint16(6, 0x0800, true); // flag: UTF-8 名称
    lv.setUint16(8, method, true);
    lv.setUint16(10, now.time, true);
    lv.setUint16(12, now.date, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, comp.length, true);
    lv.setUint32(22, f.data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    lh.set(nameBytes, 30);

    chunks.push(lh, comp);

    const cd = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(cd.buffer);
    cv.setUint32(0, 0x02014b50, true); // central directory header
    cv.setUint16(4, 20, true); // version made by
    cv.setUint16(6, 20, true); // version needed
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, method, true);
    cv.setUint16(12, now.time, true);
    cv.setUint16(14, now.date, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, comp.length, true);
    cv.setUint32(24, f.data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true); // extra
    cv.setUint16(32, 0, true); // comment
    cv.setUint16(34, 0, true); // disk number
    cv.setUint16(36, 0, true); // internal attrs
    cv.setUint32(38, 0, true); // external attrs
    cv.setUint32(42, offset, true);
    cd.set(nameBytes, 46);
    central.push(cd);

    offset += lh.length + comp.length;
  }

  const cdSize = central.reduce((n, c) => n + c.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const total = chunks.reduce((n, c) => n + c.length, 0) + cdSize + eocd.length;
  const out = new Uint8Array(total);
  let p = 0;
  for (const c of chunks) { out.set(c, p); p += c.length; }
  for (const c of central) { out.set(c, p); p += c.length; }
  out.set(eocd, p);
  return out;
}

/* ────────────── OOXML ────────────── */

function xmlEscape(s: string): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
    // 去掉 XML 1.0 非法控制字符
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '');
}

/** 0-based 列号 → A / B / … / AA */
function colName(i: number): string {
  let s = '';
  let n = i;
  while (n >= 0) {
    s = String.fromCharCode(65 + (n % 26)) + s;
    n = Math.floor(n / 26) - 1;
  }
  return s;
}

/** 是否可作为数字单元格（与既有降级路径的判定口径保持一致） */
function asNumber(c: unknown): number | null {
  if (typeof c === 'number' && Number.isFinite(c)) return c;
  if (typeof c !== 'string') return null;
  const t = c.trim();
  if (!t || !/^[\d,.\-+%]+$/.test(t)) return null;
  const n = Number(t.replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
}

function sheetXml(sheet: SheetRow): string {
  const rows = sheet.rows ?? [];
  let maxCols = 0;
  const parts: string[] = [];

  rows.forEach((row, ri) => {
    const cells: string[] = [];
    const arr = row ?? [];
    maxCols = Math.max(maxCols, arr.length);
    arr.forEach((c, ci) => {
      const ref = `${colName(ci)}${ri + 1}`;
      const num = asNumber(c);
      if (num !== null) {
        cells.push(`<c r="${ref}"><v>${num}</v></c>`);
      } else {
        const text = String(c ?? '');
        if (text === '') cells.push(`<c r="${ref}"/>`);
        else cells.push(`<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xmlEscape(text)}</t></is></c>`);
      }
    });
    parts.push(`<row r="${ri + 1}">${cells.join('')}</row>`);
  });

  // 列宽：按内容长度估算，与既有 SheetJS 路径的口径接近
  const cols: string[] = [];
  for (let ci = 0; ci < maxCols; ci++) {
    let len = 10;
    for (const row of rows) {
      const v = row?.[ci];
      if (v === undefined || v === null) continue;
      len = Math.max(len, Math.min(60, String(v).length * 1.6));
    }
    cols.push(`<col min="${ci + 1}" max="${ci + 1}" width="${len.toFixed(2)}" customWidth="1"/>`);
  }

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols>${cols.join('')}</cols><sheetData>${parts.join('')}</sheetData></worksheet>`;
}

/** sheet 名清洗：Excel 限制 31 字符，且不得含 []:*?/\ */
function safeSheetName(raw: string, used: Set<string>): string {
  let name = String(raw ?? '').replace(/[\\/?*\[\]:]/g, '_').slice(0, 31) || 'Sheet';
  if (used.has(name)) {
    let i = 2;
    while (used.has(`${name.slice(0, 28)}_${i}`)) i++;
    name = `${name.slice(0, 28)}_${i}`;
  }
  used.add(name);
  return name;
}

/**
 * 生成 xlsx 二进制
 * @param sheets 表格集合
 * @param title 文档标题（写入 docProps 之外的 workbook 描述位）
 */
export async function buildXlsx(sheets: SheetRow[], title: string): Promise<Uint8Array> {
  const used = new Set<string>();
  const names = sheets.map((s) => safeSheetName(s.sheet, used));

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets
    .map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`)
    .join('')}</Types>`;

  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`;

  const coreProps = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${xmlEscape(title)}</dc:title><dc:creator>法律计算器大全</dc:creator><cp:lastModifiedBy>法律计算器大全</cp:lastModifiedBy></cp:coreProperties>`;

  const workbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${names
    .map((n, i) => `<sheet name="${xmlEscape(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
    .join('')}</sheets></workbook>`;

  const workbookRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets
    .map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`)
    .join('')}<Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;

  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

  const files: ZipFile[] = [
    { name: '[Content_Types].xml', data: enc.encode(contentTypes) },
    { name: '_rels/.rels', data: enc.encode(rootRels) },
    { name: 'docProps/core.xml', data: enc.encode(coreProps) },
    { name: 'xl/workbook.xml', data: enc.encode(workbook) },
    { name: 'xl/_rels/workbook.xml.rels', data: enc.encode(workbookRels) },
    { name: 'xl/styles.xml', data: enc.encode(styles) },
  ];
  sheets.forEach((s, i) => {
    files.push({ name: `xl/worksheets/sheet${i + 1}.xml`, data: enc.encode(sheetXml(s)) });
  });

  return zip(files);
}

/** 供文档标题使用的转义（内部复用） */
export { xmlEscape };
