import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildOriginalDetails } from '../src/news/original/build-details.ts';

const URL = 'https://example.com/a';

test('buildOriginalDetails: 成功态生成可折叠原文块', () => {
  const block = buildOriginalDetails({ ok: true, markdown: '正文内容第一段。', title: 'T' }, URL);
  assert.ok(block.startsWith('<details>'));
  assert.match(block, /<summary>原文<\/summary>/);
  assert.match(block, /正文内容第一段。/);
  assert.match(block, /https:\/\/example\.com\/a/);
});

test('buildOriginalDetails: Obsidian 折叠所需空行（summary 后 / details 前）', () => {
  const block = buildOriginalDetails({ ok: true, markdown: '正文。', title: 'T' }, URL);
  assert.match(block, /<summary>原文<\/summary>\n\n/); // summary 后必须空行
  assert.match(block, /\n\n<\/details>/); // </details> 前必须空行
});

test('buildOriginalDetails: 失败态生成占位块，含原因与原链接', () => {
  const block = buildOriginalDetails({ ok: false, reason: 'too-short' }, URL);
  assert.match(block, /<summary>原文（获取失败）<\/summary>/);
  assert.match(block, /too-short/);
  assert.match(block, /https:\/\/example\.com\/a/);
});

test('buildOriginalDetails: 不引入 1-3 级标题（不污染大纲）', () => {
  const block = buildOriginalDetails({ ok: true, markdown: '#### 已降级标题\n\n正文。', title: 'T' }, URL);
  assert.doesNotMatch(block, /^#{1,3}\s/m);
});
