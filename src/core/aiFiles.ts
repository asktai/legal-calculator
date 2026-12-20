/**
 * 问AI 附件处理 —— 全部在本机浏览器完成，文件不上传本站服务器。
 *
 * 支持：
 * - 图片（jpg / png / webp / gif / bmp）：canvas 压到长边 1280px 的 JPEG（约 600 KB 内），
 *   另存 160px 缩略图用于消息展示（可进 sessionStorage）；
 * - 纯文本（.txt / .md / .csv / .json / .log）：读 UTF-8 文字，截前 2000 字；
 * - PDF：自写轻量提取器（不引库、不加包体积）——用浏览器原生 DecompressionStream 解压
 *   FlateDecode 流，合并 ToUnicode CMap，按 Tj / TJ 操作符读文字。只对「文字型 PDF」有效，
 *   扫描件 / 加密 PDF 读不出时抛 PDF_NO_TEXT，由界面提示改用拍照 / 截图上传。
 *
 * 限制：每次提问最多 5 个附件（图片与文件合计）；文本 / PDF 各截前 2000 字。
 */
import type { CustomApiConfig } from './aiAsk';

export const MAX_ATTACH = 5;
export const MAX_EDGE = 1280;
export const IMG_QUALITY = 0.8;
export const THUMB_EDGE = 160;
export const MAX_TEXT_CHARS = 2000;

export interface AiAttachment {
  /** 本地唯一 id（仅界面 key 用） */
  id: string;
  kind: 'image' | 'text';
  name: string;
  /** 图片：发给 AI 的压缩 dataURL、展示缩略图 */
  dataUrl?: string;
  thumb?: string;
  /** 文本 / PDF：提取出的文字（截断） */
  text?: string;
  /** 提取字数（展示用） */
  chars?: number;
}

let seq = 0;
const nextId = () => `a${Date.now().toString(36)}${++seq}`;

/** 判断文件归属：图片 / 文本 / PDF / 不支持 */
export function fileKind(file: File): 'image' | 'text' | 'pdf' | null {
  const name = file.name.toLowerCase();
  if (file.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|bmp)$/.test(name)) return 'image';
  if (file.type === 'application/pdf' || /\.pdf$/.test(name)) return 'pdf';
  if (file.type.startsWith('text/') || /\.(txt|md|markdown|csv|json|log)$/.test(name)) return 'text';
  return null;
}

function loadImg(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('IMG_BAD'));
    };
    img.src = url;
  });
}

/** 压缩图片：长边 ≤ MAX_EDGE 的 JPEG（白底）+ 160px 缩略图 */
async function readImage(file: File): Promise<{ dataUrl: string; thumb: string }> {
  const img = await loadImg(file);
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  if (!w || !h) throw new Error('IMG_BAD');
  const draw = (edge: number, q: number): string => {
    const scale = Math.min(1, edge / Math.max(w, h));
    const cw = Math.max(1, Math.round(w * scale));
    const ch = Math.max(1, Math.round(h * scale));
    const c = document.createElement('canvas');
    c.width = cw;
    c.height = ch;
    const ctx = c.getContext('2d');
    if (!ctx) throw new Error('IMG_BAD');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, cw, ch);
    ctx.drawImage(img, 0, 0, cw, ch);
    return c.toDataURL('image/jpeg', q);
  };
  return { dataUrl: draw(MAX_EDGE, IMG_QUALITY), thumb: draw(THUMB_EDGE, 0.6) };
}

/* ── PDF 文本提取（尽力而为：文字型 PDF） ── */

const tdLatin1 = new TextDecoder('latin1');
const tdUtf16 = new TextDecoder('utf-16be');

function hexBytes(hex: string): number[] {
  const s = hex.replace(/[^0-9a-fA-F]/g, '');
  const out: number[] = [];
  for (let i = 0; i < s.length; i += 2) out.push(parseInt(s.slice(i, i + 2).padEnd(2, '0'), 16) & 255);
  return out;
}

function utf16hex(hex: string): string {
  try {
    return tdUtf16.decode(new Uint8Array(hexBytes(hex)));
  } catch {
    return '';
  }
}

