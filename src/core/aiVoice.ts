/**
 * 问AI 语音识别 —— 浏览器 Web Speech API 封装（Chrome / Edge 可用，零依赖）。
 * 识别失败（国内网络连不上识别服务、无麦克风权限等）时把错误码交给面板，
 * 由面板提示改用「录音转写」（走用户自配 API）或手机键盘自带语音。
 */
export interface SpeechSession {
  stop: () => void;
}

interface SpeechResultLike {
  isFinal: boolean;
  0?: { transcript?: string };
}

interface SpeechEventLike {
  resultIndex?: number;
  results?: ArrayLike<SpeechResultLike>;
  error?: string;
}

interface SpeechLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((e: SpeechEventLike) => void) | null;
  onerror: ((e: SpeechEventLike) => void) | null;
  onend: (() => void) | null;
}

type SpeechCtor = new () => SpeechLike;

function ctor(): SpeechCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: SpeechCtor; webkitSpeechRecognition?: SpeechCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/** 当前浏览器是否带 Web Speech 语音识别 */
export function speechSupported(): boolean {
  return !!ctor();
}

/**
 * 开始中文语音识别：边说边回调（已定稿 + 临时结果拼在一起），
 * 手动停止或自然结束时回调 onEnd（带最终文本）；出错回调 onFail（带错误码）。
 */
export function startSpeech(o: {
  onText: (t: string) => void;
  onEnd: (finalText: string) => void;
  onFail: (code: string) => void;
}): SpeechSession | null {
  const C = ctor();
  if (!C) return null;
  let rec: SpeechLike;
  try {
    rec = new C();
  } catch {
    return null;
  }
  rec.lang = 'zh-CN';
  rec.continuous = true;
  rec.interimResults = true;
  let finalT = '';
  let done = false;
  rec.onresult = (e) => {
    let nt = '';
    let it = '';
    const rs = e.results;
    if (!rs) return;
    for (let i = 0; i < rs.length; i++) {
      const r = rs[i];
      const s = r?.[0]?.transcript ?? '';
      if (r?.isFinal) nt += s;
      else it += s;
    }
    finalT = nt;
    o.onText((nt + it).trim());
  };
  rec.onerror = (e) => {
    const code = String(e?.error || 'unknown');
    if (code === 'aborted') return;
    done = true;
    o.onFail(code);
  };
  rec.onend = () => {
    if (done) return;
    done = true;
    o.onEnd(finalT.trim());
  };
  try {
    rec.start();
  } catch {
    o.onFail('start');
    return null;
  }
  return {
    stop: () => {
      try {
        rec.stop();
      } catch {
        /* 已停 */
      }
    },
  };
}

/** 语音识别错误码翻成人话（hasApi = 已配置自己的 API，可提供录音转写兜底） */
export function speechErrorText(code: string, hasApi: boolean): string {
  const tail = hasApi
    ? '可点「录音」把语音发往你的 API 转写，或用手机键盘自带的语音输入。'
    : '可在「我的 API」配置后使用「录音」转写，或用手机键盘自带的语音输入。';
  if (code === 'not-allowed' || code === 'service-not-allowed') {
    return '没拿到麦克风权限：在浏览器地址栏允许麦克风后再点一次。';
  }
  if (code === 'network') return `浏览器语音识别连不上识别服务（国内网络常见）：${tail}`;
  if (code === 'audio-capture') return '没找到麦克风：检查设备后重试，或用手机键盘语音输入。';
  if (code === 'no-speech') return '没听到说话声，再点一次麦克风试试。';
  if (code === 'language-not-supported') return `当前浏览器不认识中文语音：${tail}`;
  return `语音识别没能启动：${tail}`;
}
