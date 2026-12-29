/**
 * 站长共享 API 池 · 核心（零依赖 · Node 18+ ESM）
 *
 * 用途：站长把自己手里的多个 OpenAI 兼容 API（多家厂商 × 多把 Key）统一成一个池，
 * 在「问AI」里供用户免费使用；站长可随时换 API、限时段、限次数、限地区（按使用者 IP 省份）、
 * 一键关闭全部自己的 API。
 *
 * 同一份核心同时服务两条入口：
 *   1) server.mjs        —— 自托管单进程 HTTP 服务（本机 / 云服务器 / HTTPS 反代之后）
 *   2) cloudbase/index.js —— CloudBase HTTP 云函数（端口 9000；状态存云数据库）
 *
 * 状态存储走 store 接口：{ load(): Promise<State|null>, save(State): Promise<void> }
 * 本文件只依赖 node:crypto / node:fs / node:path 与全局 fetch，不引第三方包。
 *
 * 安全边界：
 * - Key 只存在服务端（状态文件 / 云数据库），任何接口不回传完整 Key（管理台只见打码）。
 * - 管理接口一律要口令登录换来的签名令牌（HMAC-SHA256，12 小时有效）；口令只存 scrypt 哈希。
 * - 转发上游时由服务端强制 model / stream，客户端传的 model / baseUrl / key 一律忽略。
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

/** 34 个省级行政区（短名，界面上勾选与 IP 归属地归一化都用这一套） */
export const PROVINCES = [
  '北京', '天津', '河北', '山西', '内蒙古', '辽宁', '吉林', '黑龙江',
  '上海', '江苏', '浙江', '安徽', '福建', '江西', '山东', '河南',
  '湖北', '湖南', '广东', '广西', '海南', '重庆', '四川', '贵州',
  '云南', '西藏', '陕西', '甘肃', '青海', '宁夏', '新疆', '台湾',
  '香港', '澳门',
];

/** 默认允许跨域的页面来源（主站 / 下载页 / 备用站 / 本地调试）；可用状态里的 corsOrigins 改 */
export const DEFAULT_CORS_ORIGINS = [
  'https://legal-calculator-suite.app.workbuddy.host',
  'https://legal-calc-skill.app.workbuddy.host',
  'https://asktai.github.io',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
];

const MAX_BODY = 512 * 1024;
const ADMIN_TTL_MS = 12 * 3600 * 1000;
const LOGIN_MAX_FAIL = 5;
const LOGIN_LOCK_MS = 60 * 1000;

/* ── 小工具 ─────────────────────────────────────────────── */

function newId(prefix) {
  return `${prefix}_${crypto.randomBytes(4).toString('hex')}`;
}

function randomPassword() {
  const abc = 'abcdefghjkmnpqrstuvwxyz23456789';
  const buf = crypto.randomBytes(12);
  let s = '';
  for (let i = 0; i < 12; i++) {
    if (i && i % 4 === 0) s += '-';
    s += abc[buf[i] % abc.length];
  }
  return s;
}

function hashPassword(pw, salt) {
  return crypto.scryptSync(String(pw), salt, 32).toString('hex');
}

function keyHint(secret) {
  const s = String(secret || '');
  if (s.length <= 8) return '••••••';
  return `${s.slice(0, 3)}••••${s.slice(-4)}`;
}

/** 任何来源的省份写法 → 34 省级短名；认不出返回 '' */
export function normalizeProvince(raw) {
  const t = String(raw || '').trim();
  if (!t) return '';
  for (const p of PROVINCES) if (t.startsWith(p)) return p;
  return '';
}

