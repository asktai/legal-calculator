/**
 * PC 版「教程」页 —— 随身版 teach tab 的内容宽屏化，文案一字不改。
 * 这一页讲「怎么用、怎么装」，不讲判据。
 */
import { WEB_VERSION } from '../core/version';

const STEPS = [
  {
    n: '一', t: '选一个计算器',
    why: '45 个计算器按 7 大类排好，先确认要算的是哪一类——选错了，填再多数也白搭。',
    how: '去「算」tab 点分类展开，或去「查」tab 搜「受理费 / 利息 / 工伤」直接点开。',
    bad: '搜不到就去翻计算器名字——名字跟口语不一样（「财产案件受理费」不是「诉讼费」）。',
  },
  {
    n: '二', t: '填案件标的额',
    why: '很多计算器只有一个入口：标的额。它填对，后面自动算；填错，全错。',
    how: '在最上面的「案件标的额」填一个数，全站共享——受理费、律师费、保全费都会自动跟着变。',
    bad: '把逐项费用（律师费、保全费）也填进标的额——那是算出来的，不是输入的。',
  },
  {
    n: '三', t: '改细项（有的话）',
    why: '有些计算器有可手填的细项，比如律师费、保全保险费——填了就按你的数，不填按标准。',
    how: '看结果表里的「细项」一列，能改的就点开改，改完数字会双向同步回对应计算器。',
    bad: '以为不填就是零——不填是按标准算，不是不算。',
  },
  {
    n: '四', t: '看结果和依据',
    why: '每个结果下面都有分步明细 + 法律依据，这是跟「拍脑袋」的区别。',
    how: '结果页往下拉，看「分步明细」每一行怎么算的；再看「法律依据」是哪一条。',
    bad: '只看总数不看明细——总数对了但明细用错了费率，换个标的额就露馅。',
  },
  {
    n: '五', t: '加报告，导出',
    why: '把几个计算项凑成一份能发出去的测算单，比截图零散数字体面。',
    how: '结果下点「加入报告」→ 右上角「我的报告」→ 勾选格式导出（Markdown / Word / Excel / HTML / PDF / PNG）。',
    bad: '只截图发结果——对方不知道口径，也复制不走。',
  },
];

export function DesktopTeach() {
  return (
    <div className="pc-page pc-teach">
      <div className="pc-page-head">
        <h2>教程</h2>
        <span>怎么用，怎么装</span>
      </div>
      <div className="pc-panel">
        <p className="pc-hint">
          这一页讲<b>怎么用</b>，不讲判据。不知道从哪下手，按下面五步走一遍就行。
        </p>

        <h3 className="pc-subhead">五步入门</h3>
        <div className="pc-teach-grid">
          {STEPS.map((st) => (
            <div className="pc-teach-step" key={st.n}>
              <div className="pc-teach-no">{st.n}</div>
              <div className="pc-teach-tx">
                <b>{st.n}、{st.t}</b>
                <p><i>为什么要有这步</i>{st.why}</p>
                <p><i>怎么做</i>{st.how}</p>
                <p className="ml-teach-bad"><i>最容易错</i>{st.bad}</p>
              </div>
            </div>
          ))}
        </div>

        <h3 className="pc-subhead">装法三步</h3>
        <div className="pc-teach-install">
          <div><b>1</b><span><b>.skill 版</b>：拖进 WorkBuddy 窗口，或放进技能目录。</span></div>
          <div><b>2</b><span><b>zip 版</b>：解压得 <code>legal-calculator-suite</code> 文件夹，WorkBuddy 里「本地导入」。</span></div>
          <div><b>3</b><span>装完说一句「算一下诉讼费」或「帮我算个利息」，它就会接上。</span></div>
        </div>

        <h3 className="pc-subhead">在微信里？先切浏览器</h3>
        <p className="pc-hint">
          微信内置浏览器不允许直接下载 <code>.skill</code> / <code>.zip</code>。点右上角「⋯」→「在浏览器打开」，同一页再点下载按钮就行。
        </p>

        <p className="pc-disclaimer">测算结果仅供参考，不构成法律意见。v{WEB_VERSION}</p>
      </div>
    </div>
  );
}
