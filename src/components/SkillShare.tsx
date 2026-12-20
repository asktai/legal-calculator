/**
 * 分享本技能（下载区旁）：四个出口 —— 发微信、复制推广文案、生成推广海报、三种入口二维码。
 * 文案与海报都带三个落地链接（技能版主推 / 网页版 / 随身版），只在本机生成。
 * 容器与按钮复用分享测算单的 .share-bar 样式，随身版跟着移动端样式走。
 */
import { useEffect, useState } from 'react';
import { PROMO_SKILL, PROMO_TOOL, PROMO_MOBILE, promoText, composePromoPng } from '../core/skillPromo';
import { copyText, systemShare, makeQrCode } from '../core/share';
import { dataUrlToBlob } from '../core/reportImage';
import { downloadBlob } from '../core/report';
import { PRODUCT_NAME, WEB_VERSION, VERSION } from '../core/version';

const QRS: [string, string][] = [
  ['技能版 · 扫码下载', PROMO_SKILL],
  ['网页版 · 扫码打开', PROMO_TOOL],
  ['随身版 · 扫码打开', PROMO_MOBILE],
];
const POSTER_NAME = `${PRODUCT_NAME}_推广海报.png`;

export function SkillShare() {
  const [toast, setToast] = useState('');
  const [busy, setBusy] = useState('');
  const [qrOpen, setQrOpen] = useState(false);
  const [qi, setQi] = useState(0);
  const [qrUrl, setQrUrl] = useState('');

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(''), 3000);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (!qrOpen) return;
    let alive = true;
    setQrUrl('');
    makeQrCode(QRS[qi][1]).then((u) => { if (alive) setQrUrl(u); }).catch(() => { if (alive) setToast('二维码生成失败，请重试'); });
    return () => { alive = false; };
  }, [qrOpen, qi]);

  const flash = (m: string) => setToast(m);

  /** 海报：技能版主码 + 网页版副码，canvas 直绘 */
  const makePoster = async (): Promise<Blob> => dataUrlToBlob(
    await composePromoPng(await makeQrCode(PROMO_SKILL), await makeQrCode(PROMO_TOOL)),
  );

  const handleCopy = async () => {
    flash((await copyText(promoText())) ? '推广文案已复制（含三个链接），粘到微信 / 群里即可' : '复制失败，请手动选择文本');
  };

  const handlePoster = async () => {
    if (busy) return;
    setBusy('poster');
    try {
      downloadBlob(await makePoster(), POSTER_NAME);
      flash('推广海报已生成并下载，可直接发图');
    } catch {
      flash('海报生成失败，请重试');
    } finally {
      setBusy('');
    }
  };

  const handleWechat = async () => {
    if (busy) return;
    setBusy('wechat');
    try {
      const blob = await makePoster().catch(() => null);
      const r = await systemShare({
        title: `${PRODUCT_NAME} · 分享本技能`,
        text: promoText(),
        url: PROMO_SKILL,
        image: blob ?? undefined,
        imageOnly: !!blob,
      }).catch(() => 'unsupported' as const);
      if (r === 'shared') { flash('已唤起系统分享，选微信即可发出'); return; }
      if (r === 'cancelled') { flash('已取消分享'); return; }
      /* 桌面端 / 微信内置浏览器：下载海报 + 复制文案 + 弹二维码兜底 */
      if (blob) downloadBlob(blob, POSTER_NAME);
      await copyText(promoText());
      setQi(0);
      setQrOpen(true);
      flash('推广文案已复制、海报已下载；也可让对方面对面扫码');
    } catch {
      flash('分享失败，请改用推广文案或二维码');
    } finally {
      setBusy('');
    }
  };

  const acts: Array<[string, string, string, string, () => void]> = [
    ['wechat', '💬', '发微信', '唤起系统分享推广海报；不支持时下载海报、复制文案并弹二维码', handleWechat],
    ['text', '📄', '推广文案', '复制一句话卖点 + 三个链接，粘到微信 / 群 / 朋友圈', handleCopy],
    ['poster', '🎨', '推广海报', '竖版海报：卖点 + 技能版 / 网页版双码 + 三个链接', handlePoster],
    ['qr', '▦', '二维码', '技能版 / 网页版 / 随身版三种码，现场让对方扫', () => { setQi(0); setQrOpen(true); }],
  ];

  const dlQr = () => {
    if (!qrUrl) return;
    const a = document.createElement('a');
    a.href = qrUrl;
    a.download = `${PRODUCT_NAME}_${['技能版', '网页版', '随身版'][qi]}_二维码.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  return (
    <>
      <div className="share-bar" role="group" aria-label="分享本技能">
        <div className="share-bar-head">
          <span className="share-bar-label">分享本技能 · 推荐给同行</span>
          <span style={{ fontSize: 11, color: 'var(--text-3)' }}>网页版 V{WEB_VERSION} · 技能内核 V{VERSION}</span>
        </div>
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
          <div className="share-modal-card" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="分享本技能二维码">
            <b>{QRS[qi][0]}</b>
            <p>把技能推给同行：扫码即到对应入口，个人自用免费</p>
            <div style={{ display: 'flex', gap: 6, justifyContent: 'center', marginBottom: 12 }}>
              {QRS.map(([label], i) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => setQi(i)}
                  style={{
                    padding: '5px 10px', borderRadius: 999, fontSize: 12, cursor: 'pointer',
                    ...(i === qi
                      ? { border: '1px solid var(--primary)', background: 'var(--primary-soft)', color: 'var(--primary-ink)', fontWeight: 700 }
                      : { border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text-2)' }),
                  }}
                >
                  {label.split(' · ')[0]}
                </button>
              ))}
            </div>
            {qrUrl ? <img src={qrUrl} alt="分享二维码" /> : <span>生成中…</span>}
            <p style={{ margin: '10px 0 0', fontSize: 11, wordBreak: 'break-all' }}>{QRS[qi][1]}</p>
            <div className="share-modal-actions">
              <button type="button" onClick={dlQr}>下载二维码</button>
              <button type="button" onClick={() => setQrOpen(false)}>关闭</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
