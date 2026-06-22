import type { CSSProperties } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import Markdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';

// 公众号内联样式主题（确定性、可粘贴；颜色用微信常见绿/灰）。
const S = {
  section: 'font-size:15px;line-height:1.75;color:#3f3f3f;',
  h1: 'font-size:22px;font-weight:700;margin:24px 0 16px;color:#222;',
  h2: 'font-size:19px;font-weight:700;margin:22px 0 14px;padding-left:10px;border-left:4px solid #07c160;color:#222;',
  h3: 'font-size:17px;font-weight:700;margin:18px 0 12px;color:#222;',
  p: 'margin:16px 0;',
  strong: 'font-weight:700;color:#07c160;',
  ul: 'padding-left:1.2em;margin:12px 0;',
  ol: 'padding-left:1.2em;margin:12px 0;',
  li: 'margin:6px 0;',
  blockquote: 'margin:16px 0;padding:10px 14px;border-left:3px solid #ddd;background:#f7f7f7;color:#666;',
  a: 'color:#576b95;word-break:break-all;',
  hr: 'border:none;border-top:1px solid #eee;margin:22px 0;',
  code: 'background:#f0f0f0;border-radius:3px;padding:2px 4px;font-family:monospace;font-size:14px;',
  pre: 'background:#f6f8fa;border-radius:6px;padding:12px;overflow-x:auto;font-size:13px;',
};

function omitNode<T extends { node?: unknown }>(props: T): Omit<T, 'node'> {
  const { node, ...rest } = props;
  void node;
  return rest;
}

const components: Components = {
  h1: (p) => <h1 {...omitNode(p)} style={cssToObj(S.h1)} />,
  h2: (p) => <h2 {...omitNode(p)} style={cssToObj(S.h2)} />,
  h3: (p) => <h3 {...omitNode(p)} style={cssToObj(S.h3)} />,
  p: (p) => <p {...omitNode(p)} style={cssToObj(S.p)} />,
  strong: (p) => <strong {...omitNode(p)} style={cssToObj(S.strong)} />,
  ul: (p) => <ul {...omitNode(p)} style={cssToObj(S.ul)} />,
  ol: (p) => <ol {...omitNode(p)} style={cssToObj(S.ol)} />,
  li: (p) => <li {...omitNode(p)} style={cssToObj(S.li)} />,
  blockquote: (p) => <blockquote {...omitNode(p)} style={cssToObj(S.blockquote)} />,
  a: (p) => <a {...omitNode(p)} target="_blank" rel="noopener noreferrer" style={cssToObj(S.a)} />,
  hr: (p) => <hr {...omitNode(p)} style={cssToObj(S.hr)} />,
  code: (p) => <code {...omitNode(p)} style={cssToObj(S.code)} />,
  pre: (p) => <pre {...omitNode(p)} style={cssToObj(S.pre)} />,
};

/** 把 "a:b;c:d;" 形式 cssText 转成 React style 对象（renderToStaticMarkup 会还原成内联 style 字符串）。 */
function cssToObj(css: string): CSSProperties {
  const o: Record<string, string> = {};
  for (const decl of css.split(';')) {
    const i = decl.indexOf(':');
    if (i === -1) continue;
    const k = decl.slice(0, i).trim().replace(/-([a-z])/g, (_, c) => c.toUpperCase());
    o[k] = decl.slice(i + 1).trim();
  }
  return o as CSSProperties;
}

/** Markdown → 公众号可粘贴 HTML 片段（内联样式；不启用 rehype-raw → 原始 HTML 视作文本）。 */
export function renderWechatHtml(markdown: string): string {
  const inner = renderToStaticMarkup(
    <Markdown remarkPlugins={[remarkGfm]} components={components}>{markdown}</Markdown>,
  );
  return `<section style="${S.section}">${inner}</section>`;
}

/** 包成可独立打开/保存的 .html 文档。 */
export function wrapWechatDocument(htmlFragment: string): string {
  return `<!doctype html>\n<html lang="zh"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>公众号推文排版稿</title></head>\n<body style="margin:0;padding:16px;background:#fff;">\n${htmlFragment}\n</body></html>\n`;
}
