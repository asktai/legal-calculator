/**
 * 「问AI」对话面板 —— 主站（独立页 + 抽屉）、移动端（tab 页）共用同一个组件。
 *
 * 状态自己管（消息、输入、附件、语音、流式、额度），父组件只管两件事：
 * - onGoCalc：拿计划卡片里的 calcId + 校验过的参数，跳到计算器并预填；
 * - onClose：抽屉关闭按钮（页面内嵌时不传）。
 * 会话存 sessionStorage（关标签页即清），可一键清空。
 *
 * 输入方式：
 * - 打字回车发送；
 * - 📷 拍照（手机直接调相机）/ 🖼 本地图片或文件（图片 / .txt / .md / .csv / .json / .pdf）；
 * - 拖拽文件到面板、在输入框粘贴截图；
 * - 🎤 浏览器语音识别（边说边进输入框）；配置了自己的 API 后另出现「⏺ 录音」（发往 /audio/transcriptions 转写）。
 * 附件全部在本机处理（图片 canvas 压缩、PDF 本地提字），文件本身不上传本站服务器。
 */
import { useEffect, useRef, useState, type ChangeEvent, type ClipboardEvent, type DragEvent, type KeyboardEvent } from 'react';
import {
  askAi,
  aiErrorText,
  aiQuotaLeft,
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
import { fetchPoolInfo, poolConfigured, poolReasonText, type PoolInfo } from '../core/apiPool';
import {
  MAX_ATTACH,
  fileToAttachment,
  attachErrorText,
  recordAudio,
  transcribeAudio,
  recErrorText,
  type AiAttachment,
} from '../core/aiFiles';
import { speechSupported, startSpeech, speechErrorText, type SpeechSession } from '../core/aiVoice';
import type { CalcValues } from '../core/types';

interface Props {
  onGoCalc: (calcId: string, values: CalcValues, run: boolean) => void;
  onClose?: () => void;
  variant?: 'page' | 'drawer';
}

interface MsgAtt {
  kind: 'image' | 'text';
  name: string;
  thumb?: string;
  chars?: number;
}

interface Msg {
  id: number;
  role: 'u' | 'a';
  text: string;
  /** 用户消息带的附件（图片只留缩略图，用于展示与恢复会话） */
  atts?: MsgAtt[];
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

const toMsgAtt = (a: AiAttachment): MsgAtt => ({
  kind: a.kind,
  name: a.name,
  ...(a.thumb ? { thumb: a.thumb } : {}),
  ...(a.chars ? { chars: a.chars } : {}),
});

function loadChat(): Msg[] {
  try {
    const raw = JSON.parse(sessionStorage.getItem(CHAT_KEY) || '[]') as Msg[];
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((m) => m && (m.role === 'u' || m.role === 'a') && typeof m.text === 'string' && !m.streaming)
      .slice(-20)
      .map((m) => ({
        ...m,
        atts: Array.isArray(m.atts)
          ? m.atts
              .filter((a) => a && (a.kind === 'image' || a.kind === 'text') && typeof a.name === 'string')
              .map((a) => ({ kind: a.kind, name: a.name, ...(typeof a.thumb === 'string' ? { thumb: a.thumb } : {}), ...(typeof a.chars === 'number' ? { chars: a.chars } : {}) }))
          : undefined,
      }));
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

type VoiceState = 'idle' | 'listen' | 'rec' | 'asr';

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
  const [fAsr, setFAsr] = useState('');
  /** 免费通道被服务端挡住（账号额度/校验），提示配置自己的 API */
  const [blocked, setBlocked] = useState(false);
  /** 站长共享池状态（未配置 / 连不上时为 null 或 ok:false） */
  const [pool, setPool] = useState<PoolInfo | null>(null);
  const [tip, setTip] = useState<string | null>(null);
  /** 本次提问要带的附件（图片 / 文本 / PDF） */
  const [atts, setAtts] = useState<AiAttachment[]>([]);
  const [attBusy, setAttBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const [voice, setVoice] = useState<VoiceState>('idle');
  const tipTimer = useRef<number | null>(null);
  const idRef = useRef(Date.now());
  const abortRef = useRef<AbortController | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const camRef = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);
  const speechRef = useRef<SpeechSession | null>(null);
  const recRef = useRef<{ stop: () => Promise<Blob | null> } | null>(null);

  const flash = (t: string) => {
    setTip(t);
    if (tipTimer.current) window.clearTimeout(tipTimer.current);
    tipTimer.current = window.setTimeout(() => setTip(null), 6000);
  };

  /** 站长共享池当前是否可用（可用时提问优先走它，不占平台每日 3 次） */
  const poolOk = !!(pool && pool.ok);
  const refreshPool = () => {
    if (!poolConfigured()) {
      setPool(null);
      return;
    }
    void fetchPoolInfo().then((info) => setPool(info));
  };
  // 挂载时查一次池状态；每次提问结束（finally）再刷新余量
  useEffect(() => {
    refreshPool();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openCfg = (hint?: string) => {
    setFBase(custom?.baseUrl ?? '');
    setFKey(custom?.apiKey ?? '');
    setFModel(custom?.model ?? '');
    setFAsr(custom?.asrModel ?? '');
    setCfgMsg(null);
    setCfgHint(hint ?? null);
    setCfgOpen(true);
  };

  const saveCfg = () => {
    const saved = saveCustomApi({ baseUrl: fBase, apiKey: fKey, model: fModel, asrModel: fAsr });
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
    setFAsr('');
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
        .map((m) => {
          const base = { id: m.id, role: m.role, text: m.text, plan: m.plan ?? null } as Msg;
          if (m.role === 'u' && m.atts && m.atts.length) base.atts = m.atts;
          return base;
        });
      sessionStorage.setItem(CHAT_KEY, JSON.stringify(keep.slice(-20)));
    } catch {
      /* 隐私模式 / 配额满：仅本次页面内存有效 */
    }
  }, [msgs]);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [msgs]);

  // 输入框随内容长高（语音 / 转写塞进来的长句不被裁掉半行），上限交给 CSS max-height
  useEffect(() => {
    const el = taRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }, [input]);

  // 卸载时中止进行中的请求与语音/录音，避免挂在后台
  useEffect(
    () => () => {
      abortRef.current?.abort();
      speechRef.current?.stop();
      void recRef.current?.stop().catch(() => undefined);
      if (tipTimer.current) window.clearTimeout(tipTimer.current);
    },
    [],
  );

  /* ── 附件：选文件 / 拍照 / 拖拽 / 粘贴 ── */

  const addFiles = async (list: FileList | File[] | null) => {
    if (!list) return;
    const files = Array.from(list);
    if (!files.length) return;
    if (busy) return;
    const room = MAX_ATTACH - atts.length;
    if (room <= 0) {
      flash(`每次提问最多带 ${MAX_ATTACH} 个附件（图片与文件合计），先删掉几个再添加。`);
      return;
    }
    const take = files.slice(0, room);
    if (files.length > room) flash(`每次提问最多带 ${MAX_ATTACH} 个附件，只加入前 ${take.length} 个。`);
    setAttBusy(true);
    try {
      const added: AiAttachment[] = [];
      for (const f of take) {
        try {
          added.push(await fileToAttachment(f));
        } catch (e) {
          flash(attachErrorText(e));
        }
      }
      if (added.length) setAtts((p) => [...p, ...added].slice(0, MAX_ATTACH));
    } finally {
      setAttBusy(false);
      taRef.current?.focus();
    }
  };

  const onPickFile = (e: ChangeEvent<HTMLInputElement>) => {
    void addFiles(e.target.files);
    e.target.value = '';
  };

  const onPaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    const files: File[] = [];
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (it.kind === 'file' && it.type.startsWith('image/')) {
        const f = it.getAsFile();
        if (f) files.push(f);
      }
    }
    if (files.length) {
      e.preventDefault();
      void addFiles(files);
    }
  };

  const dragHasFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types || []).includes('Files');
  const onDragEnter = (e: DragEvent<HTMLDivElement>) => {
    if (!dragHasFiles(e) || busy) return;
    e.preventDefault();
    dragDepth.current += 1;
    setDrag(true);
  };
  const onDragOver = (e: DragEvent<HTMLDivElement>) => {
    if (!dragHasFiles(e) || busy) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
  };
  const onDragLeave = (e: DragEvent<HTMLDivElement>) => {
    if (!dragHasFiles(e)) return;
    e.preventDefault();
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0) setDrag(false);
  };
  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    if (!dragHasFiles(e)) return;
    e.preventDefault();
    dragDepth.current = 0;
    setDrag(false);
    void addFiles(e.dataTransfer?.files ?? null);
    taRef.current?.focus();
  };

  /* ── 语音：浏览器识别为主；配了 API 时另有「录音」转写 ── */

  const toggleSpeech = () => {
    if (voice === 'listen') {
      speechRef.current?.stop();
      return;
    }
    if (busy || attBusy || voice === 'rec' || voice === 'asr') return;
    if (!speechSupported()) {
      flash(
        custom
          ? '这个浏览器不支持语音识别：点「⏺ 录音」发往你的 API 转写，或用手机键盘自带的语音输入。'
          : '这个浏览器不支持语音识别：在「我的 API」配置后可用「录音」转写，或用手机键盘自带的语音输入。',
      );
      return;
    }
    const base = input;
    const join = (t: string) => (base && t ? `${base} ${t}` : base + t).slice(0, 500);
    const s = startSpeech({
      onText: (t) => setInput(join(t)),
      onEnd: (t) => {
        speechRef.current = null;
        setVoice('idle');
        setInput(t ? join(t) : base);
      },
      onFail: (code) => {
        speechRef.current = null;
        setVoice('idle');
        setInput(base);
        flash(speechErrorText(code, !!custom));
      },
    });
    if (s) {
      speechRef.current = s;
      setVoice('listen');
    } else {
      flash(speechErrorText('start', !!custom));
    }
  };

  const startRec = async () => {
    if (!custom) {
      flash('录音转写要先把「我的 API」配好（支持 /audio/transcriptions 的 whisper 兼容服务）。');
      return;
    }
    try {
      const rec = await recordAudio();
      recRef.current = rec;
      setVoice('rec');
    } catch (e) {
      flash(recErrorText(e instanceof Error ? e.message : ''));
    }
  };

  const stopRec = async () => {
    const rec = recRef.current;
    recRef.current = null;
    if (!rec) {
      setVoice('idle');
      return;
    }
    setVoice('asr');
    try {
      const blob = await rec.stop();
      if (!blob || blob.size < 800) {
        flash('没录到声音，靠近麦克风再录一次。');
        return;
      }
      const cfg = getCustomApi();
      if (!cfg) {
        flash('先配置「我的 API」再做录音转写。');
        return;
      }
      const text = await transcribeAudio(blob, cfg);
      setInput((p) => (p ? `${p} ${text}` : text).slice(0, 500));
      flash('已把录音转成文字，放进输入框了；改好再点发送。');
    } catch (e) {
      flash(recErrorText(e instanceof Error ? e.message : ''));
    } finally {
      setVoice('idle');
    }
  };

  /* ── 发送 ── */

  const send = async (preset?: string) => {
    if (preset && busy) return;
    if (!preset) {
      if (speechRef.current) {
        speechRef.current.stop();
        speechRef.current = null;
        setVoice((v) => (v === 'listen' ? 'idle' : v));
      }
    }
    const attsNow = preset ? [] : atts;
    const q = cleanInput(preset ?? input);
    if ((!q && attsNow.length === 0) || busy) return;
    // 站长共享通道可用时先让它答（不占平台 3 次）；本地免费次数改由 askAi 在真正走平台通道时再扣。
    // 池状态还没查回来时先不拦（poolPending），交给 askAi 按实际结果处理。
    const poolPending = poolConfigured() && pool === null;
    if (!custom && !poolOk && !poolPending && (blocked || aiQuotaLeft() <= 0)) {
      setQuota(aiQuotaLeft());
      openCfg(
        blocked
          ? '免费通道暂时不可用（账号额度受限或校验未通过）。配置你自己的 API 就能继续问，用你的账号计费、不占免费次数；直接选计算器测算不受影响。'
          : `今天的 ${AI_DAILY_LIMIT} 次免费提问已用完。配置你自己的 API 就能继续问（用你的账号计费，不占免费次数）；明天免费次数也会重置。`,
      );
      return;
    }
    if (!preset) {
      setInput('');
      setAtts([]);
    }
    const uid = ++idRef.current;
    const aid = ++idRef.current;
    // 历史只带最近 6 条；AI 上一轮的计划附在助手消息里，追问补参数时模型能接上；历史里的附件只留文件名占位
    const history = msgs
      .filter((m) => !m.streaming && m.text && !m.err)
      .slice(-6)
      .map((m) => ({
        role: (m.role === 'u' ? 'user' : 'assistant') as 'user' | 'assistant',
        content:
          m.role === 'a' && m.plan
            ? `${m.text}\n（上轮已选计算器 ${m.plan.calcId}，已填参数 ${JSON.stringify(m.plan.values)}）`
            : m.role === 'u' && m.atts && m.atts.length
              ? `${m.text}\n（上轮附了：${m.atts.map((a) => a.name).join('、')}）`
              : m.text,
      }));
    setMsgs((p) => [
      ...p,
      { id: uid, role: 'u', text: q || '（见附件）', atts: attsNow.length ? attsNow.map(toMsgAtt) : undefined },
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
        attachments: attsNow,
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
      const errObj = e as { code?: string; error?: { code?: string } } | null;
      const code = String(errObj?.code ?? errObj?.error?.code ?? '');
      if (!custom && code === 'free_quota_exhausted') {
        // 站长池没答上、回退平台免费通道时今日 3 次也已用完
        setQuota(0);
        openCfg(`今天的 ${AI_DAILY_LIMIT} 次免费提问已用完。配置你自己的 API 就能继续问（用你的账号计费，不占免费次数）；明天免费次数也会重置。`);
      } else if (!custom && isFreeChannelBlocked(e)) {
        setBlocked(true);
        openCfg('免费通道暂时不可用（账号额度受限或校验未通过）。配置你自己的 API 可以继续问，直接选计算器测算不受影响。');
      }
    } finally {
      abortRef.current = null;
      setBusy(false);
      setQuota(aiQuotaLeft());
      refreshPool();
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
    speechRef.current?.stop();
    speechRef.current = null;
    setVoice((v) => (v === 'listen' ? 'idle' : v));
    setMsgs([]);
    setAtts([]);
    try {
      sessionStorage.removeItem(CHAT_KEY);
    } catch {
      /* ignore */
    }
    taRef.current?.focus();
  };

  const canSend = (input.trim().length > 0 || atts.length > 0) && !busy && !attBusy;

  return (
    <div
      className={`ai-panel ai-panel-${variant}`}
      onDragEnter={onDragEnter}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      <div className="ai-head">
        <div className="ai-head-t">
          <b>问AI</b>
          <span>说一句话（可拍照、传文件、语音），帮你选计算器、填参数</span>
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
              placeholder="deepseek-chat（带图请用 glm-4v / qwen-vl 等视觉模型）"
              autoComplete="off"
              spellCheck={false}
            />
          </label>
          <label className="ai-cfg-row">
            <span>转写模型</span>
            <input
              value={fAsr}
              onChange={(e) => setFAsr(e.target.value)}
              placeholder="可留空，默认 whisper-1（录音转文字用）"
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
            只存在本机浏览器，不上传本站；提问从你的浏览器直接发往上面填的服务商（需该服务商允许浏览器跨域访问）。配置后不占每日免费次数。带图提问需填支持看图的模型名；录音转写走该服务的 /audio/transcriptions（默认 whisper-1，可另外填「转写模型」）。
          </p>
        </div>
      )}

      {tip && <div className="ai-tip-line">{tip}</div>}

      <div className="ai-list" ref={listRef} aria-live="polite">
        {msgs.length === 0 && (
          <div className="ai-empty">
            <p className="ai-empty-lead">
              不知道用哪个计算器、参数怎么填？直接用大白话说你的情况，AI 帮你选好、填好，数字由计算器算。也可以 📷 拍照、把文件拖进来、粘贴截图，或点 🎤 说一句。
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
              {m.atts && m.atts.length > 0 && (
                <div className="ai-msg-att">
                  {m.atts.map((a, i) =>
                    a.kind === 'image' && a.thumb ? (
                      <img key={i} src={a.thumb} alt={a.name} title={a.name} />
                    ) : (
                      <span key={i} className="ai-msg-file" title={a.name}>
                        📄 {a.name}
                        {a.chars ? ` · ${a.chars}字` : ''}
                      </span>
                    ),
                  )}
                </div>
              )}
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

      {!custom && !poolOk && (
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

      <div className="ai-compose">
        {atts.length > 0 && (
          <div className="ai-atts">
            {atts.map((a) => (
              <div
                className="ai-att"
                key={a.id}
                title={a.kind === 'text' ? (a.text || '').slice(0, 160) : a.name}
              >
                {a.kind === 'image' ? (
                  <img src={a.thumb || a.dataUrl} alt={a.name} />
                ) : (
                  <span className="ai-att-ico" aria-hidden="true">📄</span>
                )}
                <span className="ai-att-name">
                  {a.name}
                  {a.kind === 'text' && a.chars ? ` · ${a.chars}字` : ''}
                </span>
                <button
                  type="button"
                  className="ai-att-x"
                  onClick={() => setAtts((p) => p.filter((x) => x.id !== a.id))}
                  disabled={busy}
                  aria-label={`移除 ${a.name}`}
                  title="移除"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="ai-tools">
          <input
            ref={camRef}
            type="file"
            className="ai-file-in"
            accept="image/*"
            capture="environment"
            onChange={onPickFile}
            tabIndex={-1}
            aria-hidden="true"
          />
          <input
            ref={fileRef}
            type="file"
            className="ai-file-in"
            accept="image/*,.txt,.md,.markdown,.csv,.json,.log,.pdf"
            multiple
            onChange={onPickFile}
            tabIndex={-1}
            aria-hidden="true"
          />
          <button
            type="button"
            className="ai-tool"
            onClick={() => camRef.current?.click()}
            disabled={busy || attBusy}
            title="拍照上传（手机直接调相机；电脑打开跟选图片一样）"
          >
            📷 拍照
          </button>
          <button
            type="button"
            className="ai-tool"
            onClick={() => fileRef.current?.click()}
            disabled={busy || attBusy}
            title={`本地图片或文件：图片（jpg/png/webp/gif）、.txt/.md/.csv/.json、.pdf；最多 ${MAX_ATTACH} 个，也可直接拖进面板或粘贴截图`}
          >
            🖼 图片/文件
          </button>
          <button
            type="button"
            className={`ai-tool${voice === 'listen' ? ' on' : ''}`}
            onClick={toggleSpeech}
            disabled={busy || attBusy || voice === 'asr' || voice === 'rec'}
            title="语音输入：点一下开始说，识别文字进输入框，改好再发"
          >
            {voice === 'listen' ? '■ 听写中，点停' : '🎤 语音'}
          </button>
          {custom && (
            <button
              type="button"
              className={`ai-tool${voice === 'rec' ? ' rec' : ''}`}
              onClick={() => (voice === 'rec' ? void stopRec() : void startRec())}
              disabled={busy || attBusy || voice === 'asr' || voice === 'listen'}
              title="录音转写：录一段话，发往你的 API 的 /audio/transcriptions 转成文字（默认 whisper-1）"
            >
              {voice === 'rec' ? '■ 结束录音' : voice === 'asr' ? '识别中…' : '⏺ 录音'}
            </button>
          )}
          <span className="ai-tools-tip">
            {attBusy
              ? '正在读取附件…'
              : voice === 'listen'
                ? '正在听，说完点「点停」'
                : voice === 'rec'
                  ? '正在录音，说完点「结束录音」'
                  : atts.length
                    ? `已带 ${atts.length}/${MAX_ATTACH} 个附件`
                    : '可拖拽 / 粘贴图片'}
          </span>
        </div>

        <div className="ai-inputbar">
          <textarea
            ref={taRef}
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={onKey}
            onPaste={onPaste}
            placeholder="例如：对方欠我 10 万两年没还，利息怎么算？（可只传附件不打字）"
            aria-label="输入你的问题"
            disabled={busy}
            maxLength={500}
          />
          {busy ? (
            <button type="button" className="ai-send ai-stop" onClick={() => abortRef.current?.abort()}>
              停止
            </button>
          ) : (
            <button type="button" className="ai-send" onClick={() => void send()} disabled={!canSend}>
              发送
            </button>
          )}
        </div>
      </div>
      <p className="ai-foot">
        {AI_DISCLAIMER}
        <span className="ai-quota">
          {custom
            ? `使用我的 API · ${custom.model}`
            : poolOk
              ? `站长共享通道 · ${pool && pool.leftToday < 0 ? '不限次数' : `今日还可问 ${pool ? pool.leftToday : 0} 次`}`
              : `免费通道 · 今日还可问 ${blocked ? 0 : Math.max(0, quota)} / ${AI_DAILY_LIMIT} 次${
                  pool && pool.configured && !pool.ok ? ` · ${poolReasonText(pool.reason)}` : ''
                }`}
        </span>
      </p>
      {drag && (
        <div className="ai-drop" aria-hidden="true">
          <b>松开即可添加附件</b>
          <span>图片（自动压缩）、.txt / .md / .csv / .json、文字型 .pdf；最多 {MAX_ATTACH} 个</span>
        </div>
      )}
    </div>
  );
}