/** ASCII85 解码（PDF 里部分导出工具会把流包成 ASCII85 + FlateDecode；以 ~> 结尾） */
function ascii85(s: string): Uint8Array | null {
  const out: number[] = [];
  let tuple: number[] = [];
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c === 126) break; // ~ 结束符
    if (c <= 32) continue;
    if (c === 122 && tuple.length === 0) {
      out.push(0, 0, 0, 0);
      continue;
    }
    if (c < 33 || c > 117) return null;
    tuple.push(c - 33);
    if (tuple.length === 5) {
      let v = 0;
      for (const t of tuple) v = v * 85 + t;
      out.push((v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255);
      tuple = [];
    }
  }
  if (tuple.length > 1) {
    const len = tuple.length;
    for (let k = len; k < 5; k++) tuple.push(84);
    let v = 0;
    for (const t of tuple) v = v * 85 + t;
    const bytes = [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
    out.push(...bytes.slice(0, len - 1));
  }
  return new Uint8Array(out);
}

async function inflate(bytes: Uint8Array): Promise<string | null> {
  for (const fmt of ['deflate', 'deflate-raw'] as const) {
    try {
      const ds = new DecompressionStream(fmt);
      const stream = new Blob([bytes.slice()]).stream().pipeThrough(ds);
      const ab = await new Response(stream).arrayBuffer();
      return tdLatin1.decode(new Uint8Array(ab));
    } catch {
      /* 试下一种 */
    }
  }
  return null;
}

/** 解压一段 stream（ASCII85 → FlateDecode → raw deflate；都不是就按未压缩文本） */
async function streamText(bytes: Uint8Array): Promise<string> {
  let data = bytes;
  const tail = tdLatin1.decode(bytes.subarray(Math.max(0, bytes.length - 64)));
  if (/~\s*>/.test(tail)) {
    const dec = ascii85(tdLatin1.decode(bytes));
    if (dec) data = dec;
  }
  const z = await inflate(data);
  return z !== null ? z : tdLatin1.decode(data);
}

/** 合并文档里所有 ToUnicode CMap（每个字体一个 map；解码时取命中率最高者） */
function parseCMaps(texts: string[]): Map<string, string>[] {
  const maps: Map<string, string>[] = [];
  for (const t of texts) {
    if (!t.includes('beginbfchar') && !t.includes('beginbfrange')) continue;
    const m = new Map<string, string>();
    for (const blk of t.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) {
      for (const mm of blk[1].matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g)) {
        m.set(mm[1].toLowerCase(), utf16hex(mm[2]));
      }
    }
    for (const blk of t.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
      const re = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*(?:<([0-9a-fA-F]+)>|\[([^\]]*)\])/g;
      for (const mm of blk[1].matchAll(re)) {
        const a = parseInt(mm[1], 16);
        const b = parseInt(mm[2], 16);
        const pad = mm[1].length;
        const key = (n: number) => n.toString(16).padStart(pad, '0');
        if (mm[3]) {
          const base = parseInt(mm[3], 16);
          const dlen = Math.max(4, mm[3].length);
          for (let c = a; c <= b && c - a < 65536; c++) {
            m.set(key(c), utf16hex((base + (c - a)).toString(16).padStart(dlen, '0')));
          }
        } else if (mm[4] !== undefined) {
          const arr = [...mm[4].matchAll(/<([0-9a-fA-F]+)>/g)].map((x) => x[1]);
          for (let i = 0; i < arr.length; i++) m.set(key(a + i), utf16hex(arr[i]));
        }
      }
    }
    if (m.size) maps.push(m);
  }
  return maps;
}

