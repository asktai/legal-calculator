/**
 * 分享弹层三件（测算单分享条 / 分享本技能共用）：
 *   1. FigureModal —— 四规格分享图预览：切换规格、下载 PNG、下载 A4 PDF；
 *   2. QrModal —— 独立二维码卡预览：下载二维码卡、复制链接；
 *   3. HistoryModal —— 本机分享历史（最多 12 条）：复制链接、删单条、清空。
 */
import { useEffect, useState } from 'react';
import { FIG_SPECS, specOf, loadShareHist, removeShareHist, clearShareHist, histTime, type FigSpec } from '../core/shareKit';
import { copyText } from '../core/share';

interface FigProps {
  heading: string;
  spec: FigSpec;
  preview: string;
  busy?: boolean;
  onSpec: (s: FigSpec) => void;
  onDownloadPng: () => void;
  onDownloadPdf: () => void;
  /** 关于页分享卡并入（3.9.0）：一键打包（系统分享图＋文案＋链接）与二维码卡，不丢原功能 */
  onPack?: () => void;
  onQrCard?: () => void;
  onClose: () => void;
}

export function FigureModal({ heading, spec, preview, busy, onSpec, onDownloadPng, onDownloadPdf, onPack, onQrCard, onClose }: FigProps) {
  return (
    <div className="share-modal" onClick={onClose} role="presentation">
      <div className="share-modal-card share-modal-wide" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={heading}>
        <b>{heading}</b>
        <p>四种规格同一套内容，随当前主题配色；方图适合九宫格，竖图适合私聊，长图适合朋友圈，A4 可打印或存 PDF</p>
        <div className="share-spec-chips" role="tablist" aria-label="分享图规格">
          {FIG_SPECS.map((s) => (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={s.id === spec}
              className={`share-chip${s.id === spec ? ' on' : ''}`}
              onClick={() => onSpec(s.id)}
              disabled={busy}
            >
              {s.name}
            </button>
          ))}
        </div>
        <div className="share-fig-preview">
          {preview ? <img src={preview} alt={`${specOf(spec).name}分享图`} /> : <span>{busy ? '生成中…' : '点上面规格重新生成'}</span>}
        </div>
        <div className="share-modal-actions share-modal-actions-wrap">
          <button type="button" onClick={onDownloadPng} disabled={!preview || busy}>下载当前图</button>
          <button type="button" onClick={onDownloadPdf} disabled={busy}>下载 A4 PDF</button>
          {onPack && <button type="button" onClick={onPack} disabled={busy}>一键打包</button>}
          {onQrCard && <button type="button" onClick={onQrCard} disabled={busy}>二维码卡</button>}
          <button type="button" onClick={onClose}>关闭</button>
        </div>
      </div>
    </div>
  );
}

interface QrProps {
  heading: string;
  desc: string;
  preview: string;
  busy?: boolean;
  onDownload: () => void;
  onCopyLink?: () => void;
  onClose: () => void;
}

export function QrModal({ heading, desc, preview, busy, onDownload, onCopyLink, onClose }: QrProps) {
  return (
    <div className="share-modal" onClick={onClose} role="presentation">
      <div className="share-modal-card share-modal-wide" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={heading}>
        <b>{heading}</b>
        <p>{desc}</p>
        <div className="share-qr-preview">
          {preview ? <img src={preview} alt="二维码卡" /> : <span>{busy ? '生成中…' : '二维码生成失败，请重试'}</span>}
        </div>
        <div className="share-modal-actions share-modal-actions-wrap">
          <button type="button" onClick={onDownload} disabled={!preview || busy}>下载二维码卡</button>
          {onCopyLink && <button type="button" onClick={onCopyLink} disabled={busy}>复制链接</button>}
          <button type="button" onClick={onClose}>关闭</button>
        </div>
      </div>
    </div>
  );
}

interface HistProps {
  onClose: () => void;
  onToast: (m: string) => void;
}

export function HistoryModal({ onClose, onToast }: HistProps) {
  const [items, setItems] = useState(loadShareHist);
  useEffect(() => { setItems(loadShareHist()); }, []);
  const copy = async (url: string) => {
    onToast((await copyText(url)) ? '链接已复制' : '复制失败，请手动复制');
  };
  return (
    <div className="share-modal" onClick={onClose} role="presentation">
      <div className="share-modal-card share-modal-wide share-hist-card" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="分享历史">
        <b>分享历史</b>
        <p>只存在这台设备，最多 12 条；复制链接、下载分享图或一键打包后自动记在这里</p>
        {!items.length ? (
          <div className="share-hist-empty">还没有分享记录；分享一次后就会留在这里</div>
        ) : (
          <div className="share-hist-list">
            {items.map((it, i) => (
              <div className="share-hist-item" key={`${it.t}-${i}`}>
                <div className="share-hist-meta">
                  <b>{it.label}{it.detail ? ` · ${it.detail}` : ''}</b>
                  <span>{it.theme ? `${it.theme} · ` : ''}{histTime(it.t)}</span>
                </div>
                <div className="share-hist-url">{it.url}</div>
                <div className="share-hist-acts">
                  <button type="button" onClick={() => { void copy(it.url); }}>复制链接</button>
                  <button type="button" onClick={() => { removeShareHist(i); setItems(loadShareHist()); }}>删</button>
                </div>
              </div>
            ))}
          </div>
        )}
        <div className="share-modal-actions share-modal-actions-wrap">
          {!!items.length && (
            <button type="button" onClick={() => { clearShareHist(); setItems([]); onToast('分享历史已清空'); }}>清空历史</button>
          )}
          <button type="button" onClick={onClose}>关闭</button>
        </div>
      </div>
    </div>
  );
}
