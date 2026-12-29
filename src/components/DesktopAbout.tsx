/**
 * PC 版「关于」页 —— 移动端 about tab 的内容宽屏化，文案一字不改。
 * 声明 + 分享本作品（3.9.0 起换成 AboutShare：1:1 复刻知薇技能精灵关于页「分享本技能」横卡结构）。
 */
import { ALL_CALCULATORS } from '../core/calculators';
import { PRODUCT_NAME, VERSION, WEB_VERSION, AUTHOR, LICENSE } from '../core/version';
import { AboutShare } from './AboutShare';

export function DesktopAbout() {
  return (
    <div className="pc-page pc-about">
      <div className="pc-page-head">
        <h2>关于</h2>
        <span>把「算不清」变成「当场算准」</span>
      </div>
      <div className="pc-panel">
        <div className="pc-about-head">
          <span className="promo-seal">法</span>
          <div>
            <b>{PRODUCT_NAME}</b>
            <span>把「算不清」变成「当场算准」</span>
          </div>
        </div>
        <p className="pc-about-meta">
          {ALL_CALCULATORS.length} 个计算器 · 7 大类 · 网页版 V{WEB_VERSION} 基于 技能内核 V{VERSION} · 版本号各自独立 · 本地计算不上传
        </p>

        <h3 className="pc-subhead">声明</h3>
        <div className="promo-claim">
          <p><b>给的是测算，不是替你做判断。</b>工具帮你按法定口径把数字算清、把依据列明；但结果能不能直接用、适用范围对不对，还得你结合案情拍板。</p>
          <p><b>测算结果仅供参考，不构成法律意见。</b>法律法规与收费标准可能修订，正式使用前请核对现行有效文本。</p>
          <p><b>本地计算，案件数据不上传。</b>计算全部在本机完成，不收集、不存储你的输入内容。</p>
          <p><b>许可：</b>个人使用免费；商业使用须取得书面授权。</p>
        </div>

        {/* 主次位序：分享（含下载双码、WorkBuddy 邀请） → 更多作品 */}
        <h3 className="pc-subhead">分享本作品</h3>
        <AboutShare />

        <h3 className="pc-subhead">更多作品</h3>
        <div className="promo-panel about-more-works">
          <p className="pc-hint">更多作品整理中，链接确定后补充。</p>
        </div>

        <div className="promo-foot">
          {PRODUCT_NAME} · 网页版 V{WEB_VERSION} 基于 技能内核 V{VERSION} · 网页版版本号与技能版版本号各自独立
          <br />
          作者：{AUTHOR} ｜ 许可：{LICENSE}
        </div>
      </div>
    </div>
  );
}
