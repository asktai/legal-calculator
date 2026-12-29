/**
 * 分享本技能（下载区旁）：先选分享范围（技能版 / 网页版），链接、二维码、分享图跟着变。
 * 四个出口：一键打包（系统分享图＋文案＋链接；不支持时复制文案并下载图）、推广文案、
 * 推广图（四规格分享图 + A4 PDF）、二维码卡（一码一卡）；另有本机分享历史（最多 12 条）。
 * 容器与按钮复用分享测算单的 .share-bar 样式，移动端跟着移动端样式走。
 * 2026-12-21 起不再分随身版：网页版本身 H5 适配手机，分享范围只剩技能版 / 网页版。
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  PROMO_SCOPES, promoScope, promoText, promoFigure, promoQrCard, type PromoScope,
} from '../core/skillPromo';
import { copyText, systemShare, makeQrCode } from '../core/share';
import {
  composeFigure, composeFigurePdf, composeQrCard, pushShareHist,
  specOf, type FigSpec, type ShareFigureData, type QrCardData,
} from '../core/shareKit';
import { dataUrlToBlob } from '../core/reportImage';
import { downloadBlob } from '../core/report';
import { PRODUCT_NAME, WEB_VERSION, VERSION } from '../core/version';
import { FigureModal, QrModal, HistoryModal } from './ShareModals';

/** label 可覆盖标题：关于页按主次位序改叫「分享本作品」，算页仍用默认「分享本技能 · 推荐给同行」。
 *  children 可追加到分享卡底部：关于页把下载双码并进同一张卡，不再单起「下载本网页」区块。 */
