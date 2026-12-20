/**
 * 「问 AI」对话面板 —— 主站（独立页 + 抽屉）、随身版（tab 页）共用同一个组件。
 *
 * 状态自己管（消息、输入、流式、额度），父组件只管两件事：
 * - onGoCalc：拿计划卡片里的 calcId + 校验过的参数，跳到计算器并预填；
 * - onClose：抽屉关闭按钮（页面内嵌时不传）。
 * 会话存 sessionStorage（关标签页即清），可一键清空。
 */
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import {
  askAi,
  aiErrorText,
  aiQuotaLeft,
  consumeAiQuota,
  cleanInput,
  getCustomApi,
  saveCustomApi,
  clearCustomApi,
  isFreeChannelBlocked,
  AI_DAILY_LIMIT,
  AI_DISCLAIMER,
  type AiPlan,
  type CustomApiConfig,
} from '../core/aiAsk';
import type { CalcValues } from '../core/types';

interface Props {
  onGoCalc: (calcId: string, values: CalcValues, run: boolean) => void;
  onClose?: () => void;
  variant?: 'page' | 'drawer';
}

interface Msg {
  id: number;
  role: 'u' | 'a';
  text: string;
  plan?: AiPlan | null;
  err?: string;
  streaming?: boolean;
}

const CHAT_KEY = 'legal-calculator.ai-chat';

/** 示例问题：点一下直接问，覆盖利息 / 劳动 / 诉讼费 / 时效 / 加班费五个高频场景 */
const SAMPLES = [
  '对方欠我 10 万，2024 年 3 月 1 日借的，一直没还，利息怎么算？',
  '公司无故辞退我，干了 3 年、月薪 8000，能拿多少赔偿？',
  '10 万元的民间借贷起诉，诉讼费要交多少？',
  '2019 年 5 月借出去的钱，现在起诉还来得及吗？',
  '月薪 8000，周末加班 2 天没调休，加班费怎么算？',
];

function loadChat(): Msg[] {
  try {
    const raw = JSON.parse(sessionStorage.getItem(CHAT_KEY) || '[]') as Msg[];
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((m) => m && (m.role === 'u' || m.role === 'a') && typeof m.text === 'string' && !m.streaming)
      .slice(-20);
  } catch {
    return [];
  }
}

function PlanCard({ plan, onGo }: { plan: AiPlan; onGo: Props['onGoCalc'] }) {
  return (
    <div className="ai-plan">
      <div className="ai-plan-head">
        <span className="ai-plan-ico">Σ</span>
        <b>{plan.title}</b>
      </div>
      {plan.filled.length > 0 && (
        <ul className="ai-plan-filled">
          {plan.filled.slice(0, 6).map((f) => (
            <li key={f.label}>
              <span>{f.label}</span>
              <b>{f.text}</b>
            </li>
          ))}
          {plan.filled.length > 6 && <li className="ai-plan-more">等共 {plan.filled.length} 项</li>}
        </ul>
      )}
      {plan.missing.length > 0 && (
        <div className="ai-plan-miss">还差：{plan.missing.join('、')}（点按钮去补全）</div>
      )}
      <button
        type="button"
        className="btn btn-primary ai-plan-go"
        onClick={() => onGo(plan.calcId, plan.values, plan.ready)}
      >
        {plan.ready ? '去计算器看结果 →' : '去补全参数 →'}
      </button>
    </div>
  );
}

