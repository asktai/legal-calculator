/**
 * 教程页 —— H5 与 PC 共用，只讲「真正的怎么用」。
 * 2026-12-22 重写：删掉原五步理念式（为什么/怎么做/最容易错）与技能安装说明，
 * 改为两条手把手主线（财产案件走通全流程、离婚案件演示标的额双向同步）＋ 六个 tab 速查。
 */
import type { ReactNode } from 'react';
import { WEB_VERSION } from '../core/version';

/** 下载页主站：教程末尾一句话入口，指向技能版 */
const SKILL_SITE = 'https://legal-calc-skill.app.workbuddy.host/?sharecode=QMU2663FUP';

interface Step {
  n: number;
  t: string;
  body: ReactNode;
  note?: ReactNode;
}

/** 主线一：财产案件受理费，从找到计算器到把结果发出去 */
const FLOW_CIVIL: Step[] = [
  {
    n: 1,
    t: '找到计算器',
    body: (
      <>
        <p>底部点「算」，顶部搜索框输入 <b>受理费</b>，在结果里点<b>「财产案件受理费」</b>。</p>
        <p>不搜也行：往下分类树点<b>「诉讼费用」</b>展开，点同一个名字。</p>
      </>
    ),
  },
  {
    n: 2,
    t: '填案件标的额',
    body: (
      <>
        <p>页面最上面「案件标的额」卡片，在输入框里填一个数，比如 <b>100000</b>（元）。</p>
        <p>这个值<b>全站共用</b>：受理费、律师费、诉讼成本等页面会一起跟着变。</p>
        <p>卡片右上角有「收起 / 展开」——展开能看快捷金额、复制粘贴清除；收起只留标题和输入框，下次打开还是你上次的样子。</p>
      </>
    ),
    note: '一个案子只在这一处填标的额，别到别的页重复填。',
  },
  {
    n: 3,
    t: '点「开始测算」',
    body: (
      <>
        <p>参数填好后<b>必须点它才出结果</b>；只填不点，结果区不会动。</p>
        <p>改了任何一个数字，都要重新点一次「开始测算」。</p>
      </>
    ),
  },
  {
    n: 4,
    t: '读懂结果',
    body: (
      <>
        <p>最上面大数字是主结果；<b>「计算明细」</b>一行行列出怎么算的，费率和分段都在这。</p>
        <p><b>「法律依据」</b>默认收起，点开关展开看条文——收起不影响计算，也不影响报告里的依据。</p>
        <p>「实务提示」在最后，是容易踩坑的地方。</p>
      </>
    ),
  },
  {
    n: 5,
    t: '把结果发出去',
    body: (
      <>
        <p><b>快速分享</b>：结果下方「分享测算单」→「一键打包」调起系统分享；也可「复制文本」「分享图」「下载 PDF」「发送链接」「二维码卡」「打印」。</p>
        <p><b>正式报告</b>：点「加入报告」→ 底部切「报告」tab → 填标题、勾选项目 → 右侧「导出格式」可多选 → 点「导出所选（N）」。</p>
        <p>想直接粘到飞书 / 钉钉 / Notion，点「复制 Markdown」最快。</p>
      </>
    ),
    note: (
      <>
        导出格式共 7 种：Markdown、Word、Excel、HTML、PDF、图片、纯文本。每种导出后下方会给出校验结论。
      </>
    ),
  },
];

/** 主线二：离婚案件，演示「涉及财产争议金额」与顶部标的额双向同步 */
const FLOW_DIVORCE: Step[] = [
  {
    n: 1,
    t: '进「非财产案件受理费」',
    body: <p>底部点「算」→ 搜索框输入 <b>非财产</b> → 点<b>「非财产案件受理费」</b>。</p>,
  },
  {
    n: 2,
    t: '选案件类型',
    body: <p>表单里「案件类型」选<b>「离婚」</b>（或「人格权」），下面才出现「涉及财产争议金额」。</p>,
  },
  {
    n: 3,
    t: '填金额，看顶部跟着变',
    body: (
      <>
        <p>在「涉及财产争议金额」填 <b>50</b> → 页面顶部「案件标的额」立刻也变成 50。</p>
        <p>反过来也成立：改顶部标的额 → 本页这个字段跟着变；其他共用页（受理费、律师费等）也一起变。</p>
      </>
    ),
    note: '这两处是同一个数，别当成两个字段分别填。这类案子的「涉及财产争议金额」就是案件标的额。',
  },
];

