/**
 * 独立「享 · 分享」页（2026-12-24，网页版 3.7.0）。
 * 1:1 复刻目标页 #/share 的三步结构：分享图＋文案、网页版扫码即开、导出与归档；
 * 视觉收在 .wb-share-scope 作用域内（暖纸＋金）。
 */
import { useEffect, useRef, useState } from 'react';
import type { ShareSheetCtx, SheetExport, SheetTpl } from '../core/shareSheetData';
import { exportSheet } from '../core/shareSheetData';
import { drawQr } from '../core/sharePoster';
import { copyText } from '../core/share';
import { pushShareHist } from '../core/shareKit';
import { PRODUCT_NAME } from '../core/version';
import { SharePosterSheet, ShareQrSheet } from './ShareSheet';

const EXPORTS: { id: SheetExport; label: string; ext: string; wide?: boolean }[] = [
  { id: 'md', label: 'Markdown 摘要', ext: 'MD' },
  { id: 'csv', label: '测算台账', ext: 'CSV' },
  { id: 'json', label: '结构化数据', ext: 'JSON' },
  { id: 'html', label: '独立报告页面', ext: 'HTML' },
  { id: 'print', label: '打印 / 存为 PDF', ext: 'A4', wide: true },
];

export function SharePage({ ctx }: { ctx: ShareSheetCtx }) {
  const cvRef = useRef<HTMLCanvasElement | null>(null);
  const [posterTpl, setPosterTpl] = useState<SheetTpl | null>(null);
  const [qrOpen, setQrOpen] = useState(false);
  const [toast, setToast] = useState('');
  const [busy, setBusy] = useState('');
  const timer = useRef<number | null>(null);

  const flash = (m: string) => {
    setToast(m);
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setToast(''), 2300);
  };

  useEffect(() => () => { if (timer.current) window.clearTimeout(timer.current); }, []);

  useEffect(() => {
    const cv = cvRef.current;
    if (!cv) return;
    const g = cv.getContext('2d');
    if (!g) return;
    g.clearRect(0, 0, cv.width, cv.height);
    drawQr(g, 0, 0, cv.width, ctx.url, '#0f2740', ctx.figure.glyph);
  }, [ctx]);

  useEffect(() => {
    document.title = `分享 · ${PRODUCT_NAME}`;
    return () => { document.title = PRODUCT_NAME; };
  }, []);

  const copyTextAct = async () => {
    const ok = await copyText(ctx.text);
    if (ok) pushShareHist('复制文本', ctx.kind === 'report' ? '测算报告' : '作品说明', ctx.url);
    flash(ok ? '已复制分享文案' : '复制失败，请手动复制');
  };

  const copyLinkAct = async () => {
    const ok = await copyText(ctx.url);
    if (ok) pushShareHist('复制链接', '网页版入口', ctx.url);
    flash(ok ? '已复制网页版链接' : '复制失败，请手动复制');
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
    <div className="wb-share-scope sp-page">
      <div className="sp-head">
        <div className="eyebrow">SHARE</div>
        <h1><em>享</em> · 分享</h1>
      </div>
      <p className="sp-lead">把法律计算器大全递给下一个人<br />算诉讼费、律师费、保全费、利息违约金；一个网页就能用。</p>
      <section className="sp-card">
        <div className="sp-step">
          <span className="sp-num">1</span>
          <div className="sp-body">
            <h2>分享 · 一张图＋一段文案</h2>
            <p>图按三种样式现画，文案随当前测算自动生成；讲清它能算什么、怎么用。</p>
            <div className="sp-actions">
              <button className="btn btn-primary" type="button" onClick={() => setPosterTpl('report')}>做分享图</button>
              <button className="btn" type="button" onClick={() => { void copyTextAct(); }}>分享文案</button>
            </div>
          </div>
        </div>
        <div className="sp-step">
          <span className="sp-num">2</span>
          <div className="sp-body">
            <h2>网页版 · 扫码就打开</h2>
            <div className="sp-qr-row">
              <button className="sp-qr-btn" type="button" onClick={() => setQrOpen(true)} aria-label="放大二维码">
                <canvas ref={cvRef} className="sp-qr-canvas" width={224} height={224}></canvas>
              </button>
              <div className="sp-qr-txt">
                <b>微信扫一扫，直接打开</b>
                <p>算诉讼费、律师费、保全费、利息违约金，手机上就能用，不用装。</p>
                <button className="link-btn-inline" type="button" onClick={() => { void copyLinkAct(); }}>复制网页版链接</button>
              </div>
            </div>
          </div>
        </div>
        <div className="sp-step">
          <span className="sp-num">3</span>
          <div className="sp-body">
            <h2>带走 · 导出与归档</h2>
            <p>把测算结果留档：Markdown 摘要、测算台账、结构化数据、独立 HTML 报告或打印 PDF。</p>
            <div className="export-grid">
              {EXPORTS.map((e) => (
                <button
                  key={e.id}
                  className="export-btn"
                  type="button"
                  style={e.wide ? { gridColumn: '1 / -1' } : undefined}
                  disabled={!!busy}
                  onClick={() => { void doExport(e.id); }}
                >
                  {e.label}<span className="ext">{e.ext}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>
      <p className="sp-foot">① 图与文案现做现用；② 网页版扫码即开，手机免安装；③ 导出文件可留档。<br />二维码指向固定入口，以后版本迭代地址不变，已发出的码继续有效。</p>

      {toast && <div className="toast show" role="status" aria-live="polite">{toast}</div>}

      {posterTpl && (
        <SharePosterSheet ctx={ctx} tpl={posterTpl} onClose={() => setPosterTpl(null)} onToast={flash} />
      )}
      {qrOpen && <ShareQrSheet ctx={ctx} onClose={() => setQrOpen(false)} onToast={flash} />}
    </div>
  );
}