export function AiAskPanel({ onGoCalc, onClose, variant = 'page' }: Props) {
  const [msgs, setMsgs] = useState<Msg[]>(loadChat);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [quota, setQuota] = useState(aiQuotaLeft);
  /** 用户自己的 API 配置（有值 = 不走免费通道、不占每日次数） */
  const [custom, setCustom] = useState<CustomApiConfig | null>(getCustomApi);
  /** 配置面板展开状态与草稿字段 */
  const [cfgOpen, setCfgOpen] = useState(false);
  const [cfgHint, setCfgHint] = useState<string | null>(null);
  const [cfgMsg, setCfgMsg] = useState<string | null>(null);
  const [fBase, setFBase] = useState('');
  const [fKey, setFKey] = useState('');
  const [fModel, setFModel] = useState('');
  /** 免费通道被服务端挡住（账号额度/校验），提示配置自己的 API */
  const [blocked, setBlocked] = useState(false);
  const [tip, setTip] = useState<string | null>(null);
  const tipTimer = useRef<number | null>(null);
  const idRef = useRef(Date.now());
  const abortRef = useRef<AbortController | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);

  const flash = (t: string) => {
    setTip(t);
    if (tipTimer.current) window.clearTimeout(tipTimer.current);
    tipTimer.current = window.setTimeout(() => setTip(null), 4000);
  };

  const openCfg = (hint?: string) => {
    setFBase(custom?.baseUrl ?? '');
    setFKey(custom?.apiKey ?? '');
    setFModel(custom?.model ?? '');
    setCfgMsg(null);
    setCfgHint(hint ?? null);
    setCfgOpen(true);
  };

  const saveCfg = () => {
    const saved = saveCustomApi({ baseUrl: fBase, apiKey: fKey, model: fModel });
    if (!saved) {
      setCfgMsg('请填写以 http:// 或 https:// 开头的接口地址，并填写模型名。');
      return;
    }
    setCustom(saved);
    setCfgOpen(false);
    setCfgMsg(null);
    setBlocked(false);
    flash(`已保存：接下来用你的 API（${saved.model}）提问，不占每日免费次数。`);
  };

  const removeCfg = () => {
    clearCustomApi();
    setCustom(null);
    setFBase('');
    setFKey('');
    setFModel('');
    setCfgOpen(false);
    setCfgMsg(null);
    setBlocked(false);
    flash(`已清除，切回免费通道（今日还可问 ${aiQuotaLeft()} 次）。`);
  };

  // 会话落 sessionStorage：切页、开关抽屉不丢；关标签页即清
  useEffect(() => {
    try {
      const keep = msgs
        .filter((m) => !m.streaming)
        .map((m) => ({ id: m.id, role: m.role, text: m.text, plan: m.plan ?? null }));
      sessionStorage.setItem(CHAT_KEY, JSON.stringify(keep.slice(-20)));
    } catch {
      /* 隐私模式：仅本次页面内存有效 */
    }
  }, [msgs]);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [msgs]);

  // 卸载时中止进行中的请求，避免流挂在后台
  useEffect(
    () => () => {
      abortRef.current?.abort();
      if (tipTimer.current) window.clearTimeout(tipTimer.current);
    },
    [],
  );

  const send = async (preset?: string) => {
    const q = cleanInput(preset ?? input);
    if (!q || busy) return;
    if (!custom && (blocked || !consumeAiQuota())) {
      setQuota(aiQuotaLeft());
      openCfg(
        blocked
          ? '免费通道暂时不可用（账号额度受限或校验未通过）。配置你自己的 API 就能继续问，用你的账号计费、不占免费次数；直接选计算器测算不受影响。'
          : `今天的 ${AI_DAILY_LIMIT} 次免费提问已用完。配置你自己的 API 就能继续问（用你的账号计费，不占免费次数）；明天免费次数也会重置。`,
      );
      return;
    }
    if (!preset) setInput('');
    const uid = ++idRef.current;
    const aid = ++idRef.current;
    // 历史只带最近 6 条；AI 上一轮的计划附在助手消息里，追问补参数时模型能接上
    const history = msgs
      .filter((m) => !m.streaming && m.text && !m.err)
      .slice(-6)
      .map((m) => ({
        role: (m.role === 'u' ? 'user' : 'assistant') as 'user' | 'assistant',
        content:
          m.role === 'a' && m.plan
            ? `${m.text}\n（上轮已选计算器 ${m.plan.calcId}，已填参数 ${JSON.stringify(m.plan.values)}）`
            : m.text,
      }));
    setMsgs((p) => [
      ...p,
      { id: uid, role: 'u', text: q },
      { id: aid, role: 'a', text: '', streaming: true },
    ]);
    setBusy(true);
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    let shown = '';
    try {
      const reply = await askAi({
        question: q,
        history,
        signal: ctrl.signal,
        onDelta: (t) => {
          shown = t;
          setMsgs((p) => p.map((m) => (m.id === aid ? { ...m, text: t } : m)));
        },
      });
      const stoppedEmpty = ctrl.signal.aborted && !reply.text && !reply.plan;
      const finalText = reply.text || (reply.plan ? '已帮你选好计算器，点下面按钮去算。' : shown);
      setMsgs((p) =>
        p.map((m) =>
          m.id === aid
            ? {
                ...m,
                text: finalText,
                plan: reply.plan,
                streaming: false,
                err: stoppedEmpty ? '已停止生成' : undefined,
              }
            : m,
        ),
      );
    } catch (e) {
      if (ctrl.signal.aborted) {
        setMsgs((p) => p.map((m) => (m.id === aid ? { ...m, text: shown || '已停止生成', streaming: false } : m)));
        return;
      }
      const msg = aiErrorText(e);
      setMsgs((p) => p.map((m) => (m.id === aid ? { ...m, text: shown, streaming: false, err: msg } : m)));
      if (!custom && isFreeChannelBlocked(e)) {
        setBlocked(true);
        openCfg('免费通道暂时不可用（账号额度受限或校验未通过）。配置你自己的 API 可以继续问，直接选计算器测算不受影响。');
      }
    } finally {
      abortRef.current = null;
      setBusy(false);
      setQuota(aiQuotaLeft());
    }
  };

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void send();
    }
  };

  const clear = () => {
    if (busy) return;
    setMsgs([]);
    try {
      sessionStorage.removeItem(CHAT_KEY);
    } catch {
      /* ignore */
    }
    taRef.current?.focus();
  };

  return (
    <div className={`ai-panel ai-panel-${variant}`}>
      <div className="ai-head">
        <div className="ai-head-t">
          <b>问 AI</b>
          <span>说一句话，帮你选计算器、填参数</span>
        </div>
        <div className="ai-head-act">
          <button
            type="button"
            className={`ai-head-btn${custom ? ' on' : ''}`}
            onClick={() => (cfgOpen ? setCfgOpen(false) : openCfg())}
            title="免费次数用完？配置自己的 API 继续问"
          >
            {custom ? '我的 API ✓' : '我的 API'}
          </button>
          {msgs.length > 0 && (
            <button type="button" className="ai-head-btn" onClick={clear} disabled={busy}>
              清空
            </button>
          )}
          {onClose && (
            <button type="button" className="ai-head-btn ai-close" onClick={onClose} aria-label="关闭">
              ✕
            </button>
          )}
        </div>
      </div>

      {cfgOpen && (
        <div className="ai-cfg">
          <div className="ai-cfg-head">
            <b>用你自己的 API</b>
            <span>OpenAI 兼容接口（DeepSeek / 通义千问 / Kimi / 智谱等）</span>
          </div>
          {cfgHint && <div className="ai-cfg-hint">{cfgHint}</div>}
          <label className="ai-cfg-row">
            <span>接口地址</span>
            <input
              value={fBase}
              onChange={(e) => setFBase(e.target.value)}
              placeholder="https://api.deepseek.com/v1"
              autoComplete="off"
              spellCheck={false}
              inputMode="url"
            />
          </label>
          <label className="ai-cfg-row">
            <span>API Key</span>
            <input
              type="password"
              value={fKey}
              onChange={(e) => setFKey(e.target.value)}
              placeholder="sk-...（本地服务可不填）"
              autoComplete="off"
              spellCheck={false}
            />
          </label>
          <label className="ai-cfg-row">
            <span>模型名</span>
            <input
              value={fModel}
              onChange={(e) => setFModel(e.target.value)}
              placeholder="deepseek-chat"
              autoComplete="off"
              spellCheck={false}
            />
          </label>
          {cfgMsg && <div className="ai-cfg-err">{cfgMsg}</div>}
          <div className="ai-cfg-act">
            <button type="button" className="btn btn-primary ai-cfg-save" onClick={saveCfg}>
              保存并使用
            </button>
            {custom && (
              <button type="button" className="ai-head-btn" onClick={removeCfg}>
                清除，改回免费通道
              </button>
            )}
            <button type="button" className="ai-head-btn" onClick={() => setCfgOpen(false)}>
              收起
            </button>
          </div>
          <p className="ai-cfg-note">
            只存在本机浏览器，不上传本站；提问从你的浏览器直接发往上面填的服务商（需该服务商允许浏览器跨域访问）。配置后不占每日免费次数。
          </p>
        </div>
      )}

      {tip && <div className="ai-tip-line">{tip}</div>}

      <div className="ai-list" ref={listRef} aria-live="polite">
        {msgs.length === 0 && (
          <div className="ai-empty">
            <p className="ai-empty-lead">
              不知道用哪个计算器、参数怎么填？直接用大白话说你的情况，AI 帮你选好、填好，数字由计算器算。
            </p>
            <div className="ai-samples">
              {SAMPLES.map((s) => (
                <button type="button" key={s} className="ai-sample" onClick={() => void send(s)} disabled={busy}>
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        {msgs.map((m) =>
          m.role === 'u' ? (
            <div className="ai-msg ai-msg-u" key={m.id}>
              {m.text}
            </div>
          ) : (
            <div className="ai-msg ai-msg-a" key={m.id}>
              {m.text && <div className="ai-text">{m.text}</div>}
              {m.streaming && !m.text && <div className="ai-typing">正在理解你的问题…</div>}
              {m.streaming && m.text && <span className="ai-cursor" aria-hidden="true">▍</span>}
              {!m.streaming && m.plan && <PlanCard plan={m.plan} onGo={onGoCalc} />}
              {!m.streaming && m.err && <div className="ai-err">{m.err}</div>}
            </div>
          ),
        )}
      </div>

      {!custom && (
        <div className="ai-notice ai-notice-guide">
          <span>
            {quota <= 0
              ? `今天的 ${AI_DAILY_LIMIT} 次免费提问已用完。想继续问，可以配置自己的 API 接着用（用你的账号、不占免费次数），明天免费次数也会重置；直接选计算器测算不受影响。`
              : '免费通道暂时不可用（账号额度受限）。可以配置自己的 API 继续问；直接选计算器测算不受影响。'}
          </span>
          <button type="button" className="ai-notice-btn" onClick={() => (cfgOpen ? setCfgOpen(false) : openCfg())}>
            配置我的 API
          </button>
        </div>
      )}

      <div className="ai-inputbar">
        <textarea
          ref={taRef}
          rows={1}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={onKey}
          placeholder="例如：对方欠我 10 万两年没还，利息怎么算？"
          aria-label="输入你的问题"
          disabled={busy}
          maxLength={500}
        />
        {busy ? (
          <button type="button" className="ai-send ai-stop" onClick={() => abortRef.current?.abort()}>
            停止
          </button>
        ) : (
          <button
            type="button"
            className="ai-send"
            onClick={() => void send()}
            disabled={!input.trim()}
          >
            发送
          </button>
        )}
      </div>
      <p className="ai-foot">
        {AI_DISCLAIMER}
        <span className="ai-quota">
          {custom
            ? `使用我的 API · ${custom.model}`
            : `免费通道 · 今日还可问 ${blocked ? 0 : Math.max(0, quota)} / ${AI_DAILY_LIMIT} 次`}
        </span>
      </p>
    </div>
  );
}