/** 六个 tab 的用途速查 */
const TABS = [
  {
    name: '算',
    desc: (
      <>
        搜索框 + 7 大类分类树，45 个计算器都从这进；计算器详情页也归在这个 tab。首页还有「报告中心」入口。
      </>
    ),
  },
  {
    name: '报告',
    desc: (
      <>
        把算过的项目攒成一份测算单：勾选、改参数、调顺序、写结论备注，再导出 7 种格式。
        报告<b>只存在本机浏览器</b>，不登录也能用；换设备不会自动带过去，要留底就导出文件。
      </>
    ),
  },
  {
    name: '问AI',
    desc: (
      <>
        用大白话说情况，比如「对方欠我 10 万两年没还，利息怎么算」，AI 帮你选计算器、把参数填好。
        能 📷 拍照、🖼 传图片或文件、拖拽、粘贴截图、🎤 语音。它给的是<b>计划卡片</b>，点一下跳到计算器，
        数字仍由计算器算，不是 AI 直接报数。
      </>
    ),
  },
  {
    name: '查',
    desc: <>45 个计算器的索引，搜索 + 分类筛选，点条目进详情页深算。</>,
  },
  {
    name: '导航',
    desc: <>24 个常用法律站点，按场景（立案、执行等）和分组筛选，也能搜站点名。外链在新窗口打开。</>,
  },
  {
    name: '更多',
    desc: <>教程（本页）、关于（版本号、二维码下载）。</>,
  },
];

function Steps({ items }: { items: Step[] }) {
  return (
    <div className="tc-steps">
      {items.map((s) => (
        <div className="tc-step" key={s.n}>
          <div className="tc-step-no">{s.n}</div>
          <div className="tc-step-body">
            <b>{s.n}、{s.t}</b>
            {s.body}
            {s.note && <p className="tc-step-note">{s.note}</p>}
          </div>
        </div>
      ))}
    </div>
  );
}

export function DesktopTeach() {
  return (
    <div className="pc-page pc-teach">
      <div className="pc-page-head">
        <h2>教程</h2>
        <span>照着做一遍，从零算到发出去</span>
      </div>
      <div className="pc-panel">
        <p className="pc-hint">
          这一页只讲操作。两个真实例子走通全流程：<b>财产案件受理费</b>看从选计算器到导出，
          <b>离婚案件</b>看金额怎么自动同步。
        </p>

        <h3 className="pc-subhead">主线一 · 财产案件受理费：从找到发</h3>
        <Steps items={FLOW_CIVIL} />

        <h3 className="pc-subhead">主线二 · 离婚案件：金额自动同步</h3>
        <Steps items={FLOW_DIVORCE} />

        <h3 className="pc-subhead">六个 tab 各能干嘛</h3>
        <div className="tc-tabs">
          {TABS.map((t) => (
            <div className="tc-tab" key={t.name}>
              <div className="tc-tab-name">{t.name}</div>
              <div className="tc-tab-desc">{t.desc}</div>
            </div>
          ))}
        </div>

        <h3 className="pc-subhead">想在 WorkBuddy 里说一句话直接调？</h3>
        <p className="pc-hint">
          去下载页装技能版，之后说「算一下诉讼费」「帮我算个利息」就能接上。
          网页版本身不用装，扫码或收藏链接就能用。
        </p>
        <p className="tc-cta">
          <a href={SKILL_SITE} target="_blank" rel="noopener noreferrer">前往下载页 →</a>
        </p>

        <p className="pc-disclaimer">测算结果仅供参考，不构成法律意见。v{WEB_VERSION}</p>
      </div>
    </div>
  );
}
