import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeRaw from 'rehype-raw';
import rehypeSanitize from 'rehype-sanitize';
import { newsMarkdownSchema } from '../src/features/news/newsMarkdownSchema.ts';

// 用与 NewsMarkdownPreview 相同的插件链渲染，校验 R4/R5/R6 与净化、锚点。
function render(markdown: string): string {
  return renderToStaticMarkup(
    createElement(Markdown as unknown as (props: Record<string, unknown>) => unknown, {
      remarkPlugins: [remarkGfm],
      rehypePlugins: [rehypeRaw, [rehypeSanitize, newsMarkdownSchema]],
      children: markdown,
    }),
  );
}

test('R4: 参考链接 <details>/<a> 渲染为可点击链接（非乱码）', () => {
  const html = render(
    '<details><summary>参考链接</summary>\n<ul><li><a href="https://ref.com/a">Ref A</a></li></ul>\n</details>',
  );
  assert.match(html, /<details/);
  assert.match(html, /<summary>参考链接<\/summary>/);
  assert.match(html, /<a href="https:\/\/ref\.com\/a"[^>]*>Ref A<\/a>/);
});

test('R5: 资讯标题渲染为指向原文 URL 的链接', () => {
  const html = render('## [标题A](https://example.com/a)');
  assert.match(html, /<h2[^>]*>/);
  assert.match(html, /<a href="https:\/\/example\.com\/a">标题A<\/a>/);
});

test('R6: **背景**/**标签** 渲染为加粗', () => {
  assert.match(render('**背景**: x'), /<strong>背景<\/strong>/);
  assert.match(render('**标签**: `#AI`'), /<strong>标签<\/strong>/);
});

test('原文折叠块渲染为 details', () => {
  const html = render('<details><summary>原文</summary>\n\n正文内容。\n\n</details>');
  assert.match(html, /<summary>原文<\/summary>/);
  assert.match(html, /正文内容。/);
});

test('安全：<script> 被净化', () => {
  const html = render('<script>alert(1)</script>正文文本');
  assert.doesNotMatch(html, /<script/);
  assert.match(html, /正文文本/);
});

test('安全：on* 事件属性被剥离', () => {
  const html = render('<a href="https://x.com" onclick="evil()">x</a>');
  assert.doesNotMatch(html, /onclick/);
});

test('锚点 id 原样保留（不加 user-content 前缀，供目录跳转）', () => {
  const html = render('<a id="item-1"></a>');
  assert.match(html, /id="item-1"/);
  assert.doesNotMatch(html, /user-content-item-1/);
});
