/**
 * 云服务公开配置 —— 取自 workbuddy_cloud_service 的 publicConfig。
 *
 * 这里只有前端可公开的字段：endpoint / oauthRelayBaseUrl / publishableKey。
 * publishableKey 只标识应用、本身不含权限，服务端按 Origin 精确校验；
 * 任何长期密钥、管理员凭证都不进前端、不进代码库。
 *
 * 完整站（legal-calculator-suite）与随身版（legal-calc-mobile）是两个独立应用、
 * 两套云环境，数据不互通。按构建变体 VITE_CLOUD_VARIANT 选择：
 *   - 默认 / 未指定 → 完整站（dev、单文件版、完整站构建都走这里）
 *   - 'mobile'     → 随身版（MOBILE=1 构建时由 vite.config.ts 注入）
 * 由 vite.config.ts 用 define 注入该常量，运行期不可改。
 * endpoint 一律来自 publicConfig，不写死测试域名、不用 window.location 猜。
 */
type CloudPublicConfig = {
  endpoint: string;
  oauthRelayBaseUrl: string;
  publishableKey: string;
};

const FULL_SITE: CloudPublicConfig = {
  endpoint: 'https://legal-calculator-suite.app.workbuddy.host',
  oauthRelayBaseUrl: 'https://www.workbuddy.cn/v2/as/genie-baas/oauth',
  publishableKey: 'wbpk_qPDnMvzwxMWwhinJvDe1wy_jVHjQ33bOthCoOJGiP6BlUImxniozeD2',
};

const MOBILE: CloudPublicConfig = {
  endpoint: 'https://legal-calc-mobile.app.workbuddy.host',
  oauthRelayBaseUrl: 'https://www.workbuddy.cn/v2/as/genie-baas/oauth',
  publishableKey: 'wbpk_nmfG2xH2OJJOdzSpVOcYza_AlhQrxksw2wsYnX43MWJ326i026diMyy',
};

const variant = String(import.meta.env.VITE_CLOUD_VARIANT ?? '');

export const CLOUD_CONFIG: CloudPublicConfig = variant === 'mobile' ? MOBILE : FULL_SITE;

/** 供调试/日志判断当前构建连的是哪套云环境（不含任何密钥） */
export const CLOUD_VARIANT = variant === 'mobile' ? 'mobile' : 'full';