export function SkillShare({ label = '分享本技能 · 推荐给同行', children }: { label?: string; children?: ReactNode }) {
  const [scope, setScope] = useState<PromoScope>('skill');
  const [toast, setToast] = useState('');
  const [busy, setBusy] = useState('');
  const [histOpen, setHistOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [qrPreview, setQrPreview] = useState('');
  const [qrBusy, setQrBusy] = useState(false);
  const [fig, setFig] = useState<{ spec: FigSpec; preview: string } | null>(null);
  const [figBusy, setFigBusy] = useState(false);
  const figSeq = useRef(0);
  const qrSeq = useRef(0);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(''), 3000);
    return () => window.clearTimeout(t);
  }, [toast]);

  const flash = (m: string) => setToast(m);
  const cur = promoScope(scope);

  const figureData = (qr: string): ShareFigureData => promoFigure(scope, qr);
  const qrCardData = (qr: string): QrCardData => promoQrCard(scope, qr);

  /* ── 一键打包 ── */
  const pack = async () => {
    if (busy) return;
    setBusy('pack');
    const sc = promoScope(scope);
    try {
      const qr = await makeQrCode(sc.url);
      const png = await composeFigure('card', promoFigure(scope, qr));
      const blob = dataUrlToBlob(png);
      const txt = promoText(scope);
      const r = await systemShare({ title: `${PRODUCT_NAME} · 分享本技能`, text: txt, url: sc.url, image: blob, imageOnly: true });
      if (r === 'shared') {
        pushShareHist('一键打包', `${sc.label} · ${specOf('card').name}`, sc.url);
        flash('已调起系统分享，选微信即可发出');
        return;
      }
      if (r === 'cancelled') {
        flash('已取消分享');
        return;
      }
      const ok = await copyText(txt);
      downloadBlob(blob, `${PRODUCT_NAME}_${sc.label}_分享图.png`);
      pushShareHist('一键打包', `${sc.label} · 复制＋下载图`, sc.url);
      flash(ok ? '已复制推广文案，并下载分享图' : '分享图已下载；文案复制未成功，请点「推广文案」');
    } catch {
      flash('一键打包失败，请改用推广文案或二维码卡');
    } finally {
      setBusy('');
    }
  };

  const handleCopy = async () => {
    const ok = await copyText(promoText(scope));
    if (ok) pushShareHist('推广文案', cur.label, cur.url);
    flash(ok ? '推广文案已复制（含两个链接），粘到微信 / 群里即可' : '复制失败，请手动选择文本');
  };

  /* ── 推广分享图（四规格 + PDF） ── */
  const paintFigure = async (spec: FigSpec) => {
    const seq = ++figSeq.current;
    setFig((f) => (f ? { ...f, spec, preview: '' } : f));
    setFigBusy(true);
    try {
      const qr = await makeQrCode(cur.url);
      const preview = await composeFigure(spec, figureData(qr));
      if (seq === figSeq.current) setFig({ spec, preview });
    } catch {
      if (seq === figSeq.current) {
        setFig(null);
        flash('推广图生成失败，请重试');
      }
    } finally {
      if (seq === figSeq.current) setFigBusy(false);
    }
  };

  const openFigure = (spec: FigSpec = 'card') => {
    if (busy) return;
    setFig({ spec, preview: '' });
    void paintFigure(spec);
  };

  const closeFigure = () => {
    figSeq.current++;
    setFig(null);
    setFigBusy(false);
  };

  const downloadFigure = () => {
    if (!fig?.preview) return;
    const sp = specOf(fig.spec);
    downloadBlob(dataUrlToBlob(fig.preview), `${PRODUCT_NAME}_${cur.label}_${sp.file}.png`);
    pushShareHist('推广分享图', `${cur.label} · ${sp.name}`, cur.url);
    flash(`已下载「${cur.label} · ${sp.name}」；手机也可长按图片保存`);
  };

  const downloadPdf = async () => {
    if (busy) return;
    setBusy('pdf');
    try {
      const qr = await makeQrCode(cur.url);
      const blob = await composeFigurePdf(promoFigure(scope, qr));
      downloadBlob(blob, `${PRODUCT_NAME}_${cur.label}_A4.pdf`);
      pushShareHist('推广 PDF', `${cur.label} · A4 单页`, cur.url);
      flash('A4 PDF 已开始下载');
    } catch {
      flash('PDF 生成失败，请重试');
    } finally {
      setBusy('');
    }
  };

  /* ── 二维码卡 ── */
  const openQr = async () => {
    if (busy) return;
    const seq = ++qrSeq.current;
    setQrPreview('');
    setQrOpen(true);
    setQrBusy(true);
    try {
      const qr = await makeQrCode(cur.url);
      const card = await composeQrCard(qrCardData(qr));
      if (seq === qrSeq.current) setQrPreview(card);
    } catch {
      if (seq === qrSeq.current) flash('二维码生成失败，请重试');
    } finally {
      if (seq === qrSeq.current) setQrBusy(false);
    }
  };

  const closeQr = () => {
    qrSeq.current++;
    setQrOpen(false);
    setQrBusy(false);
  };

  const downloadQr = () => {
    if (!qrPreview) return;
    downloadBlob(dataUrlToBlob(qrPreview), `${PRODUCT_NAME}_${cur.label}_二维码卡.png`);
    pushShareHist('推广二维码卡', cur.label, cur.url);
    flash('已下载二维码卡；手机也可长按图片保存');
  };

  const copyCurLink = async () => {
    const ok = await copyText(cur.url);
    if (ok) pushShareHist('复制链接', cur.label, cur.url);
    flash(ok ? `${cur.label}链接已复制` : '复制失败，请手动复制');
  };

  const acts: Array<[string, string, string, string, () => void]> = [
    ['pack', '💬', '一键打包', '系统分享图＋文案＋链接；不支持时复制文案并下载图', () => { void pack(); }],
    ['text', '📄', '推广文案', '复制卖点 + 两个链接，粘到微信 / 群 / 朋友圈', () => { void handleCopy(); }],
    ['poster', '🎨', '推广图', '四种规格分享图 + A4 PDF，随当前主题配色', () => openFigure('card')],
    ['qr', '▦', '二维码卡', '一码一卡，当前范围的二维码与落款', () => { void openQr(); }],
  ];

  return (
    <>
      <div className="share-bar" role="group" aria-label="分享本技能">
        <div className="share-bar-head">
          <span className="share-bar-label">{label}</span>
          <div className="share-head-acts">
            <span className="share-ver">网页版 V{WEB_VERSION} · 技能内核 V{VERSION}</span>
            <button type="button" className="share-sign-toggle" onClick={() => setHistOpen(true)} title="本机分享历史（最多 12 条）">
              记录
            </button>
          </div>
        </div>
        <div className="share-scope-row" role="tablist" aria-label="分享范围">
          <span className="share-scope-label">分享范围</span>
          {PROMO_SCOPES.map((s) => (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={scope === s.id}
              className={`share-chip${scope === s.id ? ' on' : ''}`}
              onClick={() => setScope(s.id)}
              title={`${s.label}：${s.how}`}
            >
              {s.label}
            </button>
          ))}
        </div>
        <div className="share-scope-url">{cur.url}</div>
        <div className="share-bar-buttons">
          {acts.map(([k, ico, label, tip, fn]) => (
            <button key={k} type="button" onClick={fn} disabled={!!busy} title={tip}>
              <span className="share-ico">{ico}</span>{label}
            </button>
          ))}
        </div>
        {children && <div className="share-bar-extra">{children}</div>}
      </div>

      {toast && <div className="share-toast" role="status">{toast}</div>}

      {fig && (
        <FigureModal
          heading={`推广图 · ${cur.label}`}
          spec={fig.spec}
          preview={fig.preview}
          busy={figBusy}
          onSpec={(s) => { void paintFigure(s); }}
          onDownloadPng={downloadFigure}
          onDownloadPdf={() => { void downloadPdf(); }}
          onClose={closeFigure}
        />
      )}

      {qrOpen && (
        <QrModal
          heading={`${cur.label} · 二维码卡`}
          desc="一码一卡：标题、二维码、域名与落款都在卡上；当前范围是上面所选的那一项"
          preview={qrPreview}
          busy={qrBusy}
          onDownload={downloadQr}
          onCopyLink={() => { void copyCurLink(); }}
          onClose={closeQr}
        />
      )}

      {histOpen && <HistoryModal onClose={() => setHistOpen(false)} onToast={flash} />}
    </>
  );
}
