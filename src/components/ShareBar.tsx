/**
 * 分享测算单：一键测算 / 全部计算器 / 随身版 / 对比视图共用同一条。
 *
 * 七种出口：微信（系统分享，失败退回复制文案+二维码）、复制文本、分享图片、
 * 分享海报（竖版带二维码）、发送链接（压缩链接）、发送二维码（带标题卡片）、
 * 打印/PDF（调起打印另存 PDF）。
 * 落款统一带：网页版版本 · 技能内核版本 · 测算日期 ·（可选署名）· 免责声明。
 */
import { useEffect, useState } from 'react';
import {
  buildShareUrl, buildShareUrlCompact, buildShareText, copyText, systemShare, makeQrCode,
  resultCardHtml, composePosterPng,
  getShareSigner, setShareSigner, type SharePayload, type ShareView,
} from '../core/share';
import { composePng, dataUrlToBlob } from '../core/reportImage';
import { downloadBlob } from '../core/report';

interface Props {
  payload: SharePayload;
  view: ShareView;
  /** 一键测算传 A4 测算单 HTML（传函数则每次出图现取，署名/日期即最新）；不传则用通用结果卡 */
  imageHtml?: string;
  /** 图片文件名前缀 */
  imageName?: string;
}

const safeName = (s: string) => s.replace(/[\\/:*?"<>|]/g, '');

export function ShareBar({ payload, view, imageHtml, imageName = '测算结果' }: Props) {
  const [toast, setToast] = useState('');
  const [busy, setBusy] = useState('');
  const [qrOpen, setQrOpen] = useState(false);
  const [qrUrl, setQrUrl] = useState('');
  const [link, setLink] = useState(() => buildShareUrl(payload));
  const [signer, setSigner] = useState(() => getShareSigner());
  const [signOpen, setSignOpen] = useState(false);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(''), 2600);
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

  const shareText = buildShareText(view, link);
  const flash = (msg: string) => setToast(msg);

  /** 出图用 HTML：一键测算用 A4（补网页版/署名落款），其余用通用结果卡 */
  const sheetHtml = (): string => imageHtml ?? resultCardHtml(view);

  const makeImage = async (): Promise<Blob> => {
    const { dataUrl } = await composePng(sheetHtml(), { width: 900, scale: 2 });
    return dataUrlToBlob(dataUrl);
  };

  /** 图片 Blob 交给系统分享；不支持就下载 */
  const sendImageFile = async (blob: Blob, name: string, okMsg: string) => {
    const r = await systemShare({ title: view.title, text: view.title, url: link, image: blob, imageOnly: true });
    if (r === 'shared') {
      flash(okMsg);
      return;
    }
    downloadBlob(blob, `${safeName(name)}.png`);
    flash(r === 'cancelled' ? '已取消分享，图片已下载' : '图片已下载，可发到任意渠道');
  };

  const openQrCard = async () => {
    setQrUrl(await makeQrCode(link));
    setQrOpen(true);
  };

  const handleCopyText = async () => {
    flash((await copyText(shareText)) ? '测算单文本已复制，可直接粘贴' : '复制失败，请手动选择文本');
  };
  const handleCopyLink = async () => {
    flash((await copyText(link)) ? '可还原链接已复制，打开即出结果' : '复制失败，请手动复制链接');
  };

  const handlePic = async (poster: boolean) => {
    if (busy) return;
    setBusy(poster ? 'poster' : 'image');
    try {
      const blob = poster
        ? dataUrlToBlob(await composePosterPng(view, await makeQrCode(link)))
        : await makeImage();
      await sendImageFile(blob, poster ? `${imageName}_海报` : imageName, poster ? '海报已交给系统分享' : '图片已交给系统分享');
    } catch (e) {
      flash(e instanceof Error ? `${poster ? '出海报' : '出图'}失败：${e.message}` : '生成失败，请重试');
    } finally {
      setBusy('');
    }
  };

  const handleQr = async () => {
    if (busy) return;
    setBusy('qr');
    try {
      await openQrCard();
    } catch {
      flash('二维码生成失败，请重试');
    } finally {
      setBusy('');
    }
  };

  const handleWechat = async () => {
    if (busy) return;
    setBusy('wechat');
    try {
      const blob = await makeImage().catch(() => null);
      const r = await systemShare({
        title: view.title,
        text: `${view.title}｜${view.total ?? view.lines[0]?.value ?? ''}`,
        url: link,
        image: blob ?? undefined,
      });
      if (r === 'shared') {
        flash('已调起分享，选择微信即可发送给好友');
        return;
      }
      if (r === 'cancelled') {
        flash('已取消分享');
        return;
      }
      // 微信内置浏览器 / 桌面端不支持系统分享：复制文案 + 弹二维码兜底
      const ok = await copyText(shareText);
      await openQrCard();
      flash(ok ? '文案已复制，粘贴到微信即可；也可让对方扫二维码' : '请长按识别下方二维码，或截图发到微信');
    } catch {
      flash('分享失败，请改用复制文本或二维码');
    } finally {
      setBusy('');
    }
  };

  /** 打印 / 另存为 PDF：用隐藏 iframe 渲染与出图同一份 HTML */
  const handlePrint = () => {
    const html = sheetHtml();
    const frame = document.createElement('iframe');
    frame.setAttribute('aria-hidden', 'true');
    frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;opacity:0;';
    document.body.appendChild(frame);
    const doc = frame.contentDocument;
    if (!doc) {
      frame.remove();
      flash('打印窗口不可用，请改用分享图片');
      return;
    }
    doc.open();
    doc.write(/<\/head>/i.test(html) ? html.replace(/<\/head>/i, `<title>${view.title.replace(/[<>&"]/g, '')}</title></head>`) : html);
    doc.close();
    flash('已打开打印窗口，目标选「另存为 PDF」即可');
    window.setTimeout(() => {
      try {
        frame.contentWindow?.focus();
        frame.contentWindow?.print();
      } finally {
        window.setTimeout(() => frame.remove(), 1500);
      }
    }, 280);
  };

  const downloadQr = () => {
    if (!qrUrl) return;
    const a = document.createElement('a');
    a.href = qrUrl;
    a.download = `${safeName(imageName)}_二维码.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const acts: Array<[string, string, string, string, () => void]> = [
    ['wechat', '💬', '分享到微信', '发到微信；不支持时复制文案并弹码', handleWechat],
    ['text', '📄', '复制文本', '复制明细、口径与免责声明', handleCopyText],
    ['image', '🖼', '分享图片', imageHtml ? '导出 A4 测算单图片' : '生成结果卡图片', () => { void handlePic(false); }],
    ['poster', '🎨', '分享海报', '竖版海报，带二维码与落款', () => { void handlePic(true); }],
    ['link', '🔗', '发送链接', '复制可还原链接', handleCopyLink],
    ['qr', '▦', '发送二维码', '扫码打开这份测算单', handleQr],
    ['print', '🖨', '打印 / PDF', '打开打印，可选另存为 PDF', handlePrint],
  ];

  return (
    <>
      <div className="share-bar" role="group" aria-label="分享测算单">
        <div className="share-bar-head">
          <span className="share-bar-label">分享测算单</span>
          <button
            type="button"
            className="share-sign-toggle"
            onClick={() => setSignOpen((v) => !v)}
            title="设置分享署名（律所 / 团队 / 经办人），只存本机"
          >
            {signer ? `署名：${signer}` : '＋ 署名'}
          </button>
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

      {qrOpen && (
        <div className="share-modal" onClick={() => setQrOpen(false)} role="presentation">
          <div className="share-modal-card" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="分享二维码">
            <b>扫码打开这份测算单</b>
            <p>链接带全部参数，打开即见同样结果（版本与测算日期随单标注）</p>
            {qrUrl && <img src={qrUrl} alt="测算单二维码" />}
            <div className="share-modal-actions">
              <button type="button" onClick={downloadQr}>下载二维码</button>
              <button type="button" onClick={() => { void handleCopyLink(); }}>复制链接</button>
              <button type="button" onClick={() => setQrOpen(false)}>关闭</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
