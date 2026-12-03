import { ProjectMeta, type ProjectMetaValue } from './ProjectMeta';

interface Props {
  value: ProjectMetaValue;
  onChange: (patch: ProjectMetaValue) => void;
  fallbackTitle: string;
}

/**
 * 项目档案折叠区。
 *
 * 为什么折叠、为什么放最后：它是**写报告用的元信息**（项目名称、时间、
 * 当事人、经办人），不是算这笔账的输入。放在页面最前面会把「计算参数」
 * 整个挤到屏幕以下，首屏看不到任何计算结果——用户反馈「看起来不像计算器」
 * 指的就是这个。挪到末尾并默认折叠，视线顺序回到「结果 → 参数」。
 */
export function MetaFold({ value, onChange, fallbackTitle }: Props) {
  const summary = value.title?.trim();
  return (
    <details className="meta-fold">
      <summary>
        <span className="meta-fold-title">项目档案</span>
        <span className="meta-fold-hint">
          {summary ? summary : '未填写 · 写入报告用（项目名称、时间、当事人、经办人）'}
        </span>
      </summary>
      <div className="meta-fold-body">
        {/* ProjectMeta 发的是增量 patch（如只带 {title}），必须与既有值合并——
            直接传 setMeta 会被 React 当整体替换，填时间即清空名称／当事人／经办人 */}
        <ProjectMeta value={value} onChange={onChange} fallbackTitle={fallbackTitle} />
      </div>
    </details>
  );
}
