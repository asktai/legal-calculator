/**
 * 站内二维码（网页版 / 技能包下载 / 两站备用站 / WorkBuddy 邀请）——运行时按当前链接现生成 SVG data URL。
 * 2026-12-28（网页版 3.9.0）：关于页分享卡照知薇技能精灵复刻后，网页版与技能包各带「主站＋备用站」两枚码，
 * 故新增 QR_TOOL_BACKUP / QR_SKILL_BACKUP 两项导出（同源生成，无新增体积）。
 *
 * 2026-12-26（网页版 3.8.1，单文件精简）：原先三枚 PNG base64 内联（base64 合计约 11.4 KB，
 * 占单文件 gzip 约 8.5 KB），现改为复用已在包内的 qrcode 库同步取矩阵、自绘矢量 SVG：
 *   - 单文件 gzip 从 209.7 KB 降到约 201 KB，给 210 KB 上限腾出余量；
 *   - 矢量比位图清晰；二维码内容直接由下面的链接常量生成，改地址不用再手换图。
 * 导出名与用法不变（仍是 `<img src={QR_xxx}>`），调用处不用改。
 */
import QRCode from 'qrcode';

/** 纠错级别 M、四模块静区、深色 #111——与全站二维码口径一致 */
function svgQr(text: string): string {
  const qr = QRCode.create(text, { errorCorrectionLevel: 'M' });
  const m = qr.modules as unknown as { size: number; data: Uint8Array };
  const n = m.size;
  const quiet = 4;
  const total = n + quiet * 2;
  let path = '';
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; ) {
      if (!m.data[r * n + c]) { c++; continue; }
      let len = 1;
      while (c + len < n && m.data[r * n + c + len]) len++;
      path += `M${c + quiet} ${r + quiet}h${len}v1h-${len}z`;
      c += len;
    }
  }
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${total * 8}" height="${total * 8}" shape-rendering="crispEdges">` +
    `<rect width="${total}" height="${total}" fill="#fff"/><path d="${path}" fill="#111"/></svg>`;
  return 'data:image/svg+xml;base64,' + btoa(svg);
}

/** 指向完整工具站（主站） */
export const QR_TOOL_SITE = svgQr('https://legal-calculator-suite.app.workbuddy.host/?sharecode=H7T3ASDJM6');

/** 技能包下载页（主站） */
export const QR_SKILL_DOWNLOAD = svgQr('https://legal-calc-skill.app.workbuddy.host/?sharecode=QMU2663FUP');

/** 网页版备用站（GitHub Pages）—— 关于页分享卡双码用（3.9.0） */
export const QR_TOOL_BACKUP = svgQr('https://asktai.github.io/FAJSQDQ/');

/** 技能包下载页备用站（GitHub Pages）—— 关于页分享卡双码用（3.9.0） */
export const QR_SKILL_BACKUP = svgQr('https://asktai.github.io/FAJSQDQ/dl.html');

/** WorkBuddy 邀请注册链接 */
export const QR_WORKBUDDY_INVITE = svgQr('https://www.workbuddy.cn/events/invite?inviteCode=0z6x30fz65');
