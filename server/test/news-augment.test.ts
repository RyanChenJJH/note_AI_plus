import { test } from 'node:test';
import assert from 'node:assert/strict';
import { augmentSummaryMarkdown, type OriginalFetcher } from '../src/news/original/augment.ts';

const FIXTURE = `<a id="item-1"></a>
## [标题A](https://example.com/a) ⭐️ 9.0/10

摘要A。

**背景**: 背景A。

<details><summary>参考链接</summary>
<ul>
<li><a href="https://ref.com/a">Ref A</a></li>
</ul>
</details>

**标签**: \`#AI\`

---

<a id="item-2"></a>
## [标题B](https://example.com/b) ⭐️ 5.0/10

摘要B。

**背景**: 背景B。

<details><summary>参考链接</summary>
<ul>
<li><a href="https://ref.com/b">Ref B</a></li>
</ul>
</details>

**标签**: \`#B\`

---
`;

const OPTS = { concurrency: 3, timeoutMs: 12000, maxChars: 0, minChars: 10 };

const okFetcher: OriginalFetcher = async (url) => ({ ok: true, markdown: `ORIG[${url}]`, title: 't' });

test('augmentSummaryMarkdown: 为每条注入原文块，计数正确', async () => {
  const res = await augmentSummaryMarkdown(FIXTURE, { ...OPTS, fetcher: okFetcher });
  assert.equal(res.total, 2);
  assert.equal(res.fetched, 2);
  assert.equal(res.failed, 0);
  assert.equal((res.markdown.match(/<summary>原文<\/summary>/g) ?? []).length, 2);
  assert.match(res.markdown, /ORIG\[https:\/\/example\.com\/a\]/);
});

test('augmentSummaryMarkdown: 原文落在参考链接之后、标签之前', async () => {
  const res = await augmentSummaryMarkdown(FIXTURE, { ...OPTS, fetcher: okFetcher });
  // 取第一条范围内的相对顺序
  const item1 = res.markdown.slice(0, res.markdown.indexOf('<a id="item-2"'));
  const idxRef = item1.indexOf('参考链接');
  const idxOrig = item1.indexOf('<summary>原文</summary>');
  const idxTags = item1.indexOf('**标签**');
  assert.ok(idxRef >= 0 && idxOrig >= 0 && idxTags >= 0);
  assert.ok(idxRef < idxOrig, '原文应在参考链接之后');
  assert.ok(idxOrig < idxTags, '原文应在标签之前');
});

test('augmentSummaryMarkdown: 其余正文逐字保留', async () => {
  const res = await augmentSummaryMarkdown(FIXTURE, { ...OPTS, fetcher: okFetcher });
  assert.match(res.markdown, /摘要A。/);
  assert.match(res.markdown, /\*\*背景\*\*: 背景A。/);
  assert.match(res.markdown, /<li><a href="https:\/\/ref\.com\/a">Ref A<\/a><\/li>/);
});

test('augmentSummaryMarkdown: 抓取失败 → 占位块 + failed 计数', async () => {
  const partial: OriginalFetcher = async (url) =>
    url.endsWith('/b') ? { ok: false, reason: 'too-short' } : { ok: true, markdown: 'ORIG', title: 't' };
  const res = await augmentSummaryMarkdown(FIXTURE, { ...OPTS, fetcher: partial });
  assert.equal(res.fetched, 1);
  assert.equal(res.failed, 1);
  assert.match(res.markdown, /<summary>原文（获取失败）<\/summary>/);
});

test('augmentSummaryMarkdown: 已取消的 signal → 不抓取，原文不变', async () => {
  let called = false;
  const spy: OriginalFetcher = async () => {
    called = true;
    return { ok: true, markdown: 'x', title: 't' };
  };
  const res = await augmentSummaryMarkdown(FIXTURE, { ...OPTS, fetcher: spy, signal: AbortSignal.abort() });
  assert.equal(called, false);
  assert.equal(res.markdown, FIXTURE);
  assert.equal(res.fetched, 0);
});

test('augmentSummaryMarkdown: onProgress 回调按完成数推进', async () => {
  const seen: number[] = [];
  await augmentSummaryMarkdown(FIXTURE, { ...OPTS, fetcher: okFetcher, onProgress: (done) => seen.push(done) });
  assert.deepEqual(seen.sort((a, b) => a - b), [1, 2]);
});