/** 上海时区（UTC+8）的当前时间：周几（0=周日）、当天第几分钟、yyyy-mm-dd */
function shanghai(nowMs) {
  const d = new Date(nowMs + 8 * 3600_000);
  const pad = (n) => String(n).padStart(2, '0');
  return {
    dow: d.getUTCDay(),
    minutes: d.getUTCHours() * 60 + d.getUTCMinutes(),
    date: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`,
  };
}

/** 时段规则是否放行（按北京时间；start > end 视为跨午夜，start === end 视为全天） */
export function timeAllowed(time, nowMs = Date.now()) {
  if (!time || time.enabled !== true) return true;
  const wins = Array.isArray(time.windows) ? time.windows : [];
  if (!wins.length) return false;
  const { dow, minutes } = shanghai(nowMs);
  for (const w of wins) {
    const days = Array.isArray(w.days) ? w.days : [];
    const [sh, sm] = String(w.start || '00:00').split(':').map(Number);
    const [eh, em] = String(w.end || '00:00').split(':').map(Number);
    const s = sh * 60 + sm;
    const e = eh * 60 + em;
    if (s === e) {
      if (days.includes(dow)) return true;
    } else if (s < e) {
      if (days.includes(dow) && minutes >= s && minutes < e) return true;
    } else {
      if (days.includes(dow) && minutes >= s) return true;
      if (days.includes((dow + 6) % 7) && minutes < e) return true;
    }
  }
  return false;
}

function regionAllowed(region, province) {
  if (!region || region.mode !== 'whitelist') return true;
  if (province) return (region.provinces || []).includes(province);
  return region.allowUnknown === true;
}

/* ── IP 归属地（省） ──────────────────────────────────────── */

function isPrivateIp(ip) {
  if (!ip) return true;
  if (ip === '127.0.0.1' || ip === '::1' || ip === 'localhost') return true;
  if (/^10\./.test(ip) || /^192\.168\./.test(ip) || /^169\.254\./.test(ip) || /^0\./.test(ip) || /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(ip)) return true;
  const m = /^172\.(\d+)\./.exec(ip);
  if (m && Number(m[1]) >= 16 && Number(m[1]) <= 31) return true;
  if (/^f[cd]/i.test(ip) || /^fe80:/i.test(ip)) return true;
  return false;
}

/** 从请求头 / socket 取使用者 IP（反代后取 X-Forwarded-For 首段） */
export function clientIp(req) {
  const xff = String(req.headers?.['x-forwarded-for'] || '').split(',')[0].trim();
  const real = String(req.headers?.['x-real-ip'] || '').trim();
  let ip = xff || real || req.socket?.remoteAddress || '';
  ip = ip.replace(/^::ffff:/i, '').replace(/^\[|\]$/g, '');
  if (ip === '::1') ip = '127.0.0.1';
  return ip;
}

/** 默认归属地查询：pconline（国内准、GBK）→ ip-api（境外/兜底） */
export async function geoLookupViaApi(ip) {
  if (!ip || isPrivateIp(ip)) return '';
  // 1) pconline：只认国内 IP，境外 IP 返回 HTML 404；响应可能是 GBK
  try {
    const r = await fetch(`https://whois.pconline.com.cn/ipJson.jsp?ip=${encodeURIComponent(ip)}&json=true`, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      signal: AbortSignal.timeout(4000),
    });
    if (r.ok) {
      const buf = Buffer.from(await r.arrayBuffer());
      let txt = '';
      try {
        txt = new TextDecoder('utf-8', { fatal: true }).decode(buf);
      } catch {
        try {
          txt = new TextDecoder('gbk').decode(buf);
        } catch {
          txt = '';
        }
      }
      const m = /\{[\s\S]*\}/.exec(txt);
      if (m) {
        try {
          const j = JSON.parse(m[0]);
          const p = normalizeProvince(j.pro);
          if (p) return p;
        } catch {
          /* 继续试下一个来源 */
        }
      }
    }
  } catch {
    /* 继续试下一个来源 */
  }
  // 2) ip-api：免费版仅 http；中国 IP 的 regionName 是省级中文名
  try {
    const r = await fetch(
      `http://ip-api.com/json/${encodeURIComponent(ip)}?lang=zh-CN&fields=status,country,regionName`,
      { signal: AbortSignal.timeout(4000) },
    );
    if (r.ok) {
      const j = await r.json();
      if (j && j.status === 'success') {
        const cn = String(j.country || '');
        if (cn.includes('中国') || /china/i.test(cn)) return normalizeProvince(j.regionName);
      }
    }
  } catch {
    /* 查询失败按未知处理 */
  }
  return '';
}

/* ── 配置模型 ─────────────────────────────────────────────── */

export function defaultConfig() {
  return {
    version: 1,
    /** 总开关：false = 站长一键关闭全部自己的 API */
    enabled: true,
    /** 多家厂商 × 多把 Key：顺序即优先级，转发时按全局轮询分散到各家各 Key */
    providers: [],
    /** 分时段：启用后只在 windows 命中的时间开放（北京时间） */
    time: { enabled: false, windows: [] },
    /** 分使用次数：perIpDaily 每 IP 每日上限；totalDaily 全站每日上限；0 = 不限 */
    quota: { perIpDaily: 20, totalDaily: 0 },
    /** 分地区（按 IP 归属省）：mode = 'all' 不限 | 'whitelist' 仅限 provinces */
    region: { mode: 'all', provinces: [], allowUnknown: false },
    corsOrigins: [...DEFAULT_CORS_ORIGINS],
    admin: { salt: '', hash: '', secret: '' },
  };
}

function emptyUsage() {
  return { day: '', total: 0, byIp: {}, byProvince: {} };
}

