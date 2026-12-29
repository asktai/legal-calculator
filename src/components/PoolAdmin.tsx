/**
 * 隐藏管理页：站长共享 API 池（网页版 3.8.0）
 *
 * 入口：网页版地址后加 `?admin=pool`（可再带 `?pool=<服务地址>` 做本地/临时联调）；不在任何导航里露出。
 * 后端接口在 server/pool（口令登录换令牌；Key 只回打码，留空＝沿用已保存的）。
 * 能做的事：总开关与一键全部关闭、多厂商 × 多把 Key 的池子增删改（换 API / 换 Key）、
 * 分时段、分次数（每 IP 每日 / 全站每日）、分地区（34 省白名单）、连通性测试、今日用量。
 */
import { useEffect, useRef, useState } from 'react';
import { getPoolBase, setPoolBase } from '../core/apiPool';
import { PRODUCT_NAME } from '../core/version';

const TOKEN_KEY = 'legal-calculator.pool-admin-token';
const WEEK = ['日', '一', '二', '三', '四', '五', '六'];
/** 界面按 周一…周日 排 */
const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];

interface AdminKey {
  id?: string;
  hint?: string;
  /** 只有新填或要替换时才非空；留空＝沿用已保存的 Key */
  key?: string;
  enabled: boolean;
}
interface AdminProvider {
  id?: string;
  name: string;
  baseUrl: string;
  model: string;
  enabled: boolean;
  keys: AdminKey[];
}
interface AdminWindow {
  days: number[];
  start: string;
  end: string;
}
interface AdminConfig {
  enabled: boolean;
  providers: AdminProvider[];
  time: { enabled: boolean; windows: AdminWindow[] };
  quota: { perIpDaily: number; totalDaily: number };
  region: { mode: 'all' | 'whitelist'; provinces: string[]; allowUnknown: boolean };
  corsOrigins?: string[];
}
interface AdminUsage {
  day: string;
  total: number;
  ips: number;
  byProvince: Record<string, number>;
  topIps: { ip: string; n: number }[];
}
interface KeyErr {
  status: number;
  at: number;
}
interface AdminState {
  config: AdminConfig;
  usage: AdminUsage;
  provinces: string[];
  serverTime: number;
  keyErrors?: Record<string, KeyErr>;
}
interface TestResult {
  ok: boolean;
  results: { keyId: string; hint: string; ok: boolean; status: number; message?: string }[];
}

function cloneConfig(c: AdminConfig): AdminConfig {
  const d = JSON.parse(JSON.stringify(c)) as AdminConfig;
  d.providers = (d.providers || []).map((p) => ({
    ...p,
    keys: (p.keys || []).map((k) => ({ ...k, key: '' })),
  }));
  d.time = { enabled: !!d.time?.enabled, windows: d.time?.windows || [] };
  d.quota = { perIpDaily: Number(d.quota?.perIpDaily) || 0, totalDaily: Number(d.quota?.totalDaily) || 0 };
  d.region = { mode: d.region?.mode === 'whitelist' ? 'whitelist' : 'all', provinces: d.region?.provinces || [], allowUnknown: !!d.region?.allowUnknown };
  return d;
}

function errText(data: unknown): string {
  const e = (data as { error?: { message?: string } } | null)?.error;
  return (e && e.message) || '操作失败，请稍后再试';
}

function fmtTime(ms: number): string {
  try {
    const d = new Date(ms);
    const p = (n: number) => String(n).padStart(2, '0');
    return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  } catch {
    return '';
  }
}

