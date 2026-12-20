/**
 * 云服务公开配置 —— 取自 workbuddy_cloud_service 的 publicConfig。
 *
 * 这里只有前端可公开的字段：endpoint / oauthRelayBaseUrl / publishableKey。
 * publishableKey 只标识应用、本身不含权限，服务端按 Origin 精确校验；
 * 任何长期密钥、管理员凭证都不进前端、不进代码库。
 *
 * 2026-12-21 起不再分随身版：法律计算器大全以适配 H5 为主，所有入口
 * （主站 / 单文件版 / 移动端）统一连同一套云环境，报告按同一账号互通。
 * 原先随身版独立云环境（legal-calc-mobile）已随应用下线废弃，其历史报告不可再读。
 * endpoint 一律来自 publicConfig，不写死测试域名、不用 window.location 猜。
 */
type CloudPublicConfig = {
  endpoint: string;
  oauthRelayBaseUrl: string;
  publishableKey: string;
};

export const CLOUD_CONFIG: CloudPublicConfig = {
  endpoint: 'https://legal-calculator-suite.app.workbuddy.host',
  oauthRelayBaseUrl: 'https://www.workbuddy.cn/v2/as/genie-baas/oauth',
  publishableKey: 'wbpk_qPDnMvzwxMWwhinJvDe1wy_jVHjQ33bOthCoOJGiP6BlUImxniozeD2',
};

/** 供调试/日志判断当前云环境（不含任何密钥）；口径统一后恒为 full */
export const CLOUD_VARIANT = 'full';
