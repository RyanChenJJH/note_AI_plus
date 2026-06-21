import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeRaw from 'rehype-raw';
import rehypeSanitize from 'rehype-sanitize';
import { newsMarkdownSchema } from '../src/features/news/newsMarkdownSchema.ts';
import { remarkCallout } from '../src/features/news/remarkCallout.ts';

// 阶段 13：原文改用 Obsidian 可折叠 callout（> [!quote]- 原文）；web 用 remarkCallout 把它
// 渲染成可折叠 <details>，与 Obsidian 行为一致（默认收拢、代码块在折叠容器内）。
function render(markdown: string): string {
  return renderToStaticMarkup(
    createElement(Markdown as unknown as (props: Record<string, unknown>) => unknown, {
      remarkPlugins: [remarkGfm, remarkCallout],
      rehypePlugins: [rehypeRaw, [rehypeSanitize, newsMarkdownSchema]],
      children: markdown,
    }),
  );
}

const ORIGINAL = [
  '> [!quote]- 原文',
  '>',
  '> 来源：https://x.com/a',
  '>',
  '> 正文段落。',
  '>',
  '> ```',
  '> const x = 1;',
  '> ```',
].join('\n');

test('callout: 可折叠 quote → <details>（默认收拢，summary 为直接子节点）', () => {
  const html = render(ORIGINAL);
  assert.match(html, /<details\b/, '应渲染为 details');
  assert.doesNotMatch(html, /<details\b[^>]*\bopen\b/, '默认收拢：不应有 open 属性');
  assert.match(html, /<details\b[^>]*>\s*<summary\b[^>]*>原文<\/summary>/, 'summary 应为 details 的直接子节点');
});

test('callout: 原文正文与代码块在 details 折叠容器内', () => {
  const html = render(ORIGINAL);
  const inner = html.slice(html.indexOf('<details'), html.indexOf('</details>'));
  assert.match(inner, /来源：/);
  assert.match(inner, /正文段落。/);
  assert.match(inner, /const x = 1;/, '代码块应在 details 内');
  assert.match(inner, /<pre/, '应有 pre 代码块');
});

test('callout: [!type]+ → <details open>（默认展开）', () => {
  const html = render('> [!note]+ 展开标题\n>\n> body text');
  assert.match(html, /<details\b[^>]*\bopen\b/, '+ 应默认展开');
  assert.match(html, /<summary[^>]*>展开标题<\/summary>/);
});

test('callout: 失败态 warning → 可折叠 details，标题为「原文（获取失败）」', () => {
  const html = render('> [!warning]- 原文（获取失败）\n>\n> 未能自动获取原文（too-short）。');
  assert.match(html, /<details\b/);
  assert.match(html, /<summary[^>]*>原文（获取失败）<\/summary>/);
});

test('callout: 普通 blockquote 不受影响（仍是 blockquote）', () => {
  const html = render('> 普通引用，不是 callout');
  assert.match(html, /<blockquote/);
  assert.doesNotMatch(html, /<details/);
});
