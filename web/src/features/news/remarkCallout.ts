// 阶段 13：把 Obsidian 可折叠 callout（> [!type]+/- 标题）渲染成可折叠 <details>/<summary>，
// 与 Obsidian 阅读模式行为一致。原文块（> [!quote]- 原文）即用此渲染：默认收拢、代码块在折叠容器内。
// 用 data.hName/hProperties 让 mdast-util-to-hast 直接产出 details/summary，复用既有
// details/summary 组件与 sanitize 白名单，无需引入额外依赖或 raw HTML。
import type { Blockquote, Paragraph, Root, Text } from 'mdast';
import { visit } from 'unist-util-visit';

/** [!type] 可带 + / - 折叠标记，标记后可跟标题文字。仅取首行匹配。 */
const CALLOUT_RE = /^\[!(\w+)\]([+-]?)\s*(.*)$/;

/** 为节点附加 mdast-util-to-hast 的渲染提示（不依赖 Data 类型增强是否可见）。 */
type WithHast<T> = T & { data?: { hName?: string; hProperties?: Record<string, unknown> } };

export function remarkCallout() {
  return (tree: Root): void => {
    visit(tree, 'blockquote', (node: Blockquote) => {
      transformCallout(node);
    });
  };
}

function transformCallout(bq: Blockquote): void {
  const first = bq.children[0];
  if (!first || first.type !== 'paragraph') return;
  const textNode = first.children[0] as Text | undefined;
  if (!textNode || textNode.type !== 'text') return;

  const value = textNode.value;
  const newlineAt = value.indexOf('\n');
  const firstLine = newlineAt === -1 ? value : value.slice(0, newlineAt);
  const match = CALLOUT_RE.exec(firstLine.trim());
  if (!match) return;

  const fold = match[2];
  const label = match[3].trim();

  // 去掉首段里的 marker 行：整段即 marker → 删段；同段还有后续文字 → 仅去首行，保留其余。
  if (newlineAt === -1) {
    bq.children.shift();
  } else {
    textNode.value = value.slice(newlineAt + 1);
  }

  const summary: Paragraph = {
    type: 'paragraph',
    children: label ? [{ type: 'text', value: label }] : [],
  };
  (summary as WithHast<Paragraph>).data = { hName: 'summary' };
  bq.children.unshift(summary);

  // `-` 默认收拢（无 open）；`+` 或无标记默认展开（open）。
  (bq as WithHast<Blockquote>).data = {
    hName: 'details',
    hProperties: fold === '-' ? {} : { open: true },
  };
}
