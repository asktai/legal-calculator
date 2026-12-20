/**
 * 分享测算单（学知薇工坊分享模块）：
 * 一键打包（系统分享图＋文案＋链接，不支持时复制文案并下载图）、复制文本、四规格分享图
 * （方图 1:1 / 竖图 3:4 / 长图 9:16 / A4 单，随当前主题配色）、真实 A4 PDF 下载、发送链接、
 * 独立二维码卡（纯白底黑码、静区 ≥4 模块，带标题/域名/落款）、打印 A4、本机分享历史。
 * 一键测算 / 全部计算器 / 随身版 / 对比视图共用同一条。
 */
import { useEffect, useRef, useState } from 'react';
import {
  buildShareUrl, buildShareUrlCompact, buildShareText, copyText, systemShare, makeQrCode,
  getShareSigner, setShareSigner, shareStamp, SHARE_DISCLAIMER,
  type SharePayload, type ShareView,
} from '../core/share';
import {
  composeFigure, composeFigurePdf, composeQrCard, printA4Image, pushShareHist,
  specOf, safeShareName, type FigSpec, type ShareFigureData, type QrCardData,
} from '../core/shareKit';
import { dataUrlToBlob } from '../core/reportImage';
import { downloadBlob } from '../core/report';
import { FigureModal, QrModal, HistoryModal } from './ShareModals';

interface Props {
  payload: SharePayload;
  view: ShareView;
  /** 图片文件名前缀 */
  imageName?: string;
}