export function PoolAdmin() {
  const [base, setBase] = useState(getPoolBase());
  const [addr, setAddr] = useState('');
  const [token, setToken] = useState<string>(() => {
    try {
      return sessionStorage.getItem(TOKEN_KEY) || '';
    } catch {
      return '';
    }
  });
  const [pwd, setPwd] = useState('');
  const [state, setState] = useState<AdminState | null>(null);
  const [draft, setDraft] = useState<AdminConfig | null>(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const [loginMsg, setLoginMsg] = useState('');
  const [toast, setToast] = useState('');
  const [testRes, setTestRes] = useState<Record<string, TestResult>>({});
  const timer = useRef<number | null>(null);

  const flash = (m: string) => {
    setToast(m);
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setToast(''), 2400);
  };

  useEffect(() => {
    const old = document.title;
    document.title = `站长 API 池 · ${PRODUCT_NAME}`;
    return () => {
      document.title = old;
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, []);

  async function request(
    method: string,
    path: string,
    body: unknown,
    tk: string,
  ): Promise<{ status: number; data: Record<string, unknown> }> {
    const headers: Record<string, string> = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (tk) headers.Authorization = `Bearer ${tk}`;
    try {
      const res = await fetch(`${base}${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        cache: 'no-store',
      });
      let data: Record<string, unknown> = {};
      try {
        data = (await res.json()) as Record<string, unknown>;
      } catch {
        /* 非 JSON 响应 */
      }
      return { status: res.status, data };
    } catch {
      return { status: 0, data: { error: { message: '连不上站长池服务：检查地址、网络，以及服务端是否已启动' } } };
    }
  }

  async function loadState(tk: string) {
    setBusy('load');
    setErr('');
    const r = await request('GET', '/pool/admin/state', undefined, tk);
    setBusy('');
    if (r.status === 401) {
      setToken('');
      try {
        sessionStorage.removeItem(TOKEN_KEY);
      } catch {
        /* ignore */
      }
      setState(null);
      setDraft(null);
      setDirty(false);
      setLoginMsg('登录已失效，请重新输入管理口令');
      return;
    }
    if (r.status !== 200 || !r.data.config) {
      setErr(errText(r.data));
      return;
    }
    const st = r.data as unknown as AdminState;
    setState(st);
    setDraft(cloneConfig(st.config));
    setDirty(false);
  }

  useEffect(() => {
    if (base && token) void loadState(token);
    // 只在首次进入时自动恢复会话
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const doLogin = async () => {
    if (!base || busy) return;
    if (!pwd.trim()) {
      setLoginMsg('请输入管理口令');
      return;
    }
    setBusy('login');
    setLoginMsg('');
    const r = await request('POST', '/pool/admin/login', { password: pwd }, '');
    setBusy('');
    if (r.status === 200 && typeof r.data.token === 'string') {
      const tk = r.data.token;
      setToken(tk);
      try {
        sessionStorage.setItem(TOKEN_KEY, tk);
      } catch {
        /* 隐私模式：本次页面有效 */
      }
      setPwd('');
      await loadState(tk);
    } else {
      setLoginMsg(errText(r.data) || '登录失败');
    }
  };

  const logout = () => {
    setToken('');
    try {
      sessionStorage.removeItem(TOKEN_KEY);
    } catch {
      /* ignore */
    }
    setState(null);
    setDraft(null);
    setDirty(false);
    setTestRes({});
    setPwd('');
  };

  const mutate = (fn: (d: AdminConfig) => void) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const next = cloneConfig(prev);
      fn(next);
      return next;
    });
    setDirty(true);
  };

  const save = async () => {
    if (!draft || busy) return;
    setBusy('save');
    setErr('');
    const payload = {
      enabled: draft.enabled,
      providers: draft.providers.map((p) => ({
        ...(p.id ? { id: p.id } : {}),
        name: p.name,
        baseUrl: p.baseUrl,
        model: p.model,
        enabled: p.enabled,
        keys: p.keys.map((k) => ({ ...(k.id ? { id: k.id } : {}), key: (k.key || '').trim(), enabled: k.enabled })),
      })),
      time: draft.time,
      quota: draft.quota,
      region: draft.region,
    };
    const r = await request('PUT', '/pool/admin/config', payload, token);
    setBusy('');
    if (r.status === 200 && r.data.config) {
      const cfg = r.data.config as unknown as AdminConfig;
      setState((s) => (s ? { ...s, config: cfg } : s));
      setDraft(cloneConfig(cfg));
      setDirty(false);
      flash('已保存，立即生效');
      await loadState(token);
    } else if (r.status === 401) {
      logout();
      setLoginMsg('登录已失效，请重新输入管理口令');
    } else {
      setErr(errText(r.data));
    }
  };

  const killAll = async () => {
    if (busy) return;
    setBusy('kill');
    setErr('');
    const r = await request('POST', '/pool/admin/kill', {}, token);
    setBusy('');
    if (r.status === 200) {
      setState((s) => (s ? { ...s, config: { ...s.config, enabled: false } } : s));
      setDraft((d) => (d ? { ...d, enabled: false } : d));
      flash('已关闭全部共享 API，立即生效');
    } else if (r.status === 401) {
      logout();
    } else {
      setErr(errText(r.data));
    }
  };

  const enableAll = async () => {
    if (busy) return;
    setBusy('enable');
    setErr('');
    const r = await request('PUT', '/pool/admin/config', { enabled: true }, token);
    setBusy('');
    if (r.status === 200) {
      setState((s) => (s ? { ...s, config: { ...s.config, enabled: true } } : s));
      setDraft((d) => (d ? { ...d, enabled: true } : d));
      flash('已重新开启共享通道');
    } else if (r.status === 401) {
      logout();
    } else {
      setErr(errText(r.data));
    }
  };

  const testProvider = async (pid?: string) => {
    if (!pid || busy) return;
    setBusy(`test:${pid}`);
    setErr('');
    const r = await request('POST', '/pool/admin/test', { providerId: pid }, token);
    setBusy('');
    if (r.status === 200 && Array.isArray(r.data.results)) {
      setTestRes((prev) => ({ ...prev, [pid]: { ok: !!r.data.ok, results: r.data.results as TestResult['results'] } }));
    } else if (r.status === 401) {
      logout();
    } else {
      setErr(errText(r.data));
    }
  };

  /* ── 未配置服务地址 ── */

  if (!base) {
    return (
      <div className="pa-wrap">
        <div className="pa-card pa-login">
          <h1 className="pa-title">站长 API 池 · 管理台</h1>
          <p className="pa-tip">
            当前页面还没配置站长池服务地址。正式接入后地址写在 <code>src/core/apiPool.ts</code> 的 <code>POOL_API_BASE</code>；
            本地或临时调试可在地址后加 <code>?pool=http://127.0.0.1:8787&amp;admin=pool</code>，或在这里填一次（只记在本机浏览器）。
          </p>
          <div className="pa-addr-row">
            <input
              className="pa-in"
              value={addr}
              onChange={(e) => setAddr(e.target.value)}
              placeholder="http://127.0.0.1:8787"
              autoComplete="off"
              spellCheck={false}
            />
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                const v = addr.trim();
                if (!/^https?:\/\//i.test(v)) {
                  setLoginMsg('地址要以 http:// 或 https:// 开头');
                  return;
                }
                setPoolBase(v);
                setBase(getPoolBase());
                setLoginMsg('');
              }}
            >
              记住地址
            </button>
          </div>
          {loginMsg && <div className="pa-err">{loginMsg}</div>}
        </div>
      </div>
    );
  }

  /* ── 口令登录 ── */

  if (!state || !draft) {
    return (
      <div className="pa-wrap">
        <div className="pa-card pa-login">
          <div className="pa-eyebrow">ADMIN · {base.replace(/^https?:\/\//, '')}</div>
          <h1 className="pa-title">站长 API 池 · 管理台</h1>
          <p className="pa-tip">
            输入站长池的管理口令（服务端首次启动时在控制台打印；忘了可在服务器上执行
            <code>node server/pool/server.mjs --set-password=新口令</code> 重设）。
          </p>
          <div className="pa-addr-row">
            <input
              className="pa-in"
              type="password"
              value={pwd}
              onChange={(e) => setPwd(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void doLogin();
              }}
              placeholder="管理口令"
              autoComplete="off"
            />
            <button type="button" className="btn btn-primary" onClick={() => void doLogin()} disabled={busy === 'login' || busy === 'load'}>
              {busy === 'login' || busy === 'load' ? '校验中…' : '进入管理台'}
            </button>
          </div>
          {(loginMsg || err) && <div className="pa-err">{loginMsg || err}</div>}
        </div>
      </div>
    );
  }

  /* ── 管理台 ── */

  const st = state;
  const cfg = draft;
  const usage = st.usage;

  const keyStatus = (pid: string | undefined, k: AdminKey): { text: string; cls: string } | null => {
    if (!pid) return null;
    const t = testRes[pid];
    const hit = t?.results.find((x) => x.keyId === k.id);
    if (hit) return hit.ok ? { text: `测试通过 HTTP ${hit.status}`, cls: 'ok' } : { text: `测试失败${hit.status ? ` HTTP ${hit.status}` : hit.message ? `（${hit.message}）` : ''}`, cls: 'bad' };
    if (k.id && st.keyErrors && st.keyErrors[k.id]) {
      const e = st.keyErrors[k.id];
      return { text: `最近失败${e.status ? ` HTTP ${e.status}` : '（网络/超时）'}${e.at ? ` · ${fmtTime(e.at)}` : ''}`, cls: 'bad' };
    }
    return null;
  };

  const provByOrder = cfg.providers;

  return (
    <div className="pa-wrap">
      <div className="pa-top">
        <div>
          <div className="pa-eyebrow">ADMIN · {base.replace(/^https?:\/\//, '')}</div>
          <h1 className="pa-title">站长 API 池 · 管理台</h1>
        </div>
        <div className="pa-top-act">
          <button type="button" className="pa-mini" onClick={() => void loadState(token)} disabled={busy === 'load'}>
            {busy === 'load' ? '刷新中…' : '刷新'}
          </button>
          <button type="button" className="pa-mini" onClick={logout}>
            退出
          </button>
        </div>
      </div>

      {err && <div className="pa-err pa-err-bar">{err}</div>}

      {/* 总开关 + 一键全部关闭 */}
      <section className={`pa-card pa-status${st.config.enabled ? '' : ' off'}`}>
        <div className="pa-status-t">
          <span className={`pa-dot${st.config.enabled ? ' on' : ''}`} />
          <div>
            <b>共享 API 池：{st.config.enabled ? '开启中' : '已关闭'}</b>
            <p>
              {st.config.enabled
                ? '用户提问会优先走这里；关闭后立即停用你提供的全部 API，用户自动回退平台免费通道或自己的 API。'
                : '当前所有用户都不会走站长共享通道（平台免费通道与用户自有 API 不受影响）。'}
            </p>
          </div>
        </div>
        <div className="pa-status-act">
          {st.config.enabled ? (
            <button type="button" className="pa-danger" onClick={() => void killAll()} disabled={busy === 'kill'}>
              {busy === 'kill' ? '关闭中…' : '一键全部关闭'}
            </button>
          ) : (
            <button type="button" className="btn btn-primary" onClick={() => void enableAll()} disabled={busy === 'enable'}>
              重新开启
            </button>
          )}
        </div>
      </section>

      {/* 今日用量 */}
      <section className="pa-card">
        <div className="pa-card-h">
          <h2>今日用量 · {usage.day || '—'}</h2>
          <span className="pa-dim">按北京时间自然日统计</span>
        </div>
        <div className="pa-stats">
          <div className="pa-stat">
            <b>{usage.total}</b>
            <span>总提问次数</span>
          </div>
          <div className="pa-stat">
            <b>{usage.ips}</b>
            <span>使用过的 IP 数</span>
          </div>
          <div className="pa-stat">
            <b>{cfg.quota.perIpDaily > 0 ? cfg.quota.perIpDaily : '不限'}</b>
            <span>每 IP 每日上限</span>
          </div>
          <div className="pa-stat">
            <b>{cfg.quota.totalDaily > 0 ? cfg.quota.totalDaily : '不限'}</b>
            <span>全站每日上限</span>
          </div>
        </div>
        {Object.keys(usage.byProvince || {}).length > 0 && (
          <div className="pa-chips">
            {Object.entries(usage.byProvince)
              .sort((a, b) => b[1] - a[1])
              .map(([p, n]) => (
                <span className="pa-chip" key={p}>
                  {p} · {n}
                </span>
              ))}
          </div>
        )}
        {usage.topIps.length > 0 && (
          <div className="pa-toplis">
            <span className="pa-dim">使用最多的 IP：</span>
            {usage.topIps.slice(0, 6).map((x) => (
              <span className="pa-chip" key={x.ip}>
                {x.ip} · {x.n}
              </span>
            ))}
          </div>
        )}
      </section>

      {/* API 池：多家厂商 × 多把 Key */}
      <section className="pa-card">
        <div className="pa-card-h">
          <h2>API 池（多家厂商 × 多把 Key）</h2>
          <span className="pa-dim">全局轮询；某把 Key 失败自动切下一把并暂时冷却</span>
        </div>
        <p className="pa-tip">
          每个服务商填一个 OpenAI 兼容接口（接口地址以 <code>/v1</code> 结尾即可，自动补 <code>/chat/completions</code>）和一个模型名；
          一家可以放多把 Key。要换 API：改地址/模型、停用旧服务商、加新服务商或换 Key，保存即生效。
        </p>
        {provByOrder.length === 0 && <p className="pa-warn">还没有服务商：点下面「＋ 添加服务商」，填上接口地址、模型名和至少一把 Key，再保存。</p>}
        {provByOrder.map((p, pi) => {
          const t = p.id ? testRes[p.id] : undefined;
          return (
            <div className="pa-prov" key={p.id || `new-${pi}`}>
              <div className="pa-prov-head">
                <span className="pa-prov-idx">{pi + 1}</span>
                <input
                  className="pa-in pa-prov-name"
                  value={p.name}
                  placeholder="服务商名称（如 DeepSeek / 通义千问）"
                  onChange={(e) =>
                    mutate((d) => {
                      d.providers[pi].name = e.target.value;
                    })
                  }
                  autoComplete="off"
                />
                <label className="pa-check">
                  <input
                    type="checkbox"
                    checked={p.enabled}
                    onChange={(e) =>
                      mutate((d) => {
                        d.providers[pi].enabled = e.target.checked;
                      })
                    }
                  />
                  启用
                </label>
                <button
                  type="button"
                  className="pa-mini"
                  onClick={() =>
                    mutate((d) => {
                      const [x] = d.providers.splice(pi, 1);
                      d.providers.splice(pi - 1, 0, x);
                    })
                  }
                  disabled={pi === 0}
                  title="上移（更优先试）"
                >
                  ↑
                </button>
                <button
                  type="button"
                  className="pa-mini"
                  onClick={() =>
                    mutate((d) => {
                      const [x] = d.providers.splice(pi, 1);
                      d.providers.splice(pi + 1, 0, x);
                    })
                  }
                  disabled={pi === provByOrder.length - 1}
                  title="下移"
                >
                  ↓
                </button>
                <button
                  type="button"
                  className="pa-mini pa-mini-del"
                  onClick={() =>
                    mutate((d) => {
                      d.providers.splice(pi, 1);
                    })
                  }
                >
                  删除
                </button>
                <button
                  type="button"
                  className="pa-mini"
                  onClick={() => void testProvider(p.id)}
                  disabled={!p.id || busy === `test:${p.id}`}
                  title={p.id ? '用现有 Key 发一次极小请求看连通性' : '先保存，再测试'}
                >
                  {busy === `test:${p.id}` ? '测试中…' : '测试连通'}
                </button>
              </div>
              <div className="pa-prov-row">
                <label>
                  <span>接口地址</span>
                  <input
                    className="pa-in"
                    value={p.baseUrl}
                    placeholder="https://api.deepseek.com/v1"
                    onChange={(e) =>
                      mutate((d) => {
                        d.providers[pi].baseUrl = e.target.value;
                      })
                    }
                    autoComplete="off"
                    spellCheck={false}
                  />
                </label>
                <label>
                  <span>模型名</span>
                  <input
                    className="pa-in"
                    value={p.model}
                    placeholder="deepseek-chat"
                    onChange={(e) =>
                      mutate((d) => {
                        d.providers[pi].model = e.target.value;
                      })
                    }
                    autoComplete="off"
                    spellCheck={false}
                  />
                </label>
              </div>
              {t && (
                <div className={`pa-test${t.ok ? ' ok' : ' bad'}`}>
                  测试结果：{t.ok ? '有可用 Key' : '当前全部 Key 未通过'}
                  {t.results.length > 0 && `（${t.results.map((x) => `${x.hint}: ${x.ok ? '可用' : x.status ? `HTTP ${x.status}` : x.message || '失败'}`).join('；')}）`}
                </div>
              )}
              <div className="pa-keys">
                {p.keys.map((k, ki) => {
                  const ks = keyStatus(p.id, k);
                  return (
                    <div className="pa-key" key={k.id || `newk-${ki}`}>
                      <div className="pa-key-main">
                        <span className={`pa-key-hint${k.id ? '' : ' pa-key-new'}`}>{k.id ? k.hint || '已保存' : '新 Key'}</span>
                        <input
                          className="pa-in pa-key-in"
                          type="password"
                          value={k.key || ''}
                          placeholder={k.id ? '留空＝沿用已保存的 Key；填写＝替换成新的' : '粘贴 API Key（sk-...）'}
                          onChange={(e) =>
                            mutate((d) => {
                              d.providers[pi].keys[ki].key = e.target.value;
                            })
                          }
                          autoComplete="off"
                          spellCheck={false}
                        />
                        <label className="pa-check">
                          <input
                            type="checkbox"
                            checked={k.enabled}
                            onChange={(e) =>
                              mutate((d) => {
                                d.providers[pi].keys[ki].enabled = e.target.checked;
                              })
                            }
                          />
                          启用
                        </label>
                        <button
                          type="button"
                          className="pa-mini pa-mini-del"
                          onClick={() =>
                            mutate((d) => {
                              d.providers[pi].keys.splice(ki, 1);
                            })
                          }
                        >
                          移除
                        </button>
                      </div>
                      {ks && <div className={`pa-key-st ${ks.cls}`}>{ks.text}</div>}
                    </div>
                  );
                })}
                <button
                  type="button"
                  className="pa-add"
                  onClick={() =>
                    mutate((d) => {
                      d.providers[pi].keys.push({ key: '', enabled: true });
                    })
                  }
                >
                  ＋ 加一把 Key
                </button>
              </div>
            </div>
          );
        })}
        <button
          type="button"
          className="pa-add"
          onClick={() =>
            mutate((d) => {
              d.providers.push({ name: '', baseUrl: '', model: '', enabled: true, keys: [{ key: '', enabled: true }] });
            })
          }
        >
          ＋ 添加服务商
        </button>
      </section>

      {/* 分时段 */}
      <section className="pa-card">
        <div className="pa-card-h">
          <h2>分时段</h2>
          <label className="pa-check">
            <input
              type="checkbox"
              checked={cfg.time.enabled}
              onChange={(e) =>
                mutate((d) => {
                  d.time.enabled = e.target.checked;
                })
              }
            />
            只在指定时段开放
          </label>
        </div>
        <p className="pa-tip">
          按北京时间；不勾选＝全天可用。每条选周几（可多选）＋起止时间；开始晚于结束视为跨午夜（如 22:00 至 02:00），起止相同视为全天。
        </p>
        {cfg.time.enabled && (
          <>
            {cfg.time.windows.length === 0 && <p className="pa-warn">还没加时段：开启后没有可用时段＝谁都用不了。</p>}
            {cfg.time.windows.map((w, wi) => (
              <div className="pa-win" key={wi}>
                <div className="pa-days">
                  {DAY_ORDER.map((d) => (
                    <button
                      type="button"
                      key={d}
                      className={`pa-day${w.days.includes(d) ? ' on' : ''}`}
                      onClick={() =>
                        mutate((dd) => {
                          const days = dd.time.windows[wi].days;
                          const i = days.indexOf(d);
                          if (i >= 0) days.splice(i, 1);
                          else days.push(d);
                          days.sort((a, b) => a - b);
                        })
                      }
                    >
                      {WEEK[d]}
                    </button>
                  ))}
                </div>
                <input
                  type="time"
                  className="pa-in pa-time"
                  value={w.start}
                  onChange={(e) =>
                    mutate((d) => {
                      d.time.windows[wi].start = e.target.value;
                    })
                  }
                />
                <span className="pa-dim">至</span>
                <input
                  type="time"
                  className="pa-in pa-time"
                  value={w.end}
                  onChange={(e) =>
                    mutate((d) => {
                      d.time.windows[wi].end = e.target.value;
                    })
                  }
                />
                <button
                  type="button"
                  className="pa-mini pa-mini-del"
                  onClick={() =>
                    mutate((d) => {
                      d.time.windows.splice(wi, 1);
                    })
                  }
                >
                  删除
                </button>
              </div>
            ))}
            <button
              type="button"
              className="pa-add"
              onClick={() =>
                mutate((d) => {
                  d.time.windows.push({ days: [...DAY_ORDER], start: '08:00', end: '22:00' });
                })
              }
            >
              ＋ 添加时段
            </button>
          </>
        )}
      </section>

      {/* 分使用次数 */}
      <section className="pa-card">
        <div className="pa-card-h">
          <h2>分使用次数</h2>
          <span className="pa-dim">按北京时间自然日；0 或留空＝不限</span>
        </div>
        <div className="pa-quota-row">
          <label>
            <span>每个 IP 每日最多问</span>
            <input
              className="pa-in pa-num"
              type="number"
              min={0}
              step={1}
              value={cfg.quota.perIpDaily}
              onChange={(e) =>
                mutate((d) => {
                  d.quota.perIpDaily = Math.max(0, Math.floor(Number(e.target.value) || 0));
                })
              }
            />
            <em>次（今日全站已用 {st.usage.total} 次）</em>
          </label>
          <label>
            <span>全站每日总次数上限</span>
            <input
              className="pa-in pa-num"
              type="number"
              min={0}
              step={1}
              value={cfg.quota.totalDaily}
              onChange={(e) =>
                mutate((d) => {
                  d.quota.totalDaily = Math.max(0, Math.floor(Number(e.target.value) || 0));
                })
              }
            />
            <em>次（今日已用 {st.usage.total} 次）</em>
          </label>
        </div>
      </section>

      {/* 分地区 */}
      <section className="pa-card">
        <div className="pa-card-h">
          <h2>分地区（按使用者 IP 归属省）</h2>
          <div className="pa-seg">
            <button
              type="button"
              className={cfg.region.mode === 'all' ? 'on' : ''}
              onClick={() =>
                mutate((d) => {
                  d.region.mode = 'all';
                })
              }
            >
              不限地区
            </button>
            <button
              type="button"
              className={cfg.region.mode === 'whitelist' ? 'on' : ''}
              onClick={() =>
                mutate((d) => {
                  d.region.mode = 'whitelist';
                })
              }
            >
              仅限白名单省份
            </button>
          </div>
        </div>
        <p className="pa-tip">
          归属地由服务端按使用者 IP 解析（pconline → ip-api，命中缓存）；白名单下不在列表里的省份返回「不对所在地区开放」。
        </p>
        {cfg.region.mode === 'whitelist' && (
          <>
            <div className="pa-provs">
              {st.provinces.map((name) => {
                const on = cfg.region.provinces.includes(name);
                return (
                  <button
                    type="button"
                    key={name}
                    className={`pa-prov-chip${on ? ' on' : ''}`}
                    onClick={() =>
                      mutate((d) => {
                        const i = d.region.provinces.indexOf(name);
                        if (i >= 0) d.region.provinces.splice(i, 1);
                        else d.region.provinces.push(name);
                      })
                    }
                  >
                    {name}
                  </button>
                );
              })}
            </div>
            <div className="pa-region-foot">
              <button
                type="button"
                className="pa-mini"
                onClick={() =>
                  mutate((d) => {
                    d.region.provinces = [...st.provinces];
                  })
                }
              >
                全选
              </button>
              <button
                type="button"
                className="pa-mini"
                onClick={() =>
                  mutate((d) => {
                    d.region.provinces = [];
                  })
                }
              >
                清空
              </button>
              <span className="pa-dim">已选 {cfg.region.provinces.length} 个</span>
              <label className="pa-check">
                <input
                  type="checkbox"
                  checked={cfg.region.allowUnknown}
                  onChange={(e) =>
                    mutate((d) => {
                      d.region.allowUnknown = e.target.checked;
                    })
                  }
                />
                识别不到省份的 IP 也放行
              </label>
            </div>
          </>
        )}
      </section>

      {(dirty || busy === 'save') && (
        <div className="pa-savebar">
          <span>{dirty ? '有未保存的修改' : '正在保存…'}</span>
          <button type="button" className="pa-mini" onClick={() => { if (state) { setDraft(cloneConfig(state.config)); setDirty(false); } }} disabled={busy === 'save'}>
            放弃修改
          </button>
          <button type="button" className="btn btn-primary" onClick={() => void save()} disabled={busy === 'save'}>
            {busy === 'save' ? '保存中…' : '保存修改'}
          </button>
        </div>
      )}

      {toast && (
        <div className="toast show" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
}