function normalizeLoadedConfig(raw) {
  const d = defaultConfig();
  const c = raw && typeof raw === 'object' ? raw : {};
  const cfg = {
    ...d,
    ...c,
    time: { ...d.time, ...(c.time || {}) },
    quota: { ...d.quota, ...(c.quota || {}) },
    region: { ...d.region, ...(c.region || {}) },
    admin: { ...d.admin, ...(c.admin || {}) },
  };
  if (!Array.isArray(cfg.providers)) cfg.providers = [];
  cfg.providers = cfg.providers
    .filter((p) => p && typeof p === 'object')
    .map((p) => ({
      id: typeof p.id === 'string' ? p.id : newId('p'),
      name: String(p.name || '未命名服务商').slice(0, 40),
      baseUrl: String(p.baseUrl || ''),
      model: String(p.model || ''),
      enabled: p.enabled !== false,
      keys: (Array.isArray(p.keys) ? p.keys : [])
        .filter((k) => k && typeof k === 'object')
        .map((k) => ({
          id: typeof k.id === 'string' ? k.id : newId('k'),
          secret: String(k.secret || ''),
          enabled: k.enabled !== false,
          createdAt: Number(k.createdAt) || Date.now(),
        })),
    }));
  if (!Array.isArray(cfg.corsOrigins) || !cfg.corsOrigins.length) cfg.corsOrigins = [...DEFAULT_CORS_ORIGINS];
  return cfg;
}

function sanitizeConfig(cfg) {
  return {
    enabled: cfg.enabled !== false,
    providers: cfg.providers.map((p) => ({
      id: p.id,
      name: p.name,
      baseUrl: p.baseUrl,
      model: p.model,
      enabled: p.enabled !== false,
      keys: p.keys.map((k) => ({ id: k.id, hint: keyHint(k.secret), enabled: k.enabled !== false, createdAt: k.createdAt })),
    })),
    time: { enabled: cfg.time.enabled === true, windows: (cfg.time.windows || []).map((w) => ({ days: [...w.days], start: w.start, end: w.end })) },
    quota: { perIpDaily: Number(cfg.quota.perIpDaily) || 0, totalDaily: Number(cfg.quota.totalDaily) || 0 },
    region: { mode: cfg.region.mode === 'whitelist' ? 'whitelist' : 'all', provinces: [...(cfg.region.provinces || [])], allowUnknown: cfg.region.allowUnknown === true },
    corsOrigins: [...cfg.corsOrigins],
  };
}

/* ── 管理端保存配置：校验 + Key 合并（打码/留空=沿用旧 Key） ─── */