export function ShareBar({ payload, view, imageName = '测算结果' }: Props) {
  const [toast, setToast] = useState('');
  const [busy, setBusy] = useState('');
  const [link, setLink] = useState(() => buildShareUrl(payload));
  const [signer, setSigner] = useState(() => getShareSigner());
  const [signOpen, setSignOpen] = useState(false);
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
    const t = window.setTimeout(() => setToast(''), 2800);
    return () => window.clearTimeout(t);
  }, [toast]);

  /* 链接升级为压缩版（压不短就保持明文）；老浏览器/旧链接照常可用 */
  useEffect(() => {
    let alive = true;
    buildShareUrlCompact(payload)
      .then((u) => { if (alive && u) setLink(u); })
      .catch(() => { /* 保持明文链接 */ });
    return () => { alive = false; };
  }, [payload]);

  const flash = (msg: string) => setToast(msg);
  const shareText = buildShareText(view, link);

  const figureData = (qr: string): ShareFigureData => {
    const sg = getShareSigner();
    return {
      banner: '测算结果分享',
      title: view.title,
      subtitle: view.subtitle,
      totalLabel: view.totalLabel ?? '合计',
      total: view.total,
      lines: view.lines.map((l) => ({ label: l.label.replace(/^　+/, ''), value: l.value, emphasis: l.emphasis })),
      qr,
      qrTitle: '扫码打开这份测算单',
      qrSub: '链接可还原参数，改数复算',
      footer: `${shareStamp()}${sg ? ` · 分享人：${sg}` : ''}`,
      disclaimer: SHARE_DISCLAIMER,
    };
  };

  const qrCardData = (qr: string): QrCardData => {
    const sg = getShareSigner();
    return {
      heading: view.title,
      sub: '扫码打开这份测算单 · 链接可还原参数、改数复算',
      url: link,
      qr,
      footer: `${shareStamp()}${sg ? ` · 分享人：${sg}` : ''}`,
      disclaimer: SHARE_DISCLAIMER,
    };
  };

  /* ── 一键打包：系统分享带图；不支持则复制文案并下载图（知薇同款口径） ── */
  const packShare = async (spec: FigSpec = 'card') => {
    if (busy) return;
    setBusy('pack');
    try {
      const qr = await makeQrCode(link);
      const png = await composeFigure(spec, figureData(qr));
      const blob = dataUrlToBlob(png);
      const sp = specOf(spec);
      const fname = `${safeShareName(imageName)}_${sp.file}.png`;
      const r = await systemShare({ title: view.title, text: shareText, url: link, image: blob, imageOnly: true });
      if (r === 'shared') {
        pushShareHist('一键打包', sp.name, link);
        flash('已调起系统分享，选微信即可发出');
        return;
      }
      if (r === 'cancelled') {
        flash('已取消分享');
        return;
      }
      const ok = await copyText(shareText);
      downloadBlob(blob, fname);
      pushShareHist('一键打包', `${sp.name} · 复制＋下载图`, link);
      flash(ok ? '已复制文案＋链接，并下载分享图' : '分享图已下载；文案复制未成功，请点「复制文本」');
    } catch {
      flash('一键打包失败，请改用复制文本或二维码卡');
    } finally {
      setBusy('');
    }
  };

  const handleCopyText = async () => {
    const ok = await copyText(shareText);
    if (ok) pushShareHist('复制文本', '', link);
    flash(ok ? '测算单文本已复制，可直接粘贴' : '复制失败，请手动选择文本');
  };

  const handleCopyLink = async () => {
    const ok = await copyText(link);
    if (ok) pushShareHist('复制链接', '', link);
    flash(ok ? '可还原链接已复制，打开即出结果' : '复制失败，请手动复制链接');
    return ok;
  };

  /* ── 四规格分享图 ── */
  const paintFigure = async (spec: FigSpec) => {
    const seq = ++figSeq.current;
    setFig((f) => (f ? { ...f, spec, preview: '' } : f));
    setFigBusy(true);
    try {
      const qr = await makeQrCode(link);
      const preview = await composeFigure(spec, figureData(qr));
      if (seq === figSeq.current) setFig({ spec, preview });
    } catch {
      if (seq === figSeq.current) {
        setFig(null);
        flash('分享图生成失败，请重试');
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
    downloadBlob(dataUrlToBlob(fig.preview), `${safeShareName(imageName)}_${sp.file}.png`);
    pushShareHist('分享图', sp.name, link);
    flash(`已下载「${sp.name}」；手机也可长按图片保存`);
  };

  const downloadPdf = async () => {
    if (busy) return;
    setBusy('pdf');
    try {
      const qr = await makeQrCode(link);
      const blob = await composeFigurePdf(figureData(qr));
      downloadBlob(blob, `${safeShareName(imageName)}_A4.pdf`);
      pushShareHist('PDF', 'A4 单页', link);
      flash('A4 PDF 已开始下载');
    } catch {
      flash('PDF 生成失败，请改用打印');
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
      const qr = await makeQrCode(link);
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
    downloadBlob(dataUrlToBlob(qrPreview), `${safeShareName(imageName)}_二维码卡.png`);
    pushShareHist('二维码卡', '', link);
    flash('已下载二维码卡；手机也可长按图片保存');
  };

  /* ── 打印 A4（与 PDF 同一张 A4 图） ── */
  const handlePrint = async () => {
    if (busy) return;
    setBusy('print');
    try {
      const qr = await makeQrCode(link);
      const png = await composeFigure('a4', figureData(qr));
      printA4Image(png);
      pushShareHist('打印 / PDF', 'A4 单', link);
      flash('已调起打印；在弹窗里选「另存为 PDF」');
    } catch {
      flash('打印没调起，请用「下载 PDF」');
    } finally {
      setBusy('');
    }
  };

  const acts: Array<[string, string, string, string, () => void]> = [
    ['pack', '💬', '一键打包', '系统分享图＋文案＋链接；不支持时复制文案并下载图', () => { void packShare('card'); }],
    ['text', '📄', '复制文本', '复制明细、口径与免责声明', () => { void handleCopyText(); }],
    ['image', '🖼', '分享图', '四种规格分享图，随当前主题配色', () => openFigure('card')],
    ['pdf', '📕', '下载 PDF', '直接下载 A4 单页 PDF 文件', () => { void downloadPdf(); }],
    ['link', '🔗', '发送链接', '复制可还原链接，打开即出结果', () => { void handleCopyLink(); }],
    ['qr', '▦', '二维码卡', '一码一卡，带标题、域名与落款', () => { void openQr(); }],
    ['print', '🖨', '打印', '调起打印，可选另存为 PDF', () => { void handlePrint(); }],
  ];

  return (
    <>
      <div className="share-bar" role="group" aria-label="分享测算单">
        <div className="share-bar-head">
          <span className="share-bar-label">分享测算单</span>
          <div className="share-head-acts">
            <button type="button" className="share-sign-toggle" onClick={() => setHistOpen(true)} title="本机分享历史（最多 12 条）">
              记录
            </button>
            <button
              type="button"
              className="share-sign-toggle"
              onClick={() => setSignOpen((v) => !v)}
              title="设置分享署名（律所 / 团队 / 经办人），只存本机"
            >
              {signer ? `署名：${signer}` : '＋ 署名'}
            </button>
          </div>
        </div>
        {signOpen && (
          <div className="share-sign-row">
            <input
              value={signer}
              maxLength={30}
              placeholder="律所 / 团队 / 经办人（可选）"
              aria-label="分享署名"
              onChange={(e) => {
                setSigner(e.target.value);
                setShareSigner(e.target.value);
              }}
            />
            <span>只存本机，不进链接</span>
          </div>
        )}
        <div className="share-bar-buttons">
          {acts.map(([k, ico, label, tip, fn]) => (
            <button key={k} type="button" onClick={fn} disabled={!!busy} title={tip}>
              <span className="share-ico">{ico}</span>{label}
            </button>
          ))}
        </div>
      </div>

      {toast && <div className="share-toast" role="status">{toast}</div>}

      {fig && (
        <FigureModal
          heading="分享图 · 四种规格"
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
          heading="分享二维码卡"
          desc="一码一卡：标题、二维码、域名与落款都在卡上；扫码打开链接，参数自动还原"
          preview={qrPreview}
          busy={qrBusy}
          onDownload={downloadQr}
          onCopyLink={() => { void handleCopyLink(); }}
          onClose={closeQr}
        />
      )}

      {histOpen && <HistoryModal onClose={() => setHistOpen(false)} onToast={flash} />}
    </>
  );
}
