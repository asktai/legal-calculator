/**
 * 站长共享 API 池 · 网页端接入层（网页版 3.8.0）
 *
 * 站长把自己多个 OpenAI 兼容 API（多家厂商 × 多把 Key）统一成池，供用户免费使用；
 * 时段 / 次数 / 省份白名单 / 一键全关都在服务端（server/pool）判定，前端只做三件事：
 * 1) 查「当前对本机是否可用、今日还剩几次」；
 * 2) 把问AI 的消息发给池子，按 SSE 收流式回复；
 * 3) 把池子返回的错误码翻成人话（问AI 面板负责静默回退平台免费通道）。
 *
 * 地址取值顺序：调试参数 ?pool=<地址>（只本次生效）＞本机覆盖（setPoolBase）＞正式常量 POOL_API_BASE。
 * 正式常量留空 = 暂未接入：问AI 保持原样（自有 API ／ 平台免费通道）。
 */
import type { ChatCompletionRequestMessage } from '@tencent-ai/workbuddy-cloud-sdk';

/** 正式接入地址：站长池部署好之后填这里（https，不带结尾斜杠）；留空 = 未接入 */
export const POOL_API_BASE = '';

const POOL_BASE_KEY = 'legal-calculator.pool-endpoint';

function cleanBase(v: string): string {
  const s = v.trim().replace(/\/+$/, '');
  return /^https?:\/\/[^\s]+$/i.test(s) ? s : '';
}

/** 当前生效的站长池地址；空串 = 未接入 */
export function getPoolBase(): string {
  if (typeof location !== 'undefined') {
    try {
      const q = new URLSearchParams(location.search).get('pool');
      const fromQuery = q ? cleanBase(q) : '';
      if (fromQuery) return fromQuery;
    } catch {
      /* ignore */
    }
  }
  try {
    const saved = cleanBase(localStorage.getItem(POOL_BASE_KEY) || '');
    if (saved) return saved;
  } catch {
    /* 隐私模式 */
  }
  return cleanBase(POOL_API_BASE);
}

/** 本机记住站长池地址（传空串清除）；调试/隐藏管理页可用 */
export function setPoolBase(url: string): void {
  try {
    const v = cleanBase(url);
    if (v) localStorage.setItem(POOL_BASE_KEY, v);
    else localStorage.removeItem(POOL_BASE_KEY);
  } catch {
    /* ignore */
  }
}

export function poolConfigured(): boolean {
  return !!getPoolBase();
}

export interface PoolInfo {
  /** 是否配置了站长池地址 */
  configured: boolean;
  /** 服务可达且当前对本机可用 */
  ok: boolean;
  /** 不可用原因：服务端 reason 或 'offline'；可用时为 null */
  reason: string | null;
  /** 本 IP 今日剩余次数（-1 = 不限） */
  leftToday: number;
  /** 本 IP 每日上限（0 = 不限） */
  limitPerIp: number;
  /** 本 IP 今日已用 */
  usedToday: number;
  /** 全站今日剩余次数（-1 = 不限） */
  totalLeft: number;
}

export const POOL_OFFLINE: PoolInfo = {
  configured: true,
  ok: false,
  reason: 'offline',
  leftToday: 0,
  limitPerIp: 0,
  usedToday: 0,
  totalLeft: 0,
};

interface PoolStatusWire {
  ok?: boolean;
  available?: boolean;
  reason?: string | null;
  perIp?: { used?: number; limit?: number; left?: number };
  total?: { left?: number };
}

/** 查站长池当前状态；未配置返回 null；连不上/超时返回 reason='offline' */
export async function fetchPoolInfo(signal?: AbortSignal): Promise<PoolInfo | null> {
  const base = getPoolBase();
  if (!base) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 4000);
  const onAbort = () => ctrl.abort();
  if (signal) {
    if (signal.aborted) ctrl.abort();
    else signal.addEventListener('abort', onAbort, { once: true });
  }
  try {
    const res = await fetch(`${base}/pool/status`, { method: 'GET', cache: 'no-store', signal: ctrl.signal });
    if (!res.ok) return POOL_OFFLINE;
    const j = (await res.json()) as PoolStatusWire;
    const perIp = j.perIp || {};
    return {
      configured: true,
      ok: j.available === true,
      reason: j.available === true ? null : String(j.reason || 'offline'),
      leftToday: typeof perIp.left === 'number' ? perIp.left : 0,
      limitPerIp: typeof perIp.limit === 'number' ? perIp.limit : 0,
      usedToday: typeof perIp.used === 'number' ? perIp.used : 0,
      totalLeft: typeof j.total?.left === 'number' ? j.total.left : 0,
    };
  } catch {
    return POOL_OFFLINE;
  } finally {
    clearTimeout(timer);
    if (signal) signal.removeEventListener('abort', onAbort);
  }
}

