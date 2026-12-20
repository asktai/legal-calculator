/**
 * 分享本技能（推广位）：一句话卖点 + 三个落地链接 + 竖版推广海报。
 * 只在本机拼文案与画图，不上传；三个链接都是公开入口，写死在下面这一处。
 */
import { PRODUCT_NAME, VERSION, WEB_VERSION, AUTHOR } from './version';

/** 技能包下载落地页（主推） */
export const PROMO_SKILL = 'https://legal-calc-skill.app.workbuddy.host/?sharecode=QMU2663FUP';
/** 工具网页版（不装也能用） */
export const PROMO_TOOL = 'https://legal-calculator-suite.app.workbuddy.host/?sharecode=H7T3ASDJM6';
/** 随身版（手机竖屏） */
export const PROMO_MOBILE = 'https://legal-calc-mobile.app.workbuddy.host/';

export const PROMO_TAGLINE = '把「算不清」变成「当场算准」';

/** 一句话卖点（短行，文案与海报共用） */
export const PROMO_POINTS = [
  '45 个计算器 · 7 大类，诉讼到劳动一站覆盖',
  '诉讼费 / 保全费 / 律师费 / 利息 / 工伤 / 税费',
  '输入参数当场出结果，带分步明细与法律依据',
  '本地计算不上传，测算单可导出 Word / Excel / PDF',
];

/** 推广文案（纯文本，含三个链接、版本落款与免责声明） */
export function promoText(): string {
  return [
    `【${PRODUCT_NAME}】${PROMO_TAGLINE}`,
    ...PROMO_POINTS.map((p) => `· ${p}`),
    '',
    '三种打开方式，个人自用免费：',
    `① 网页版（打开就能用）：${PROMO_TOOL}`,
    `② 随身版（手机竖屏）：${PROMO_MOBILE}`,
    `③ 技能版（装进 WorkBuddy，说「算一下诉讼费」）：${PROMO_SKILL}`,
    '',
    `—— ${PRODUCT_NAME} · 网页版 V${WEB_VERSION} · 技能内核 V${VERSION} · 作者：${AUTHOR}`,
    '测算结果仅供参考，不构成法律意见。',
  ].join('\n');
}

const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif";

/** 竖版推广海报（640 宽，canvas 直绘）：顶部色带 + 四条卖点 + 技能版/网页版双码 + 三个链接 + 落款 */
export async function composePromoPng(qrSkill: string, qrTool: string): Promise<string> {
  const W = 640, P = 40, M = W - P * 2;
  const H = 606 + PROMO_POINTS.length * 34;
  const load = async (src: string) => { const im = new Image(); im.src = src; await im.decode(); return im; };
  const [s, t] = await Promise.all([load(qrSkill), load(qrTool)]);
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d')!;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, W, H);

  /* 顶部紫蓝色带 */
  g.fillStyle = '#5b3df5';
  g.fillRect(0, 0, W, 150);
  g.fillStyle = '#fff';
  g.font = `800 32px ${FONT}`;
  g.fillText(PRODUCT_NAME, P, 66);
  g.font = `15px ${FONT}`;
  g.fillStyle = 'rgba(255,255,255,.9)';
  g.fillText(PROMO_TAGLINE, P, 98);
  g.font = `12px ${FONT}`;
  g.fillStyle = 'rgba(255,255,255,.78)';
  g.fillText('律师 / 法务 / 企业财务 的随身测算箱 · 个人自用免费', P, 124);

  /* 卖点 */
  let y = 190;
  for (const p of PROMO_POINTS) {
    g.fillStyle = '#5b3df5';
    g.beginPath();
    g.arc(P + 4, y - 4, 3, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#241b3a';
    g.font = `14px ${FONT}`;
    g.fillText(p, P + 16, y);
    y += 34;
  }

  /* 双码卡：技能版主推 + 网页版 */
  y += 16;
  const CW = (M - 14) / 2, CH = 250;
  const cards: [string, string, HTMLImageElement][] = [
    ['技能版 · 扫码下载', '装进 WorkBuddy，说「算一下」', s],
    ['网页版 · 扫码打开', '不装东西，微信里也能先看', t],
  ];
  cards.forEach(([title, sub, img], i) => {
    const x = P + i * (CW + 14);
    g.fillStyle = '#f4f1ff';
    g.beginPath();
    g.roundRect(x, y, CW, CH, 14);
    g.fill();
    g.drawImage(img, x + (CW - 176) / 2, y + 14, 176, 176);
    g.textAlign = 'center';
    g.fillStyle = '#241b3a';
    g.font = `700 14px ${FONT}`;
    g.fillText(title, x + CW / 2, y + 216);
    g.fillStyle = '#6b6380';
    g.font = `11px ${FONT}`;
    g.fillText(sub, x + CW / 2, y + 235);
  });
  g.textAlign = 'left';
  y += CH + 24;

  /* 三个落地链接 + 落款 */
  g.fillStyle = '#5c5470';
  g.font = `10.5px ${FONT}`;
  [['技能版', PROMO_SKILL], ['网页版', PROMO_TOOL], ['随身版', PROMO_MOBILE]].forEach(([k, u], i) => {
    g.fillText(`${k}：${u}`, P, y + i * 17);
  });
  y += 52;
  g.fillStyle = '#8b8499';
  g.fillText(`${PRODUCT_NAME} · 网页版 V${WEB_VERSION} · 技能内核 V${VERSION} · 作者：${AUTHOR}`, P, y);
  g.fillText('测算结果仅供参考，不构成法律意见。', P, y + 17);
  return cv.toDataURL('image/png');
}