function decodePdfBytes(bytes: number[], maps: Map<string, string>[]): string {
  if (!bytes.length) return '';
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return tdUtf16.decode(new Uint8Array(bytes.slice(2)));
  }
  if (maps.length && bytes.length % 2 === 0) {
    let best = '';
    let bestHit = 0;
    for (const m of maps) {
      let hit = 0;
      let s = '';
      for (let i = 0; i < bytes.length; i += 2) {
        const k = ((bytes[i] << 8) | bytes[i + 1]).toString(16).padStart(4, '0');
        const v = m.get(k);
        if (v !== undefined) {
          s += v;
          hit++;
        }
      }
      if (hit > bestHit) {
        bestHit = hit;
        best = s;
      }
    }
    if (bestHit > 0 && bestHit * 4 >= bytes.length) return best;
  }
  // 无 ToUnicode 时：不少导出工具把中文直接写成 UTF-16BE 码点字节（未压缩/无 CMap）；
  // 判据：字节里有控制字符（Latin1 解释不通）且按 UTF-16BE 解码干净，才按 UTF-16BE 出字
  if (bytes.length % 2 === 0) {
    const ctrl = bytes.filter((b) => b < 32 && b !== 9 && b !== 10 && b !== 13).length;
    if (ctrl >= 1) {
      const s16 = tdUtf16.decode(new Uint8Array(bytes));
      if (!/[\ufffd\u0000-\u0008\u000e-\u001f]/.test(s16)) return s16;
    }
  }
  return bytes.map((b) => (b === 9 || b === 10 || b === 13 || b >= 32 ? String.fromCharCode(b) : '')).join('');
}

/**
 * 扫描页面内容流：取全部字符串（Tj / TJ / ' / " 的参数；TJ 数组里的字符串同样按序取出），
 * Td / TD / T* 处补换行。不对每个字符串做操作符判定——中文 PDF 常见 `[(字) -20 (字)] TJ`
 * 数组写法，逐个往后找操作符很容易漏；内容流里除字符串外没有别的正文。
 */
function scanTextOps(t: string, maps: Map<string, string>[]): string[] {
  const out: string[] = [];
  let i = 0;
  const n = t.length;
  while (i < n) {
    const ch = t[i];
    if (ch === '(') {
      let depth = 1;
      let j = i + 1;
      const buf: number[] = [];
      while (j < n && depth > 0) {
        const c = t[j];
        if (c === '\\') {
          const nx = t[j + 1];
          if (nx >= '0' && nx <= '7') {
            let o = 0;
            let k = 0;
            while (k < 3 && t[j + 1 + k] >= '0' && t[j + 1 + k] <= '7') {
              o = o * 8 + (t.charCodeAt(j + 1 + k) - 48);
              k++;
            }
            buf.push(o & 255);
            j += 1 + k;
            continue;
          }
          if (nx === 'n') buf.push(10);
          else if (nx === 'r') buf.push(13);
          else if (nx === 't') buf.push(9);
          else if (nx !== '\n' && nx !== '\r') buf.push(nx.charCodeAt(0) & 255);
          j += 2;
          continue;
        }
        if (c === '(') {
          depth++;
          buf.push(40);
          j++;
          continue;
        }
        if (c === ')') {
          depth--;
          if (depth === 0) {
            j++;
            break;
          }
          buf.push(41);
          j++;
          continue;
        }
        buf.push(c.charCodeAt(0) & 255);
        j++;
      }
      if (buf.length) out.push(decodePdfBytes(buf, maps));
      i = j;
    } else if (ch === '<' && t[i + 1] !== '<') {
      const e = t.indexOf('>', i + 1);
      if (e < 0) break;
      const hex = t.slice(i + 1, e);
      if (/^[0-9a-fA-F\s]+$/.test(hex)) out.push(decodePdfBytes(hexBytes(hex), maps));
      i = e + 1;
    } else if (ch === 'T' && (t[i + 1] === 'd' || t[i + 1] === 'D' || t[i + 1] === '*')) {
      out.push('\n');
      i += 2;
    } else {
      i++;
    }
  }
  return out;
}

export class PdfNoTextError extends Error {
  constructor() {
    super('PDF_NO_TEXT');
    this.name = 'PdfNoTextError';
  }
}