function applyConfig(oldCfg, input, rt) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { ok: false, error: '配置格式不正确' };
  const cfg = JSON.parse(JSON.stringify(oldCfg));
  if (typeof input.enabled === 'boolean') cfg.enabled = input.enabled;

  if (input.providers !== undefined) {
    if (!Array.isArray(input.providers)) return { ok: false, error: '服务商列表格式不正确' };
    if (input.providers.length > 30) return { ok: false, error: '服务商最多 30 家' };
    const oldProviders = oldCfg.providers || [];
    const oldKeys = new Map();
    for (const op of oldProviders) for (const k of op.keys || []) oldKeys.set(k.id, k);
    const seenKeyIds = new Set();
    const usedProviderIds = new Set();
    const providers = [];
    for (const ip of input.providers) {
      if (!ip || typeof ip !== 'object') return { ok: false, error: '服务商项格式不正确' };
      const name = String(ip.name ?? '').trim().slice(0, 40) || '未命名服务商';
      const baseUrlRaw = String(ip.baseUrl ?? '').trim();
      if (!/^https?:\/\/[^\s]+$/i.test(baseUrlRaw)) return { ok: false, error: `「${name}」的接口地址须以 http:// 或 https:// 开头` };
      if (baseUrlRaw.length > 300) return { ok: false, error: `「${name}」的接口地址过长` };
      const baseUrl = baseUrlRaw.replace(/\/+$/, '');
      const model = String(ip.model ?? '').trim();
      if (!model) return { ok: false, error: `「${name}」须填写模型名` };
      if (model.length > 100) return { ok: false, error: `「${name}」的模型名过长` };
      let id = typeof ip.id === 'string' && oldProviders.some((p) => p.id === ip.id) && !usedProviderIds.has(ip.id) ? ip.id : newId('p');
      usedProviderIds.add(id);
      const rawKeys = Array.isArray(ip.keys) ? ip.keys : [];
      if (rawKeys.length > 30) return { ok: false, error: `「${name}」的 Key 最多 30 把` };
      const keys = [];
      const secrets = new Set();
      for (const rk of rawKeys) {
        if (!rk || typeof rk !== 'object') continue;
        const oldKey = typeof rk.id === 'string' && oldKeys.has(rk.id) ? oldKeys.get(rk.id) : null;
        const given = typeof rk.key === 'string' ? rk.key.trim() : '';
        let secret = '';
        if (oldKey) {
          // 留空或仍是打码串 → 沿用旧 Key；填了新值 → 替换（换 Key 不改其他配置）
          secret = given && !given.includes('••') ? given : oldKey.secret;
        } else {
          secret = given && !given.includes('••') ? given : '';
        }
        if (!secret) return { ok: false, error: `「${name}」有新增 Key 没填内容` };
        if (secret.length < 4 || secret.length > 400) return { ok: false, error: `「${name}」有一把 Key 长度不合法` };
        if (/\s/.test(secret)) return { ok: false, error: `「${name}」的 Key 不能包含空白字符` };
        if (secrets.has(secret)) continue;
        secrets.add(secret);
        let kid = oldKey && !seenKeyIds.has(oldKey.id) ? oldKey.id : newId('k');
        while (seenKeyIds.has(kid)) kid = newId('k');
        seenKeyIds.add(kid);
        keys.push({ id: kid, secret, enabled: rk.enabled !== false, createdAt: oldKey?.createdAt || Date.now() });
      }
      providers.push({ id, name, baseUrl, model, enabled: ip.enabled !== false, keys });
    }
    for (const kid of [...rt.cooldowns.keys()]) if (!seenKeyIds.has(kid)) rt.cooldowns.delete(kid);
    for (const kid of [...rt.errors.keys()]) if (!seenKeyIds.has(kid)) rt.errors.delete(kid);
    rt.cursor = 0;
    cfg.providers = providers;
  }

  if (input.time !== undefined) {
    const t = input.time && typeof input.time === 'object' ? input.time : {};
    const wins = [];
    if (Array.isArray(t.windows)) {
      if (t.windows.length > 12) return { ok: false, error: '时段最多 12 条' };
      const okT = (s) => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(s || ''));
      for (const w of t.windows) {
        if (!w || typeof w !== 'object') continue;
        const days = Array.isArray(w.days) ? [...new Set(w.days.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort() : [];
        if (!okT(w.start) || !okT(w.end)) return { ok: false, error: '时段时间格式应为 HH:MM' };
        if (!days.length) return { ok: false, error: '每条时段至少选一天' };
        wins.push({ days, start: w.start, end: w.end });
      }
    }
    cfg.time = { enabled: t.enabled === true, windows: wins };
  }

  if (input.quota !== undefined) {
    const q = input.quota && typeof input.quota === 'object' ? input.quota : {};
    const intOr = (v, def) => {
      const n = Number(v);
      return Number.isFinite(n) && n >= 0 ? Math.min(Math.floor(n), 10_000_000) : def;
    };
    cfg.quota = { perIpDaily: intOr(q.perIpDaily, cfg.quota.perIpDaily), totalDaily: intOr(q.totalDaily, cfg.quota.totalDaily) };
  }

  if (input.region !== undefined) {
    const r = input.region && typeof input.region === 'object' ? input.region : {};
    const mode = r.mode === 'whitelist' ? 'whitelist' : 'all';
    const provinces = Array.isArray(r.provinces) ? [...new Set(r.provinces.filter((p) => PROVINCES.includes(p)))] : [];
    cfg.region = { mode, provinces, allowUnknown: r.allowUnknown === true };
  }

  return { ok: true, config: cfg };
}

/* ── 存储：JSON 文件（自托管） ─────────────────────────────── */

export function createFileStore(file) {
  const dir = path.dirname(file);
  return {
    async load() {
      try {
        const raw = await fs.promises.readFile(file, 'utf8');
        return JSON.parse(raw);
      } catch (e) {
        if (e && e.code === 'ENOENT') return null;
        throw e;
      }
    },
    async save(data) {
      await fs.promises.mkdir(dir, { recursive: true });
      const tmp = `${file}.${process.pid}.tmp`;
      await fs.promises.writeFile(tmp, JSON.stringify(data, null, 2), 'utf8');
      await fs.promises.rename(tmp, file);
    },
  };
}

/** 内存 store（自测用） */
export function createMemoryStore() {
  let doc = null;
  return {
    async load() {
      return doc ? JSON.parse(JSON.stringify(doc)) : null;
    },
    async save(data) {
      doc = JSON.parse(JSON.stringify(data));
    },
  };
}

/** 给状态设置管理口令（首次初始化 / 命令行改口令共用；同时轮换令牌签名密钥） */
export function setAdminPasswordInState(state, pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  const secret = crypto.randomBytes(32).toString('hex');
  state.config = normalizeLoadedConfig(state.config);
  state.config.admin = { salt, hash: hashPassword(pw, salt), secret };
  return state;
}

/* ── 主体 ─────────────────────────────────────────────────── */

