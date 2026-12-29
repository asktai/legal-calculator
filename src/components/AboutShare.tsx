/**
 * 关于页「分享本作品」卡片（网页版 3.9.0 起）：
 * 1:1 复刻知薇技能精灵关于页「分享本技能」横卡的结构，色与文案用本站自己的：
 *   WorkBuddy 邀请条（码＋说明＋两按钮＋邀请链接行）
 *   → 技能包信息行 → 提示语
 *   → 两张横排 QR 卡（网页版／技能包，各含「主站＋备用站」两枚码，每行 打开／复制链接／复制二维码）
 *   → 分享范围与记录 → 上排 3 个主按钮（做分享图／分享文案／技能包 zip）
 *   → 下排 4 个快捷按钮（复制文本／复制分享链接／存长图卡片／海报+二维码）→ 两段说明。
 * 「做分享图」弹层里并回原一键打包与二维码卡（不丢功能）；「海报+二维码」＝方图 1:1、「存长图卡片」＝长图 9:16。
 * 样式全部走四主题变量（`.as-*`，见 index.css），不随主题写死颜色。
 */
import { useEffect, useRef, useState } from 'react';
import {
  PROMO_SCOPES, PROMO_SKILL, PROMO_TOOL, promoScope, promoText, promoFigure, promoQrCard, type PromoScope,
} from '../core/skillPromo';
import { copyText, systemShare, makeQrCode } from '../core/share';
import {
  composeFigure, composeFigurePdf, composeQrCard, pushShareHist,
  specOf, type FigSpec, type ShareFigureData, type QrCardData,
} from '../core/shareKit';
import { dataUrlToBlob } from '../core/reportImage';
import { downloadBlob } from '../core/report';
import { PRODUCT_NAME, VERSION } from '../core/version';
import {
  QR_TOOL_SITE, QR_TOOL_BACKUP, QR_SKILL_DOWNLOAD, QR_SKILL_BACKUP, QR_WORKBUDDY_INVITE,
} from '../assets/qrDataUrl';
import { FigureModal, QrModal, HistoryModal } from './ShareModals';

const GHPAGES_SITE = 'https://asktai.github.io/FAJSQDQ/';
const SKILL_BACKUP = `${GHPAGES_SITE}dl.html`;
const WORKBUDDY_INVITE = 'https://www.workbuddy.cn/events/invite?inviteCode=0z6x30fz65';

/** SVG 二维码 data URL 现画成 PNG 写进剪贴板；剪贴板不让写图就退回落盘 PNG */
async function copyQrPng(dataUrl: string, name: string): Promise<'copied' | 'saved' | 'fail'> {
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error('qr-img'));
      i.src = dataUrl;
    });
    const size = 480;
    const cv = document.createElement('canvas');
    cv.width = size;
    cv.height = size;
    const ctx = cv.getContext('2d');
    if (!ctx) return 'fail';
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(img, 0, 0, size, size);
    const blob = await new Promise<Blob | null>((res) => cv.toBlob(res, 'image/png'));
    if (!blob) return 'fail';
    if (typeof ClipboardItem !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.write === 'function') {
      try {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        return 'copied';
      } catch {
        /* 剪贴板拒写图片：接着走下载 */
      }
    }
    downloadBlob(blob, `${PRODUCT_NAME}_${name}_二维码.png`);
    return 'saved';
  } catch {
    return 'fail';
  }
}

interface QrRow { label: string; act: string; href: string; url: string; qr: string; name: string }
interface QrGroup {
  key: string;
  title: string;
  desc: string;
  codes: { cap: string; img: string; alt: string }[];
  rows: QrRow[];
}

const QR_GROUPS: QrGroup[] = [
  {
    key: 'web',
    title: '网页版',
    desc: '打开就能用，不装东西，可存为书签',
    codes: [
      { cap: '主站', img: QR_TOOL_SITE, alt: '主站网页版二维码' },
      { cap: '备用站', img: QR_TOOL_BACKUP, alt: '备用站网页版二维码' },
    ],
    rows: [
      { label: '主站', act: '打开主站', href: PROMO_TOOL, url: PROMO_TOOL, qr: QR_TOOL_SITE, name: '网页版主站' },
      { label: '备用站', act: '打开备用站', href: GHPAGES_SITE, url: GHPAGES_SITE, qr: QR_TOOL_BACKUP, name: '网页版备用站' },
    ],
  },
  {
    key: 'skill',
    title: '技能包',
    desc: '装进 WorkBuddy 后说「算一下」，别的平台用通用版 zip',
    codes: [
      { cap: '主站', img: QR_SKILL_DOWNLOAD, alt: '主站技能包下载页二维码' },
      { cap: '备用站', img: QR_SKILL_BACKUP, alt: '备用站技能包下载页二维码' },
    ],
    rows: [
      { label: '主站', act: '打开下载页', href: PROMO_SKILL, url: PROMO_SKILL, qr: QR_SKILL_DOWNLOAD, name: '技能包主站' },
      { label: '备用站', act: '打开备用站', href: SKILL_BACKUP, url: SKILL_BACKUP, qr: QR_SKILL_BACKUP, name: '技能包备用站' },
    ],
  },
];