/** 从 PDF 字节提取文字（截前 maxChars 字）；读不出文字抛 PdfNoTextError */
export async function extractPdfText(buf: ArrayBuffer, maxChars = MAX_TEXT_CHARS): Promise<string> {
  const u8 = new Uint8Array(buf);
  if (u8.length < 64 || tdLatin1.decode(u8.subarray(0, 5)) !== '%PDF-') throw new PdfNoTextError();
  const raw = tdLatin1.decode(u8);
  // 取所有 stream ... endstream（跳过 endstream 自身）
  const parts: Uint8Array[] = [];
  let pos = 0;
  let total = 0;
  for (;;) {
    const s = raw.indexOf('stream', pos);
    if (s < 0) break;
    if (s >= 3 && raw.slice(s - 3, s) === 'end') {
      pos = s + 6;
      continue;
    }
    let ds = s + 6;
    if (raw[ds] === '\r') ds++;
    if (raw[ds] === '\n') ds++;
    const e = raw.indexOf('endstream', ds);
    if (e < 0) break;
    if (e > ds) {
      // 有直接数字的 /Length 就按它精确截取（去掉数据尾部紧跟的换行，否则 zlib 解压会报错）
      const dict = raw.slice(Math.max(0, s - 320), s);
      const lm = /\/Length\s+(\d+)(?!\s+\d+\s+R)/.exec(dict);
      const end = lm ? Math.min(e, ds + Number(lm[1])) : e;
      parts.push(u8.subarray(ds, end));
      total += end - ds;
    }
    pos = e + 9;
    if (total > 8 * 1024 * 1024) break;
  }
  const texts: string[] = [];
  for (const p of parts) {
    const t = await streamText(p);
    if (t) texts.push(t);
  }
  const maps = parseCMaps(texts);
  let text = '';
  for (const t of texts) {
    // 页面内容流几乎全是可见 ASCII（操作符 + 字符串转义；中文多为 hex 或八进制）。
    // 先按可打印比例过滤，避免把字体程序、图片等二进制流误当内容流扫出乱码。
    const head = t.slice(0, 4000);
    let ok = 0;
    for (let i = 0; i < head.length; i++) {
      const c = head.charCodeAt(i);
      if ((c >= 32 && c <= 126) || c === 9 || c === 10 || c === 13) ok++;
    }
    if (head.length === 0 || ok / head.length < 0.95) continue;
    if (/\bBT\b|\bTj\b|\bTJ\b/.test(t) && !t.includes('begincmap') && !t.includes('beginbf') && !t.includes('startxref')) {
      text += scanTextOps(t, maps).join('');
    }
    if (text.length > maxChars * 4) break;
  }
  text = text
    .replace(/\u0000/g, '')
    .replace(/[\u00a0\u3000]/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .replace(/\n{2,}/g, '\n')
    .trim();
  const good = (text.match(/[\u4e00-\u9fffA-Za-z0-9]/g) || []).length;
  if (good < 4) throw new PdfNoTextError();
  return text.slice(0, maxChars);
}

/* ── 对外：单个文件 → 附件 ── */

/** 把用户选的一个文件读成附件；不支持的格式 / 读不出文字时抛出带人话 message 的 Error */
export async function fileToAttachment(file: File): Promise<AiAttachment> {
  const kind = fileKind(file);
  if (!kind) throw new Error('UNSUPPORTED');
  const name = file.name || (kind === 'image' ? '粘贴的图片.jpg' : '未命名文件');
  if (kind === 'image') {
    const { dataUrl, thumb } = await readImage(file);
    return { id: nextId(), kind: 'image', name, dataUrl, thumb };
  }
  if (kind === 'text') {
    if (file.size > 2 * 1024 * 1024) throw new Error('TOO_LARGE');
    const raw = (await file.text()).replace(/\s+/g, ' ').trim();
    if (!raw) throw new Error('EMPTY');
    const text = raw.slice(0, MAX_TEXT_CHARS);
    return { id: nextId(), kind: 'text', name, text, chars: text.length };
  }
  if (file.size > 20 * 1024 * 1024) throw new Error('PDF_BIG');
  const text = await extractPdfText(await file.arrayBuffer());
  return { id: nextId(), kind: 'text', name, text, chars: text.length };
}

/** 附件限制的人话说明（界面提示 / flash 共用） */
export function attachErrorText(e: unknown): string {
  const m = e instanceof Error ? e.message : '';
  if (e instanceof PdfNoTextError || m === 'PDF_NO_TEXT') {
    return '这份 PDF 没读出文字（可能是扫描件、加密或图片型 PDF）：改用拍照 / 截图上传，或把文字复制粘贴进来。';
  }
  if (m === 'UNSUPPORTED') return '只支持图片（jpg/png/webp/gif）、.txt/.md/.csv/.json 和 .pdf 文件。';
  if (m === 'IMG_BAD') return '这张图片打不开（格式异常或已损坏），换个格式再试。';
  if (m === 'EMPTY') return '文件里没有文字内容。';
  if (m === 'TOO_LARGE') return '文本文件太大（上限 2 MB），只读前 2000 字，请截取需要的部分。';
  if (m === 'PDF_BIG') return 'PDF 太大（上限 20 MB），请压缩或截取需要的页面后再传。';
  return '读取附件失败，换个文件再试。';
}

/* ── 语音录音转写（走用户自配 API 的 whisper 兼容接口） ── */

/** 录音并返回 webm/opus Blob；浏览器不支持 MediaRecorder / 无麦克风权限时抛错 */
export async function recordAudio(): Promise<{ stop: () => Promise<Blob | null> }> {
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
    throw new Error('REC_UNSUPPORTED');
  }
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch {
    throw new Error('REC_DENIED');
  }
  const chunks: Blob[] = [];
  const rec = new MediaRecorder(stream);
  rec.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };
  const stopped = new Promise<void>((resolve) => {
    rec.onstop = () => resolve();
  });
  rec.start();
  return {
    stop: async () => {
      try {
        rec.stop();
      } catch {
        /* 已停 */
      }
      await stopped;
      stream.getTracks().forEach((t) => t.stop());
      if (!chunks.length) return null;
      return new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
    },
  };
}

