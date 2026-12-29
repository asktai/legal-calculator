/**
 * 底部分享弹层与配套模态（2026-12-24，网页版 3.7.0）。
 * 1:1 复刻目标页的「分享这一页」抽屉：8 个分享行、3 种分享图样式、5 个导出入口、取消与提示；
 * 配套海报预览弹层、二维码码卡弹层、微信指引遮罩与 toast。
 * 视觉全部收在 .wb-share-scope 作用域内（暖纸＋金），不影响全站主题。
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ShareSheetCtx, SheetExport, SheetTpl } from '../core/shareSheetData';
import { exportSheet } from '../core/shareSheetData';
import { POSTER_SPECS, composeSheetPoster, composeQrSheetPng, drawQr, posterSpec } from '../core/sharePoster';
import { copyText, systemShare } from '../core/share';
import { dataUrlToBlob } from '../core/reportImage';
import { downloadBlob } from '../core/report';
import { pushShareHist } from '../core/shareKit';
import { PRODUCT_NAME } from '../core/version';

const isWeChat = () => /MicroMessenger/i.test(navigator.userAgent || '');

function useToast() {
  const [msg, setMsg] = useState('');
  const timer = useRef<number | null>(null);
  const flash = useCallback((m: string) => {
    setMsg(m);
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setMsg(''), 2300);
  }, []);
  useEffect(() => () => { if (timer.current) window.clearTimeout(timer.current); }, []);
  return { msg, flash };
}

/* ───────────────────────── 微信右上角指引 ───────────────────────── */

export function WxGuide({ onClose }: { onClose: () => void }) {
  return (
    <div className="wb-share-scope wx-guide show" onClick={onClose} role="dialog" aria-label="微信分享指引">
      <div className="arrow">↗</div>
      <div className="tip">点击右上角 <b>···</b><br />发送给朋友 · 分享到朋友圈</div>
      <button className="close" type="button">知道了</button>
    </div>
  );
}

/* ───────────────────────── 海报预览弹层 ───────────────────────── */

export function SharePosterSheet({
  ctx, tpl, onClose, onToast,
}: { ctx: ShareSheetCtx; tpl: SheetTpl; onClose: () => void; onToast: (m: string) => void }) {
  const [inState, setInState] = useState(false);
  const [dataUrl, setDataUrl] = useState('');
  const [err, setErr] = useState('');
  const spec = posterSpec(tpl);
  const seq = useRef(0);

  useEffect(() => {
    const id = requestAnimationFrame(() => setInState(true));
    return () => cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    const my = ++seq.current;
    setDataUrl('');
    setErr('');
    composeSheetPoster(tpl, ctx.figure)
      .then((d) => { if (my === seq.current) setDataUrl(d); })
      .catch(() => { if (my === seq.current) setErr('分享图生成失败，请重试'); });
    return () => { seq.current++; };
  }, [tpl, ctx.figure]);

  const close = () => {
    setInState(false);
    window.setTimeout(onClose, 220);
  };

  const save = () => {
    if (!dataUrl) return;
    const stamp = new Date();
    const p = (n: number) => String(n).padStart(2, '0');
    const name = `${PRODUCT_NAME}_${spec.name}_${stamp.getFullYear()}${p(stamp.getMonth() + 1)}${p(stamp.getDate())}_${p(stamp.getHours())}${p(stamp.getMinutes())}.png`;
    downloadBlob(dataUrlToBlob(dataUrl), name);
    pushShareHist('分享图', `${spec.name} · ${ctx.kind === 'report' ? '测算报告' : '作品说明'}`, ctx.url);
    onToast(`已保存「${spec.name}」；手机也可长按图片保存`);
    close();
  };

  return (
    <div className={`wb-share-scope sheet-wrap${inState ? ' in' : ''}`}>
      <div className="sheet-backdrop" onClick={close}></div>
      <div className="sheet-panel" role="dialog" aria-modal="true" aria-label={spec.name}>
        <div className="sheet-grab"></div>
        <div className="sheet-head">
          <h3>{tpl === 'report' ? '海报＋二维码' : tpl === 'paper' ? '暖白速查卡' : '分享长图卡片'}</h3>
          <button className="sheet-x" type="button" onClick={close} aria-label="关闭">×</button>
        </div>
        <p className="sheet-sub">{spec.name} · 按当前内容现画 · 长按图片或点下方保存</p>
        <div className="poster-stage">
          {err ? (
            <p className="poster-err">{err}</p>
          ) : dataUrl ? (
            <img className="poster-img" src={dataUrl} alt={spec.name} />
          ) : (
            <p className="poster-loading">正在生成{spec.name}…</p>
          )}
        </div>
        <div className="action-row" style={{ marginTop: 12 }}>
          <button className="btn" type="button" onClick={close}>关闭</button>
          <button className="btn btn-primary" type="button" onClick={save} disabled={!dataUrl}>保存图片</button>
        </div>
      </div>
    </div>
  );
}

/* ───────────────────────── 二维码码卡弹层 ───────────────────────── */