export function AboutShare() {
  const [scope, setScope] = useState<PromoScope>('skill');
  const [toast, setToast] = useState('');
  const [busy, setBusy] = useState('');
  const [inviteCopied, setInviteCopied] = useState(false);
  const [histOpen, setHistOpen] = useState(false);
  const [textOpen, setTextOpen] = useState(false);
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

  /* ── WorkBuddy 邀请条 ── */
  const copyInvite = async () => {
    if (await copyText(WORKBUDDY_INVITE)) {
      setInviteCopied(true);
      window.setTimeout(() => setInviteCopied(false), 2600);
    } else {
      flash('复制失败，请手动复制');
    }
  };

  /* ── 双码区：复制链接 / 复制二维码 ── */
  const copyLink = async (url: string, name: string) => {
    const ok = await copyText(url);
    if (ok) pushShareHist('复制链接', name, url);
    flash(ok ? '链接已复制' : '复制失败，请手动复制');
  };
  const copyQr = async (dataUrl: string, name: string, url: string) => {
    const r = await copyQrPng(dataUrl, name);
    if (r === 'fail') {
      flash('二维码生成失败，请长按图片保存');
      return;
    }
    pushShareHist('复制二维码', name, url);
    flash(r === 'copied' ? '二维码已复制' : '浏览器不支持复制图片，已保存二维码 PNG');
  };

  /* ── 一键打包（并进「做分享图」弹层） ── */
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
      flash(ok ? '已复制分享文案，并下载分享图' : '分享图已下载；文案复制未成功，请点「分享文案」');
    } catch {
      flash('一键打包失败，请改用分享文案或二维码卡');
    } finally {
      setBusy('');
    }
  };

  /* ── 分享文案（弹层预览＋复制）与快捷「复制文本」 ── */
  const copyPromo = async (fromModal: boolean) => {
    const ok = await copyText(promoText(scope));
    if (ok) {
      pushShareHist(fromModal ? '分享文案' : '复制文本', cur.label, cur.url);
      if (fromModal) setTextOpen(false);
    }
    flash(ok ? '分享文案已复制（含两个链接），粘到微信 / 群里即可' : '复制失败，请手动选中文字复制');
  };

  const copyShareLink = async () => {
    const ok = await copyText(cur.url);
    if (ok) pushShareHist('复制链接', cur.label, cur.url);
    flash(ok ? `${cur.label}链接已复制` : '复制失败，请手动复制');
  };

  /* ── 推广分享图（四规格＋一键打包＋二维码卡） ── */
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

  /* ── 快捷：存长图卡片（长图 9:16）/ 海报+二维码（方图 1:1）现画现下 ── */
  const quickFigure = async (spec: FigSpec) => {
    if (busy) return;
    setBusy(spec);
    try {
      const qr = await makeQrCode(cur.url);
      const png = await composeFigure(spec, promoFigure(scope, qr));
      const sp = specOf(spec);
      downloadBlob(dataUrlToBlob(png), `${PRODUCT_NAME}_${cur.label}_${sp.file}.png`);
      pushShareHist('推广分享图', `${cur.label} · ${sp.name}`, cur.url);
      flash(`已开始下载「${cur.label} · ${sp.name}」；手机也可长按图片保存`);
    } catch {
      flash('分享图生成失败，请重试');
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

  return (
    <>
      <div className="about-share">
        <div className="as-wbpromo">
          <a
            className="as-wbpromo-qr"
            href={WORKBUDDY_INVITE}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="打开 WorkBuddy 邀请链接"
          >
            <img src={QR_WORKBUDDY_INVITE} alt="WorkBuddy 邀请二维码" />
          </a>
          <div className="as-wbpromo-tx">
            <b>WorkBuddy · 注册领 2000 积分</b>
            <span>我帮你，轻松搞定工作大小事。扫码或点按钮，用邀请链接注册即可。</span>
            <div className="as-wbpromo-acts">
              <a className="as-wbpromo-go" href={WORKBUDDY_INVITE} target="_blank" rel="noopener noreferrer">用邀请链接注册 →</a>
              <button type="button" className="as-wbpromo-copy" onClick={() => { void copyInvite(); }}>
                {inviteCopied ? '已复制链接' : '复制链接'}
              </button>
            </div>
            <p className="as-wb-inv-url">
              邀请链接：<a href={WORKBUDDY_INVITE} target="_blank" rel="noopener noreferrer">{WORKBUDDY_INVITE}</a>
            </p>
          </div>
        </div>

        <div className="as-info">
          <b>{PRODUCT_NAME} · 技能包 V{VERSION}</b>
          <p>45 个计算器、7 大类，诉讼到劳动一站覆盖。装进 WorkBuddy 后说「算一下诉讼费」或「帮我算个利息」就能用；带分步明细与法律依据。</p>
        </div>
        <p className="as-hint">网页版扫了就能用，不装东西；技能包扫码下载，装进 WorkBuddy 或支持技能的平台。</p>

        <div className="as-qrgrid">
          {QR_GROUPS.map((g) => (
            <div className="as-qrbox" key={g.key}>
              <div className="as-qrcodes">
                {g.codes.map((c) => (
                  <div className="as-qrcode-item" key={c.cap}>
                    <img src={c.img} alt={c.alt} />
                    <span className="as-qcode-cap">{c.cap}</span>
                  </div>
                ))}
              </div>
              <div className="as-qrinfo">
                <b>{g.title}</b>
                <span>{g.desc}</span>
                <div className="as-qlinks">
                  {g.rows.map((r) => (
                    <div className="as-qrow" key={r.label}>
                      <div className="as-qrow-t">{r.label}</div>
                      <div className="as-qrow-act">
                        <a className="as-qbtn go" href={r.href} target="_blank" rel="noopener noreferrer">{r.act}</a>
                        <button type="button" onClick={() => { void copyLink(r.url, r.name); }}>复制链接</button>
                        <button type="button" onClick={() => { void copyQr(r.qr, r.name, r.url); }}>复制二维码</button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="as-scope-row" role="tablist" aria-label="分享范围">
          <span className="as-scope-label">分享范围</span>
          {PROMO_SCOPES.map((s) => (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={scope === s.id}
              className={`as-chip${scope === s.id ? ' on' : ''}`}
              onClick={() => setScope(s.id)}
              title={`${s.label}：${s.how}`}
            >
              {s.label}
            </button>
          ))}
          <button type="button" className="as-hist-link" onClick={() => setHistOpen(true)} title="本机分享历史（最多 12 条）">
            记录
          </button>
        </div>

        <div className="as-btns as-tail">
          <button type="button" className="pri" onClick={() => openFigure('card')} disabled={!!busy}>🖼️ 做分享图</button>
          <button type="button" className="pri" onClick={() => setTextOpen(true)}>📋 分享文案</button>
          <a className="as-btn" href={PROMO_SKILL} target="_blank" rel="noopener noreferrer">⬇️ 技能包 zip</a>
        </div>
        <div className="as-btns">
          <button type="button" onClick={() => { void copyPromo(false); }}>📝 复制文本</button>
          <button type="button" onClick={() => { void copyShareLink(); }}>🔗 复制分享链接</button>
          <button type="button" onClick={() => { void quickFigure('tall'); }} disabled={!!busy}>📱 存长图卡片</button>
          <button type="button" onClick={() => { void quickFigure('sq'); }} disabled={!!busy}>🖼️ 海报+二维码</button>
        </div>

        <p className="as-note">
          「做分享图」出方图 / 竖图 / 长图 / A4 单页四种规格：随当前主题配色，图上自带二维码与双版本落款；弹层里还能一键打包和出二维码卡。「分享文案」按当前范围把主推项排第一位；「技能包 zip」到下载页拿原生 .skill 与通用版 zip。
        </p>
        <p className="as-note">
          下面四个快捷件：<b>复制文本</b>取当前文案、<b>复制分享链接</b>带当前范围、<b>存长图卡片</b>竖版 9:16 一张、<b>海报+二维码</b>方图 1:1 一张——都按当前配色现画，直接发微信 / 朋友圈。
        </p>
      </div>

      {toast && <div className="share-toast" role="status">{toast}</div>}

      {textOpen && (
        <div className="share-modal" onClick={() => setTextOpen(false)} role="presentation">
          <div className="share-modal-card share-modal-wide" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="分享文案">
            <b>分享文案 · {cur.label}</b>
            <p>两个链接都在，当前范围排第一并标「主推」；复制后粘到微信 / 群 / 朋友圈即可</p>
            <pre className="as-textbox">{promoText(scope)}</pre>
            <div className="share-modal-actions share-modal-actions-wrap">
              <button type="button" onClick={() => { void copyPromo(true); }}>复制文案</button>
              <button type="button" onClick={() => setTextOpen(false)}>关闭</button>
            </div>
          </div>
        </div>
      )}

      {fig && (
        <FigureModal
          heading={`推广图 · ${cur.label}`}
          spec={fig.spec}
          preview={fig.preview}
          busy={figBusy || !!busy}
          onSpec={(s) => { void paintFigure(s); }}
          onDownloadPng={downloadFigure}
          onDownloadPdf={() => { void downloadPdf(); }}
          onPack={() => { void pack(); }}
          onQrCard={() => { closeFigure(); void openQr(); }}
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
          onCopyLink={() => { void copyShareLink(); }}
          onClose={closeQr}
        />
      )}

      {histOpen && <HistoryModal onClose={() => setHistOpen(false)} onToast={flash} />}
    </>
  );
}