/** 不可用原因 → 人话（管理页与面板共用） */
export function poolReasonText(reason: string | null | undefined): string {
  switch (reason) {
    case 'disabled':
      return '站长已关闭共享通道';
    case 'empty':
      return '共享通道尚未配置可用 API';
    case 'time':
      return '当前不在共享通道开放时段';
    case 'region':
      return '共享通道不对所在地区开放';
    case 'quota_ip':
      return '你今日的共享次数已用完';
    case 'quota_total':
      return '今日共享总次数已用完';
    case 'offline':
      return '连不上共享通道';
    default:
      return '';
  }
}

function poolError(code: string, status?: number): Error & { code: string; status?: number } {
  return Object.assign(new Error(code), { code, status });
}

/**
 * 向站长池发一次流式提问。
 * 返回原始回复全文（含 <<<CALC>>> 指令块，由 aiAsk.parseAiReply 再拆）；
 * onRaw 每次收到新片段回调「截至目前的完整原始回复」。
 * 失败抛出带 code 的错误（pool_offline / pool_disabled / pool_time / pool_region / pool_quota_ip /
 * pool_quota_total / pool_upstream 等），由调用方决定回退或提示。
 */
export async function streamPoolChat(
  messages: ChatCompletionRequestMessage[],
  opts: { signal?: AbortSignal; onRaw?: (raw: string) => void } = {},
): Promise<string> {
  const base = getPoolBase();
  if (!base) throw poolError('pool_offline');
  let res: Response;
  try {
    res = await fetch(`${base}/pool/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages, stream: true }),
      signal: opts.signal,
    });
  } catch (e) {
    if (opts.signal?.aborted) throw e;
    throw poolError('pool_offline');
  }
  if (!res.ok) {
    let code = 'pool_upstream';
    try {
      const j = JSON.parse(await res.text()) as { error?: { code?: string } };
      if (j && j.error && typeof j.error.code === 'string' && j.error.code.startsWith('pool_')) code = j.error.code;
    } catch {
      /* 非 JSON 错误体按上游故障处理 */
    }
    throw poolError(code, res.status);
  }

  const ctype = (res.headers.get('content-type') || '').toLowerCase();
  // 个别上游忽略 stream：整段 JSON 兜底
  if (!res.body || ctype.includes('application/json')) {
    const text = await res.text();
    let content = '';
    try {
      const j = JSON.parse(text) as { choices?: { message?: { content?: string } }[] };
      content = j.choices?.[0]?.message?.content ?? '';
    } catch {
      throw poolError('pool_upstream');
    }
    if (!content) throw poolError('pool_upstream');
    opts.onRaw?.(content);
    return content;
  }

  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  let pending = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      pending += dec.decode(value, { stream: true });
      const lines = pending.split(/\r?\n/);
      pending = lines.pop() ?? '';
      for (const line of lines) {
        const s = line.trim();
        if (!s.startsWith('data:')) continue;
        const data = s.slice(5).trim();
        if (!data || data === '[DONE]') continue;
        try {
          const j = JSON.parse(data) as { choices?: { delta?: { content?: string } }[] };
          const piece = j.choices?.[0]?.delta?.content;
          if (piece) {
            buf += piece;
            opts.onRaw?.(buf);
          }
        } catch {
          /* 跳过单行坏数据 */
        }
      }
    }
  } finally {
    try {
      reader.releaseLock();
    } catch {
      /* ignore */
    }
  }
  if (!buf) throw poolError('pool_upstream');
  return buf;
}