export function createPool(options = {}) {
  const store = options.store;
  if (!store) throw new Error('createPool 需要 store');
  const geoLookup = typeof options.geo === 'function' ? options.geo : geoLookupViaApi;
  const now = typeof options.now === 'function' ? options.now : () => Date.now();
  const corsMode = options.cors !== false;

  let state = { config: defaultConfig(), usage: emptyUsage() };
  /** 首次初始化时生成的管理口令（只给启动日志用，不落盘明文） */
  let initialPassword = '';

  const rt = {
    cursor: 0,
    cooldowns: new Map(), // keyId -> untilMs
    errors: new Map(), // keyId -> { status, at }
    geo: new Map(), // ip -> { p, exp }
    loginFails: new Map(), // ip -> { n, until }
  };

  let saving = Promise.resolve();
  function queueSave() {
    const snapshot = { config: state.config, usage: state.usage };
    saving = saving
      .then(() => store.save(JSON.parse(JSON.stringify(snapshot))))
      .catch((e) => {
        console.error('[pool] 状态保存失败：', e && e.message ? e.message : e);
      });
    return saving;
  }

  function rollUsage() {
    const day = shanghai(now()).date;
    if (!state.usage || state.usage.day !== day) state.usage = { day, total: 0, byIp: {}, byProvince: {} };
    if (!state.usage.byIp) state.usage.byIp = {};
    if (!state.usage.byProvince) state.usage.byProvince = {};
    return state.usage;
  }

  async function provinceOf(ip) {
    const t = now();
    const hit = rt.geo.get(ip);
    if (hit && hit.exp > t) return hit.p;
    let p = '';
    try {
      p = normalizeProvince(await geoLookup(ip));
    } catch {
      p = '';
    }
    if (rt.geo.size > 5000) rt.geo.delete(rt.geo.keys().next().value);
    rt.geo.set(ip, { p, exp: t + (p ? 12 * 3600_000 : 30 * 60_000) });
    return p;
  }

  function hasUsableKey() {
    return state.config.providers.some((p) => p.enabled && p.keys.some((k) => k.enabled && k.secret));
  }

  async function evaluate(ip) {
    const cfg = state.config;
    const usage = rollUsage();
    let reason = null;
    let province = '';
    if (cfg.enabled !== true) reason = 'disabled';
    else if (!hasUsableKey()) reason = 'empty';
    else if (!timeAllowed(cfg.time, now())) reason = 'time';
    else if (cfg.region.mode === 'whitelist') {
      province = await provinceOf(ip);
      if (!regionAllowed(cfg.region, province)) reason = 'region';
    }
    if (!reason) {
      const usedIp = Number(usage.byIp[ip] || 0);
      if (cfg.quota.perIpDaily > 0 && usedIp >= cfg.quota.perIpDaily) reason = 'quota_ip';
      else if (cfg.quota.totalDaily > 0 && usage.total >= cfg.quota.totalDaily) reason = 'quota_total';
    }
    const usedIp = Number(usage.byIp[ip] || 0);
    const perIp = cfg.quota.perIpDaily;
    const total = cfg.quota.totalDaily;
    return {
      province,
      status: {
        ok: true,
        service: 'legal-calc-api-pool',
        available: !reason,
        reason,
        perIp: { used: usedIp, limit: perIp, left: perIp > 0 ? Math.max(0, perIp - usedIp) : -1 },
        total: { used: usage.total, limit: total, left: total > 0 ? Math.max(0, total - usage.total) : -1 },
        timeEnabled: cfg.time.enabled === true,
        regionMode: cfg.region.mode === 'whitelist' ? 'whitelist' : 'all',
        day: usage.day,
      },
    };
  }

  /* ── 候选 Key 队列（全局轮询 + 冷却优先） ── */

  function allCandidates() {
    const all = [];
    for (const p of state.config.providers) {
      if (p.enabled !== true) continue;
      for (const k of p.keys || []) {
        if (k.enabled !== false && k.secret) {
          all.push({ idx: all.length, providerId: p.id, providerName: p.name, baseUrl: p.baseUrl, model: p.model, keyId: k.id, secret: k.secret });
        }
      }
    }
    return all;
  }

  function orderedCandidates(all) {
    if (!all.length) return [];
    const start = ((rt.cursor % all.length) + all.length) % all.length;
    const ring = [...all.slice(start), ...all.slice(0, start)];
    const t = now();
    const fresh = ring.filter((c) => !(rt.cooldowns.get(c.keyId) > t));
    const cooling = ring.filter((c) => rt.cooldowns.get(c.keyId) > t);
    return [...fresh, ...cooling];
  }

  function markFailure(keyId, status) {
    let ms = 30_000;
    if (status === 401 || status === 403) ms = 10 * 60_000;
    else if (status === 429) ms = 60_000;
    else if (status === 400 || status === 404) ms = 5 * 60_000;
    else if (status === 0 || status >= 500) ms = 30_000;
    rt.cooldowns.set(keyId, now() + ms);
    rt.errors.set(keyId, { status, at: now() });
  }

  function upstreamUrl(baseUrl) {
    const b = String(baseUrl || '').replace(/\/+$/, '');
    return /\/chat\/completions$/i.test(b) ? b : `${b}/chat/completions`;
  }

  /* ── HTTP 小件 ── */

  function corsFor(req) {
    if (!corsMode) return {};
    const origin = String(req.headers?.origin || '');
    if (!origin || !state.config.corsOrigins.includes(origin)) return {};
    return {
      'Access-Control-Allow-Origin': origin,
      Vary: 'Origin',
      'Access-Control-Allow-Methods': 'GET,POST,PUT,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type,Authorization',
      'Access-Control-Max-Age': '600',
    };
  }

  function sendJson(res, status, obj, cors) {
    if (res.headersSent) {
      try {
        res.end();
      } catch {
        /* ignore */
      }
      return;
    }
    const body = JSON.stringify(obj);
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...(cors || {}),
    });
    res.end(body);
  }

  function fail(res, status, code, message, cors) {
    sendJson(res, status, { ok: false, error: { code, message } }, cors);
  }

  function readBody(req) {
    return new Promise((resolve, reject) => {
      let size = 0;
      const chunks = [];
      req.on('data', (c) => {
        size += c.length;
        if (size > MAX_BODY) {
          const err = new Error('body too large');
          err.status = 413;
          reject(err);
          try {
            req.destroy();
          } catch {
            /* ignore */
          }
          return;
        }
        chunks.push(c);
      });
      req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      req.on('error', reject);
    });
  }

  /* ── 口令与令牌 ── */

  function checkPassword(pw) {
    const { salt, hash } = state.config.admin;
    if (!salt || !hash) return false;
    try {
      const got = crypto.scryptSync(String(pw), salt, 32);
      const want = Buffer.from(hash, 'hex');
      return got.length === want.length && crypto.timingSafeEqual(got, want);
    } catch {
      return false;
    }
  }

  function signToken(exp) {
    const body = Buffer.from(JSON.stringify({ exp })).toString('base64url');
    const sig = crypto.createHmac('sha256', state.config.admin.secret).update(body).digest('base64url');
    return `${body}.${sig}`;
  }

  function verifyToken(token) {
    if (!token || !token.includes('.')) return false;
    const [body, sig] = token.split('.');
    try {
      const want = crypto.createHmac('sha256', state.config.admin.secret).update(body).digest();
      const got = Buffer.from(sig, 'base64url');
      if (got.length !== want.length || !crypto.timingSafeEqual(got, want)) return false;
      const o = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
      return typeof o.exp === 'number' && o.exp > now();
    } catch {
      return false;
    }
  }

  /* ── 路由处理 ── */

  async function handleLogin(req, res, cors) {
    const ip = clientIp(req);
    const lock = rt.loginFails.get(ip);
    if (lock && lock.until > now()) return fail(res, 429, 'admin_locked', '尝试次数过多，请稍后再试', cors);
    let body = {};
    try {
      body = JSON.parse((await readBody(req)) || '{}');
    } catch {
      return fail(res, 400, 'bad_request', '请求格式不正确', cors);
    }
    const pwd = typeof body.password === 'string' ? body.password : '';
    if (!pwd || !checkPassword(pwd)) {
      const prev = lock && lock.until > now() ? lock.n : 0;
      const n = prev + 1;
      rt.loginFails.set(ip, { n, until: n >= LOGIN_MAX_FAIL ? now() + LOGIN_LOCK_MS : 0 });
      return fail(res, 401, 'admin_bad_password', '管理口令不正确', cors);
    }
    rt.loginFails.delete(ip);
    const exp = now() + ADMIN_TTL_MS;
    return sendJson(res, 200, { ok: true, token: signToken(exp), exp }, cors);
  }

  function persistNoUsage() {
    return queueSave();
  }

  async function handleAdmin(req, res, pathname, cors) {
    const auth = String(req.headers?.authorization || '');
    const token = auth.toLowerCase().startsWith('bearer ') ? auth.slice(7).trim() : '';
    if (!verifyToken(token)) return fail(res, 401, 'admin_unauthorized', '管理登录已失效，请重新输入口令', cors);

    if (pathname === '/pool/admin/state' && req.method === 'GET') {
      const u = rollUsage();
      const topIps = Object.entries(u.byIp)
        .map(([ip, n]) => ({ ip, n: Number(n) || 0 }))
        .sort((a, b) => b.n - a.n)
        .slice(0, 12);
      return sendJson(
        res,
        200,
        {
          ok: true,
          config: sanitizeConfig(state.config),
          usage: { day: u.day, total: u.total, ips: Object.keys(u.byIp).length, byProvince: u.byProvince, topIps },
          provinces: PROVINCES,
          serverTime: now(),
          keyErrors: Object.fromEntries([...rt.errors.entries()].map(([kid, e]) => [kid, { status: e.status, at: e.at }])),
        },
        cors,
      );
    }

    if (pathname === '/pool/admin/config' && req.method === 'PUT') {
      let body;
      try {
        body = JSON.parse((await readBody(req)) || '{}');
      } catch {
        return fail(res, 400, 'bad_request', '请求格式不正确', cors);
      }
      const r = applyConfig(state.config, body, rt);
      if (!r.ok) return fail(res, 400, 'bad_config', r.error, cors);
      state.config = r.config;
      await persistNoUsage();
      return sendJson(res, 200, { ok: true, config: sanitizeConfig(state.config) }, cors);
    }

    if (pathname === '/pool/admin/kill' && req.method === 'POST') {
      state.config.enabled = false;
      await persistNoUsage();
      return sendJson(res, 200, { ok: true, enabled: false }, cors);
    }

    if (pathname === '/pool/admin/test' && req.method === 'POST') {
      let body = {};
      try {
        body = JSON.parse((await readBody(req)) || '{}');
      } catch {
        return fail(res, 400, 'bad_request', '请求格式不正确', cors);
      }
      const provider = state.config.providers.find((p) => p.id === String(body.providerId || ''));
      if (!provider) return fail(res, 404, 'not_found', '找不到这个服务商', cors);
      const keys = (provider.keys || []).filter((k) => k.secret).slice(0, 3);
      const results = [];
      for (const k of keys) {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 20_000);
        try {
          const r = await fetch(upstreamUrl(provider.baseUrl), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${k.secret}` },
            body: JSON.stringify({ model: provider.model, messages: [{ role: 'user', content: 'ping' }], max_tokens: 1, stream: false }),
            signal: ctrl.signal,
          });
          try {
            await r.text();
          } catch {
            /* ignore */
          }
          results.push({ keyId: k.id, hint: keyHint(k.secret), ok: r.ok, status: r.status });
        } catch (e) {
          results.push({ keyId: k.id, hint: keyHint(k.secret), ok: false, status: 0, message: e && e.name === 'AbortError' ? '超时' : '连接失败' });
        } finally {
          clearTimeout(timer);
        }
      }
      return sendJson(res, 200, { ok: results.some((x) => x.ok), results }, cors);
    }

    return fail(res, 404, 'not_found', '接口不存在', cors);
  }

  function sanitizeMessages(input) {
    if (!Array.isArray(input) || !input.length || input.length > 20) return null;
    const out = [];
    let total = 0;
    for (const m of input) {
      if (!m || typeof m !== 'object') return null;
      const role = m.role === 'system' || m.role === 'assistant' || m.role === 'user' ? m.role : null;
      if (!role) return null;
      const c = m.content;
      if (typeof c === 'string') {
        total += c.length;
        out.push({ role, content: c });
      } else if (Array.isArray(c)) {
        const parts = [];
        for (const part of c) {
          if (!part || typeof part !== 'object') continue;
          if (part.type === 'text' && typeof part.text === 'string') {
            total += part.text.length;
            parts.push({ type: 'text', text: part.text });
          } else if (
            part.type === 'image_url' &&
            part.image_url &&
            typeof part.image_url.url === 'string' &&
            /^(https?:|data:image\/)/i.test(part.image_url.url)
          ) {
            total += 64;
            parts.push({ type: 'image_url', image_url: { url: part.image_url.url } });
          }
        }
        if (!parts.length) return null;
        out.push({ role, content: parts });
      } else {
        return null;
      }
    }
    if (total > 200_000) return null;
    return out;
  }

  async function handleChat(req, res, cors) {
    const ip = clientIp(req);
    let payload;
    try {
      payload = JSON.parse((await readBody(req)) || '{}');
    } catch (e) {
      return fail(res, e && e.status === 413 ? 413 : 400, 'bad_request', '请求内容过大或格式不正确', cors);
    }
    const messages = sanitizeMessages(payload && payload.messages);
    if (!messages) return fail(res, 400, 'bad_request', '问题内容为空或格式不正确', cors);
    const tRaw = Number(payload.temperature);
    const temperature = Number.isFinite(tRaw) ? Math.min(2, Math.max(0, tRaw)) : 0.3;
    const wantStream = payload.stream !== false;

    const ev = await evaluate(ip);
    if (!ev.status.available) {
      const map = {
        disabled: [403, 'pool_disabled', '站长共享通道已关闭'],
        empty: [503, 'pool_empty', '站长共享通道暂未配置可用 API'],
        time: [403, 'pool_time', '站长共享通道当前不在开放时段'],
        region: [403, 'pool_region', '站长共享通道不对您所在地区开放'],
        quota_ip: [429, 'pool_quota_ip', '您今日的共享提问次数已用完'],
        quota_total: [429, 'pool_quota_total', '今日共享提问总次数已用完'],
      };
      const hit = map[ev.status.reason] || [503, 'pool_disabled', '站长共享通道暂不可用'];
      return fail(res, hit[0], hit[1], hit[2], cors);
    }

    const all = allCandidates();
    const cands = orderedCandidates(all);
    if (!cands.length) return fail(res, 503, 'pool_empty', '站长共享通道暂未配置可用 API', cors);

    for (const cand of cands) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 120_000);
      let upstream;
      try {
        upstream = await fetch(upstreamUrl(cand.baseUrl), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${cand.secret}`,
            Accept: wantStream ? 'text/event-stream' : 'application/json',
          },
          body: JSON.stringify({ model: cand.model, messages, stream: wantStream, temperature }),
          signal: ctrl.signal,
        });
      } catch {
        clearTimeout(timer);
        markFailure(cand.keyId, 0);
        continue;
      }

      if (!upstream.ok) {
        clearTimeout(timer);
        try {
          await upstream.text();
        } catch {
          /* ignore */
        }
        markFailure(cand.keyId, upstream.status);
        continue;
      }

      // 选中这把 Key：清除错误、轮询指针后移、记一次用量
      rt.errors.delete(cand.keyId);
      rt.cooldowns.delete(cand.keyId);
      rt.cursor = (cand.idx + 1) % all.length;
      const u = rollUsage();
      u.total += 1;
      u.byIp[ip] = (u.byIp[ip] || 0) + 1;
      if (ev.province) u.byProvince[ev.province] = (u.byProvince[ev.province] || 0) + 1;
      void queueSave();

      // 客户端中途断开 → 同时中止上游
      res.on('close', () => {
        if (!res.writableEnded) {
          try {
            ctrl.abort();
          } catch {
            /* ignore */
          }
        }
      });

      const ctype = upstream.headers.get('content-type') || '';
      if (wantStream && upstream.body) {
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
          'X-Accel-Buffering': 'no',
          ...cors,
        });
        if (typeof res.flushHeaders === 'function') res.flushHeaders();
        try {
          for await (const chunk of upstream.body) {
            if (res.writableEnded || res.destroyed) break;
            res.write(chunk);
          }
        } catch {
          /* 上游或客户端中断：收到多少算多少 */
        } finally {
          clearTimeout(timer);
          try {
            res.end();
          } catch {
            /* ignore */
          }
        }
      } else {
        let text = '';
        try {
          text = await upstream.text();
        } catch {
          text = '';
        }
        clearTimeout(timer);
        if (!res.headersSent) {
          res.writeHead(200, { 'Content-Type': ctype || 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...cors });
          res.end(text);
        } else {
          res.end();
        }
      }
      return;
    }

    return fail(res, 502, 'pool_upstream', '站长共享通道暂时繁忙，请稍后再试', cors);
  }

  async function handle(req, res) {
    const cors = corsFor(req);
    try {
      const url = new URL(req.url || '/', 'http://pool.local');
      const pathname = url.pathname.replace(/\/+$/, '') || '/';
      if (req.method === 'OPTIONS') {
        res.writeHead(204, cors);
        res.end();
        return;
      }
      if (pathname === '/' || pathname === '/pool' || pathname === '/pool/health') {
        return sendJson(res, 200, { ok: true, service: 'legal-calc-api-pool' }, cors);
      }
      if (pathname === '/pool/status') {
        if (req.method !== 'GET') return fail(res, 405, 'method_not_allowed', '方法不支持', cors);
        const ev = await evaluate(clientIp(req));
        return sendJson(res, 200, ev.status, cors);
      }
      if (pathname === '/pool/chat') {
        if (req.method !== 'POST') return fail(res, 405, 'method_not_allowed', '方法不支持', cors);
        return await handleChat(req, res, cors);
      }
      if (pathname === '/pool/admin/login') {
        if (req.method !== 'POST') return fail(res, 405, 'method_not_allowed', '方法不支持', cors);
        return await handleLogin(req, res, cors);
      }
      if (pathname.startsWith('/pool/admin/')) return await handleAdmin(req, res, pathname, cors);
      return fail(res, 404, 'not_found', '接口不存在', cors);
    } catch (e) {
      try {
        if (!res.headersSent) fail(res, 500, 'internal_error', '服务内部错误', cors);
        else res.end();
      } catch {
        /* ignore */
      }
    }
  }

  async function init() {
    const loaded = await store.load();
    if (loaded && loaded.config) {
      state = {
        config: normalizeLoadedConfig(loaded.config),
        usage: loaded.usage && typeof loaded.usage === 'object' ? { ...emptyUsage(), ...loaded.usage } : emptyUsage(),
      };
    } else {
      state = { config: defaultConfig(), usage: emptyUsage() };
    }
    if (!state.config.admin.hash || !state.config.admin.secret) {
      const given = String(options.adminPassword || '').trim();
      const pw = given || randomPassword();
      setAdminPasswordInState(state, pw);
      // 只有随机生成的口令才回传给启动日志打印；调用方自己传进来的不用再提示
      if (!given) initialPassword = pw;
      await queueSave();
    }
  }

  const ready = init();

  return {
    ready,
    handle,
    get initialPassword() {
      return initialPassword;
    },
  };
}
