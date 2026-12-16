/**
 * 分享测算单：五个平铺出口，一键测算 / 全部计算器 / 随身版共用同一条。
 *
 * 五种模式全部给按钮，能真做的真做，做不了的给明确提示而不是点了没反应：
 * 1. 分享到微信 —— 走系统分享；不支持时退化为「复制文案 + 弹二维码」，微信里粘上或扫码即可。
 * 2. 复制文本 —— 明细 + 口径 + 可还原链接，纯文本可直接粘贴。
 * 3. 分享图片 —— 一键测算出 A4 测算单，普通计算器出通用结果卡；系统能发文件就发，否则下载。
 * 4. 发送链接 —— 复制带数据的可还原链接，打开即填好参数并出结果。
 * 5. 发送二维码 —— 弹出二维码（内容就是上面的链接），可长按 / 下载保存。
 */
import { useEffect, useState } from 'react';
import {
  buildShareUrl, buildShareText, copyText, systemShare, makeQrCode,
  resultCardHtml, type SharePayload, type ShareView,
} from '../core/share';
import { composePng, dataUrlToBlob } from '../core/reportImage';
import { downloadBlob } from '../core/report';

interface Props {
  payload: SharePayload;
  view: ShareView;
  /** 一键测算传 A4 测算单 HTML；不传则用通用结果卡 */
  imageHtml?: string;
  /** 图片文件名前缀 */
  imageName?: string;
}

export function ShareBar({ payload, view, imageHtml, imageName = '测算结果' }: Props) {
  const [toast, setToast] = useState('');
  const [busy, setBusy] = useState('');
  const [qrOpen, setQrOpen] = useState(false);
  const [qrUrl, setQrUrl] = useState('');

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(''), 2600);
    return () => window.clearTimeout(t);
  }, [toast]);

  const shareUrl = buildShareUrl(payload);
  const shareText = buildShareText(view, shareUrl);

  const flash = (msg: string) => setToast(msg);

  const handleCopyText = async () => {
    const ok = await copyText(shareText);
    flash(ok ? '测算单文本已复制，可直接粘贴' : '复制失败，请手动选择文本');
  };

  const handleCopyLink = async () => {
    const ok = await copyText(shareUrl);
    flash(ok ? '可还原链接已复制，打开即出结果' : '复制失败，请手动复制链接');
  };

  /** 生成图片 Blob：一键测算用 A4，普通计算器用通用结果卡 */
  const makeImage = async (): Promise<Blob> => {
    const html = imageHtml ?? resultCardHtml(view);
    const { dataUrl } = await composePng(html, { width: 900, scale: 2 });
    return dataUrlToBlob(dataUrl);
  };

  const handleImage = async () => {
    if (busy) return;
    setBusy('image');
    try {
      const blob = await makeImage();
      const r = await systemShare({ title: view.title, text: view.title, url: shareUrl, image: blob, imageOnly: true });
      if (r === 'shared') {
        flash('图片已交给系统分享');
      } else {
        const safe = imageName.replace(/[\\/:*?"<>|]/g, '');
        downloadBlob(blob, `${safe}.png`);
        flash(r === 'cancelled' ? '已取消分享，图片已下载' : '图片已下载，可发到任意渠道');
      }
    } catch (e) {
      flash(e instanceof Error ? `出图失败：${e.message}` : '出图失败，请重试');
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
        url: shareUrl,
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
      const qr = await makeQrCode(shareUrl);
      setQrUrl(qr);
      setQrOpen(true);
      flash(ok ? '文案已复制，粘贴到微信即可；也可让对方扫二维码' : '请长按识别下方二维码，或截图发到微信');
    } finally {
      setBusy('');
    }
  };

  const handleQr = async () => {
    setBusy('qr');
    try {
      setQrUrl(await makeQrCode(shareUrl));
      setQrOpen(true);
    } catch {
      flash('二维码生成失败，请重试');
    } finally {
      setBusy('');
    }
  };

  const downloadQr = () => {
    if (!qrUrl) return;
    const a = document.createElement('a');
    a.href = qrUrl;
    a.download = `${imageName.replace(/[\\/:*?"<>|]/g, '')}_二维码.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <>
      <div className="share-bar" role="group" aria-label="分享测算单">
        <span className="share-bar-label">分享测算单</span>
        <div className="share-bar-buttons">
          <button type="button" onClick={handleWechat} disabled={!!busy} title="调起系统分享发到微信；不支持时自动复制文案并弹二维码">
            <span className="share-ico">💬</span>分享到微信
          </button>
          <button type="button" onClick={handleCopyText} title="复制明细文字，可直接粘贴到微信或备忘录">
            <span className="share-ico">📄</span>复制文本
          </button>
          <button type="button" onClick={handleImage} disabled={!!busy} title={imageHtml ? '生成 A4 测算单图片' : '生成结果卡图片'}>
            <span className="share-ico">🖼</span>{busy === 'image' ? '出图中…' : '分享图片'}
          </button>
          <button type="button" onClick={handleCopyLink} title="复制带数据的链接，打开即还原这份测算单">
            <span className="share-ico">🔗</span>发送链接
          </button>
          <button type="button" onClick={handleQr} disabled={!!busy} title="生成二维码，扫码即打开这份测算单">
            <span className="share-ico">▦</span>发送二维码
          </button>
        </div>
      </div>

      {toast && <div className="share-toast" role="status">{toast}</div>}

      {qrOpen && (
        <div className="share-modal" onClick={() => setQrOpen(false)} role="presentation">
          <div className="share-modal-card" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="分享二维码">
            <b>扫码打开这份测算单</b>
            <p>链接已带好全部参数，对方打开即可看到同样的结果</p>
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