export function ShareQrSheet({
  ctx, onClose, onToast,
}: { ctx: ShareSheetCtx; onClose: () => void; onToast: (m: string) => void }) {
  const [inState, setInState] = useState(false);
  const cvRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const id = requestAnimationFrame(() => setInState(true));
    return () => cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    const cv = cvRef.current;
    if (!cv) return;
    const g = cv.getContext('2d');
    if (!g) return;
    g.clearRect(0, 0, cv.width, cv.height);
    drawQr(g, 0, 0, cv.width, ctx.url, '#0f2740', ctx.figure.glyph);
  }, [ctx]);

  const close = () => {
    setInState(false);
    window.setTimeout(onClose, 220);
  };

  const copyLink = async () => {
    const ok = await copyText(ctx.url);
    onToast(ok ? '已复制链接' : '复制失败，请手动复制');
  };

  const savePng = async () => {
    try {
      const png = await composeQrSheetPng({
        url: ctx.url, name: PRODUCT_NAME, desc: ctx.sub, glyph: ctx.figure.glyph, color: '#0f2740',
      });
      downloadBlob(dataUrlToBlob(png), `二维码卡_${PRODUCT_NAME}.png`);
      pushShareHist('二维码卡', '扫码打开', ctx.url);
      onToast('已保存码卡 PNG');
    } catch {
      onToast('保存码卡失败，请重试');
    }
  };

  return (
    <div className={`wb-share-scope sheet-wrap${inState ? ' in' : ''}`}>
      <div className="sheet-backdrop" onClick={close}></div>
      <div className="sheet-panel" role="dialog" aria-modal="true" aria-label="扫码打开">
        <div className="sheet-grab"></div>
        <div className="sheet-head">
          <h3>扫码打开</h3>
          <button className="sheet-x" type="button" onClick={close} aria-label="关闭">×</button>
        </div>
        <p className="sheet-sub">{ctx.sub}</p>
        <div className="qr-box">
          <div className="qr-stage">
            <canvas ref={cvRef} className="qr-canvas" width={224} height={224}></canvas>
          </div>
          <p className="qr-name">{PRODUCT_NAME}</p>
          <p className="qr-tip">微信扫一扫 · 或截图后从相册识别</p>
          <p className="qr-url">{ctx.url}</p>
        </div>
        <div className="action-row" style={{ marginTop: 6 }}>
          <button className="btn" type="button" onClick={() => { void copyLink(); }}>复制链接</button>
          <button className="btn btn-primary" type="button" onClick={() => { void savePng(); }}>保存码卡 PNG</button>
        </div>
      </div>
    </div>
  );
}

/* ───────────────────────── 分享行 ───────────────────────── */

function ShareRow({ em, title, desc, onClick }: { em: string; title: string; desc: string; onClick: () => void }) {
  return (
    <button className="share-btn share-row" type="button" onClick={onClick}>
      <span className="em">{em}</span>
      <span className="sr-txt"><b>{title}</b><small>{desc}</small></span>
      <span className="sr-arr" aria-hidden="true">›</span>
    </button>
  );
}

/* ───────────────────────── 底部分享弹层 ───────────────────────── */

export interface ShareSheetProps {
  open: boolean;
  ctx: ShareSheetCtx;
  onClose: () => void;
  onOpenSharePage?: () => void;
}

