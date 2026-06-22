// 阶段 12：资讯预览的 HTML 净化白名单。
// Horizon 摘要内含 <details>/<summary>/<a> 等原始 HTML，原文正文来自外部站点 → 必须净化。
// 在 rehype-sanitize 默认白名单上，仅放行折叠所需标签与锚点/标题 id，其余（script/style/事件属性）一律拦截。
import { defaultSchema } from 'rehype-sanitize';

type SanitizeSchema = typeof defaultSchema;

const baseAttributes = defaultSchema.attributes ?? {};

export const newsMarkdownSchema: SanitizeSchema = {
  ...defaultSchema,
  // 关闭 id/name 的 user-content- 前缀，保持 <a id="item-N"> 锚点原值（供目录跳转）。
  clobber: [],
  tagNames: [...(defaultSchema.tagNames ?? []), 'details', 'summary'],
  attributes: {
    ...baseAttributes,
    '*': [...(baseAttributes['*'] ?? []), 'id'],
    a: [...(baseAttributes.a ?? []), 'id', 'target', 'rel'],
    details: ['open'],
  },
};
