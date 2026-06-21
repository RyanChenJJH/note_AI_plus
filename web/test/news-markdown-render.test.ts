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

// 与 NewsMarkdownPreview 相同的插件链（含 remarkCallout）。阶段 13：断言升级为「结构断言」，
// 校验嵌套与默认收拢，杜绝「标签存在但嵌套错/不可折叠」的假绿（阶段 12 子串断言的隐患）。
function render(markdown: string): string {
  return renderToStaticMarkup(
    createElement(Markdown as unknown as (props: Record<string, unknown>) => unknown, {
      remarkPlugins: [remarkGfm, remarkCallout],
      rehypePlugins: [rehypeRaw, [rehypeSanitize, newsMarkdownSchema]],
      children: markdown,
    }),
  );
}

test('R4 结构: 参考链接 raw <details> — summary 为直接子节点、默认收拢、链接在 ul/li 内', () => {
  const html = render(
    '<details><summary>参考链接</summary>\n<ul><li><a href="https://ref.com/a">Ref A</a></li></ul>\n</details>',
  );
  assert.match(html, /<details\b(?![^>]*\bopen\b)[^>]*>\s*<summary[^>]*>参考链接<\/summary>/, 'summary 应是 details 直接子节点且默认收拢');
  assert.match(
    html,
    /<details[\s\S]*?<ul>[\s\S]*?<li>[\s\S]*?<a href="https:\/\/ref\.com\/a"[^>]*>Ref A<\/a>[\s\S]*?<\/ul>[\s\S]*?<\/details>/,
    '链接应位于 details 内的 ul/li 中（可点标题）',
  );
});

test('R5 结构: 资讯标题 ## [t](url) → <a> 嵌在 <h2> 内（点击直达原文）', () => {
  const html = render('## [标题A](https://example.com/a)');
  assert.match(html, /<h2[^>]*>\s*<a href="https:\/\/example\.com\/a"[^>]*>标题A<\/a>\s*<\/h2>/);
});

test('R6 结构: **背景**/**标签** → <strong>', () => {
  assert.match(render('**背景**: x'), /<strong>背景<\/strong>/);
  assert.match(render('**标签**: `#AI`'), /<strong>标签<\/strong>/);
});

test('集成: 同条目同时含 raw<details>参考链接 与 callout 原文 → 两者均折叠且默认收拢', () => {
  const md = [
    '## [标题A](https://example.com/a)',
    '',
    '<details><summary>参考链接</summary>',
    '<ul><li><a href="https://ref.com/a">Ref A</a></li></ul>',
    '</details>',
    '',
    '> [!quote]- 原文',
    '>',
    '> 来源：https://example.com/a',
    '>',
    '> 正文。',
    '',
    '**标签**: `#AI`',
  ].join('\n');
  const html = render(md);
  assert.match(html, /<summary[^>]*>参考链接<\/summary>/);
  assert.match(html, /<summary[^>]*>原文<\/summary>/);
  assert.doesNotMatch(html, /<details\b[^>]*\bopen\b/, '参考链接与原文都应默认收拢');
});

test('安全: <script> 被净化', () => {
  const html = render('<script>alert(1)</script>正文文本');
  assert.doesNotMatch(html, /<script/);
  assert.match(html, /正文文本/);
});

test('安全: on* 事件属性被剥离', () => {
  const html = render('<a href="https://x.com" onclick="evil()">x</a>');
  assert.doesNotMatch(html, /onclick/);
});

test('锚点 id 原样保留（供目录跳转，不加 user-content 前缀）', () => {
  const html = render('<a id="item-1"></a>');
  assert.match(html, /id="item-1"/);
  assert.doesNotMatch(html, /user-content-item-1/);
});