export function ShareSheet({ open, ctx, onClose }: ShareSheetProps) {
  const [mounted, setMounted] = useState(false);
  const [inState, setInState] = useState(false);
  const [posterTpl, setPosterTpl] = useState<SheetTpl | null>(null);
  const [qrOpen, setQrOpen] = useState(false);
  const [wxOpen, setWxOpen] = useState(false);
  const [busy, setBusy] = useState('');
  const { msg, flash } = useToast();

  useEffect(() => {
    let id = 0;
    if (open) {
      setMounted(true);
      id = requestAnimationFrame(() => setInState(true));
    } else {
      setInState(false);
      id = window.setTimeout(() => setMounted(false), 240);
    }
    return () => { cancelAnimationFrame(id); window.clearTimeout(id); };
  }, [open]);

  useEffect(() => {
    if (!mounted) return;
    document.body.classList.add('wb-locked');
    return () => { document.body.classList.remove('wb-locked'); };
  }, [mounted]);

  const close = useCallback(() => {
    setInState(false);
    window.setTimeout(onClose, 240);
  }, [onClose]);

  useEffect(() => {
    if (!mounted) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mounted, close]);

  const copyTextAct = async () => {
    const ok = await copyText(ctx.text);
    if (ok) pushShareHist('复制文本', ctx.kind === 'report' ? '测算报告' : '作品说明', ctx.url);
    flash(ok ? '已复制分享文案' : '复制失败，请长按选择复制');
  };

  const copyLinkAct = async () => {
    const ok = await copyText(ctx.url);
    if (ok) pushShareHist('复制链接', ctx.kind === 'report' ? '测算报告' : '作品说明', ctx.url);
    flash(ok ? '已复制链接' : '复制失败，请手动复制');
  };

  const openPoster = (tpl: SheetTpl) => {
    onClose();
    setPosterTpl(tpl);
  };

  const openQr = () => {
    onClose();
    setQrOpen(true);
  };

  const doWeChat = (which: 'friend' | 'moments') => {
    if (isWeChat()) {
      close();
      window.setTimeout(() => setWxOpen(true), 160);
      return;
    }
    if (which === 'friend') openQr();
    else openPoster('long');
  };

  const doSystemShare = async () => {
    if (busy) return;
    setBusy('sys');
    try {
      const r = await systemShare({ title: ctx.title, text: ctx.text, url: ctx.url });
      if (r === 'shared') { pushShareHist('系统分享', ctx.title, ctx.url); flash('已调起系统分享'); close(); }
      else if (r === 'cancelled') flash('已取消分享');
      else { await copyTextAct(); flash('当前浏览器不支持系统分享，已复制文案'); }
    } finally {
      setBusy('');
    }
  };

  const doExport = async (fmt: SheetExport) => {
    if (busy) return;
    setBusy(fmt);
    try {
      const m = await exportSheet(fmt, ctx);
      pushShareHist('导出文件', fmt.toUpperCase(), ctx.url);
      flash(m);
    } catch (e) {
      flash(e instanceof Error ? e.message : '导出失败，请重试');
    } finally {
      setBusy('');
    }
  };

  return (
    <>
      {mounted && (
        <div className={`wb-share-scope sheet-wrap${inState ? ' in' : ''}`} id="wbSheetWrap">
          <div className="sheet-backdrop" onClick={close}></div>
          <div className="sheet-panel" role="dialog" aria-modal="true" aria-label="分享这一页">
            <div className="sheet-grab"></div>
            <div className="sheet-head">
              <h3>分享这一页</h3>
              <button className="sheet-x" type="button" onClick={close} aria-label="关闭">×</button>
            </div>
            <p className="sheet-sub">{ctx.sub}</p>
            <div className="share-list">
              <ShareRow em="文" title="复制文本" desc="当页测算摘要、依据与来源；粘到聊天或备忘录" onClick={() => { void copyTextAct(); }} />
              <ShareRow em="图" title="存长图卡片" desc="按当前内容生成分享长图，长按保存或转发" onClick={() => openPoster('long')} />
              <ShareRow em="报" title="海报＋二维码" desc="单页海报带二维码，扫开就是这一页" onClick={() => openPoster('report')} />
              <ShareRow em="链" title="复制分享链接" desc="链接带上入口地址，对方点开即可打开" onClick={() => { void copyLinkAct(); }} />
              <ShareRow em="码" title="二维码" desc="单页二维码，微信扫一扫或长按识别打开" onClick={openQr} />
              <ShareRow em="微" title="发给微信好友" desc="微信内给出右上角分享指引；浏览器内用二维码" onClick={() => doWeChat('friend')} />
              <ShareRow em="圈" title="分享到朋友圈" desc="微信内指引；长按保存分享图或海报转发" onClick={() => doWeChat('moments')} />
              <ShareRow em="系" title="系统分享" desc="调用手机自带分享面板（支持的浏览器）" onClick={() => { void doSystemShare(); }} />
            </div>
            <div className="sheet-h4">生成分享图 · 三种样式</div>
            <div className="tpl-row">
              {POSTER_SPECS.map((p) => (
                <button key={p.id} className="tpl-btn" type="button" onClick={() => openPoster(p.id)}>
                  <span className={`tpl-thumb ${p.thumbCls}`}>{p.thumb}</span>{p.name}
                </button>
              ))}
            </div>
            <div className="sheet-h4">导出文件 · 留存与归档</div>
            <div className="export-grid">
              <button className="export-btn" type="button" onClick={() => { void doExport('md'); }}>Markdown 摘要<span className="ext">MD</span></button>
              <button className="export-btn" type="button" onClick={() => { void doExport('csv'); }}>测算台账<span className="ext">CSV</span></button>
              <button className="export-btn" type="button" onClick={() => { void doExport('json'); }}>结构化数据<span className="ext">JSON</span></button>
              <button className="export-btn" type="button" onClick={() => { void doExport('html'); }}>独立报告页面<span className="ext">HTML</span></button>
              <button className="export-btn" type="button" style={{ gridColumn: '1 / -1' }} onClick={() => { void doExport('print'); }}>打印 / 存为 PDF<span className="ext">A4</span></button>
            </div>
            <button className="sheet-cancel" type="button" onClick={close}>取消</button>
            <p className="sheet-note">测算结果仅供参考，不构成法律意见；本地计算，输入内容不上传。</p>
          </div>
        </div>
      )}

      {msg && (
        <div className="wb-share-scope">
          <div className="toast show" role="status" aria-live="polite">{msg}</div>
        </div>
      )}

      {posterTpl && (
        <SharePosterSheet ctx={ctx} tpl={posterTpl} onClose={() => setPosterTpl(null)} onToast={flash} />
      )}
      {qrOpen && (
        <ShareQrSheet ctx={ctx} onClose={() => setQrOpen(false)} onToast={flash} />
      )}
      {wxOpen && <WxGuide onClose={() => setWxOpen(false)} />}
    </>
  );
}
