/**
 * 分享本技能（推广位）：一句话卖点 + 三个落地链接 + 按范围出分享图、二维码卡。
 * 学知薇工坊：先选分享范围（技能版 / 网页版 / 随身版），链接、二维码、海报跟着变。
 * 只在本机拼文案与画图，不上传；三个链接都是公开入口，写死在下面这一处。
 */
import { PRODUCT_NAME, VERSION, WEB_VERSION, AUTHOR } from './version';
import type { ShareFigureData, QrCardData } from './shareKit';

/** 技能包下载落地页（主推） */
export const PROMO_SKILL = 'https://legal-calc-skill.app.workbuddy.host/?sharecode=QMU2663FUP';
/** 工具网页版（不装也能用） */
export const PROMO_TOOL = 'https://legal-calculator-suite.app.workbuddy.host/?sharecode=H7T3ASDJM6';
/** 随身版（手机竖屏） */
export const PROMO_MOBILE = 'https://legal-calc-mobile.app.workbuddy.host/';

export type PromoScope = 'skill' | 'tool' | 'mobile';

export const PROMO_SCOPES: { id: PromoScope; label: string; short: string; url: string; how: string }[] = [
  { id: 'skill', label: '技能版', short: '装进 WorkBuddy，说「算一下诉讼费」', url: PROMO_SKILL, how: '装进 WorkBuddy，说「算一下诉讼费」' },
  { id: 'tool', label: '网页版', short: '打开就能用，不装东西', url: PROMO_TOOL, how: '打开就能用，不装东西，微信里也能先看' },
  { id: 'mobile', label: '随身版', short: '手机竖屏，像 App 一样用', url: PROMO_MOBILE, how: '手机竖屏，像 App 一样用' },
];

export function promoScope(id: PromoScope) {
  return PROMO_SCOPES.find((s) => s.id === id) ?? PROMO_SCOPES[0];
}

export const PROMO_TAGLINE = '把「算不清」变成「当场算准」';

/** 一句话卖点（短行，文案与海报共用） */
export const PROMO_POINTS = [
  '45 个计算器 · 7 大类，诉讼到劳动一站覆盖',
  '诉讼费 / 保全费 / 律师费 / 利息 / 工伤 / 税费',
  '输入参数当场出结果，带分步明细与法律依据',
  '本地计算不上传，测算单可导出 Word / Excel / PDF',
];

const PROMO_SIGN = `${PRODUCT_NAME} · 网页版 V${WEB_VERSION} · 技能内核 V${VERSION} · 作者：${AUTHOR}`;
export const PROMO_DISCLAIMER = '测算结果仅供参考，不构成法律意见；个人自用免费。';

/** 推广文案：三个链接都在，当前范围排第一并标「主推」 */
export function promoText(scope: PromoScope = 'skill'): string {
  const cur = promoScope(scope);
  const ordered = [cur, ...PROMO_SCOPES.filter((s) => s.id !== scope)];
  const marks = ['①', '②', '③'];
  return [
    `【${PRODUCT_NAME}】${PROMO_TAGLINE}`,
    ...PROMO_POINTS.map((p) => `· ${p}`),
    '',
    `三种打开方式，个人自用免费（本次主推：${cur.label}）：`,
    ...ordered.map((s, i) => `${marks[i]} ${s.label}（${s.short}）：${s.url}`),
    '',
    `—— ${PROMO_SIGN}`,
    PROMO_DISCLAIMER,
  ].join('\n');
}

/** 推广分享图数据（四种规格共用同一套内容，按规格重排） */
export function promoFigure(scope: PromoScope, qr: string): ShareFigureData {
  const cur = promoScope(scope);
  return {
    banner: '分享本技能 · 推荐给同行',
    title: '把「算不清」\n变成「当场算准」',
    subtitle: '律师 / 法务 / 企业财务的随身测算箱 · 个人自用免费',
    points: PROMO_POINTS,
    qr,
    qrTitle: `扫码打开「${cur.label}」`,
    qrSub: cur.short,
    links: PROMO_SCOPES.map((s) => `${s.id === scope ? '▸ ' : ''}${s.label}：${s.url}`),
    footer: PROMO_SIGN,
    disclaimer: PROMO_DISCLAIMER,
  };
}

/** 推广二维码卡数据（一码一卡，标题 / 码 / 域名 / 署名都在卡上） */
export function promoQrCard(scope: PromoScope, qr: string): QrCardData {
  const cur = promoScope(scope);
  return {
    heading: `${cur.label} · 扫码打开`,
    sub: cur.how,
    url: cur.url,
    qr,
    footer: PROMO_SIGN,
    disclaimer: PROMO_DISCLAIMER,
  };
}