/** 录音发往自配 API 的 /audio/transcriptions（OpenAI whisper 兼容），返回识别文字 */
export async function transcribeAudio(blob: Blob, cfg: CustomApiConfig): Promise<string> {
  const base = cfg.baseUrl.replace(/\/(chat\/completions)?$/i, '');
  const url = `${base}/audio/transcriptions`;
  const form = new FormData();
  const ext = blob.type.includes('mp4') ? 'm4a' : blob.type.includes('ogg') ? 'ogg' : 'webm';
  form.append('file', blob, `voice.${ext}`);
  form.append('model', cfg.asrModel?.trim() || 'whisper-1');
  const headers: Record<string, string> = {};
  if (cfg.apiKey) headers.Authorization = `Bearer ${cfg.apiKey}`;
  let res: Response;
  try {
    res = await fetch(url, { method: 'POST', headers, body: form });
  } catch {
    throw new Error('ASR_NET');
  }
  if (!res.ok) {
    if (res.status === 401 || res.status === 403) throw new Error('ASR_AUTH');
    if (res.status === 404) throw new Error('ASR_NOTFOUND');
    throw new Error('ASR_HTTP');
  }
  let text = '';
  try {
    const j = (await res.json()) as { text?: string };
    text = (j.text || '').trim();
  } catch {
    throw new Error('ASR_FORMAT');
  }
  if (!text) throw new Error('ASR_EMPTY');
  return text;
}

/** 录音转写错误翻成人话 */
export function recErrorText(m: string): string {
  if (m === 'REC_UNSUPPORTED') return '当前浏览器不支持录音：改用手机键盘自带的语音输入。';
  if (m === 'REC_DENIED') return '没拿到麦克风权限：在浏览器地址栏允许麦克风后再试。';
  if (m === 'ASR_NET') return '录音转写连不上你的 API：检查接口地址与网络（需允许浏览器跨域）。';
  if (m === 'ASR_AUTH') return '你的 API Key 无效（401/403）：点「我的 API」检查 Key。';
  if (m === 'ASR_NOTFOUND') return '你的 API 不支持语音转写接口（/audio/transcriptions，404）：换用提供 whisper 兼容接口的服务，或在「我的 API」里填好转写模型名。';
  if (m === 'ASR_EMPTY') return '录音里没识别出文字，靠近麦克风再说一次。';
  return '录音转写失败：请检查「我的 API」配置（需支持 /audio/transcriptions），或改用浏览器语音识别。';
}
