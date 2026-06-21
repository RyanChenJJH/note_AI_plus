import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildOriginalDetails } from '../src/news/original/build-details.ts';

const URL = 'https://example.com/a';

// 阶段 13：原文块从 raw-HTML <details> 改为 Obsidian 原生可折叠 callout（> [!quote]- 原文）。
// 原因：围栏代码块会破坏 Obsidian 阅读模式下 raw-HTML <details> 的折叠；callout 对任意内容稳健折叠。

test('buildOriginalDetails: 成功态生成可折叠 callout（默认收拢）', () => {
  const block = buildOriginalDetails({ ok: true, markdown: '正文内容第一段。', title: 'T' }, URL);
  assert.ok(block.startsWith('> [!quote]- 原文'), '应以可折叠 quote callout 开头（- 表示默认收拢）');
  assert.match(block, /^> 来源：https:\/\/example\.com\/a$/m);
  assert.match(block, /^> 正文内容第一段。$/m);
});

test('buildOriginalDetails: callout 内每一行都带 > 前缀（空行为单独 >）', () => {
  const block = buildOriginalDetails({ ok: true, markdown: '第一段。\n\n第二段。', title: 'T' }, URL);
  for (const ln of block.split('\n')) {
    assert.ok(ln === '>' || ln.startsWith('> '), `每行应是 callout 行：${JSON.stringify(ln)}`);
  }
  assert.match(block, /^>$/m, '段间空行应为单独的 >');
});

test('buildOriginalDetails: 代码块整体在 callout 内（围栏与代码行均带 > 前缀）', () => {
  const md = '示例：\n\n```\nconst x = 1;\n```';
  const block = buildOriginalDetails({ ok: true, markdown: md, title: 'T' }, URL);
  assert.match(block, /^> ```$/m, '围栏行应带 > 前缀');
  assert.match(block, /^> const x = 1;$/m, '代码行应带 > 前缀');
});

test('buildOriginalDetails: 失败态生成可折叠 warning callout，含原因与原链接', () => {
  const block = buildOriginalDetails({ ok: false, reason: 'too-short' }, URL);
  assert.ok(block.startsWith('> [!warning]- 原文（获取失败）'), '失败态用可折叠 warning callout');
  assert.match(block, /too-short/);
  assert.match(block, /https:\/\/example\.com\/a/);
  for (const ln of block.split('\n')) {
    assert.ok(ln === '>' || ln.startsWith('> '), `每行应是 callout 行：${JSON.stringify(ln)}`);
  }
});

test('buildOriginalDetails: 不泄漏 1-3 级标题进日报大纲', () => {
  const block = buildOriginalDetails({ ok: true, markdown: '#### 已降级标题\n\n正文。', title: 'T' }, URL);
  assert.doesNotMatch(block, /^>\s*#{1,3}\s/m, '不应出现 1-3 级标题');
  assert.match(block, /^> #### 已降级标题$/m, '4 级降级标题应保留并带前缀');
});
