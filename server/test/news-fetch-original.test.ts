import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fetchOriginal, type ArticleExtractor } from '../src/news/original/fetch-original.ts';

const BASE = { timeoutMs: 12000, maxChars: 0, minChars: 50 };

function extractorReturning(content: string | null, title = 'T'): ArticleExtractor {
  return async () => (content === null ? null : { content, title });
}

test('fetchOriginal: 成功提取 → 返回 markdown，HTML 转 Markdown', async () => {
  const html = '<p>Hello world, this is a sufficiently long article body for the test.</p>';
  const res = await fetchOriginal('https://example.com/a', { ...BASE, extractor: extractorReturning(html) });
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.match(res.markdown, /Hello world/);
    assert.equal(res.title, 'T');
  }
});

test('fetchOriginal: 正文标题降级到 #### 起，不污染日报大纲', async () => {
  const html = '<h1>Big</h1><h2>Sub</h2><p>body text that is long enough to pass the minimum length check here.</p>';
  const res = await fetchOriginal('https://example.com/a', { ...BASE, extractor: extractorReturning(html) });
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.match(res.markdown, /#### Big/);
    assert.match(res.markdown, /##### Sub/);
    assert.doesNotMatch(res.markdown, /^# Big/m); // 不再是一级标题
  }
});

test('fetchOriginal: 正文过短 → ok:false reason=too-short', async () => {
  const res = await fetchOriginal('https://example.com/a', { ...BASE, minChars: 200, extractor: extractorReturning('<p>tiny</p>') });
  assert.equal(res.ok, false);
  if (!res.ok) assert.equal(res.reason, 'too-short');
});

test('fetchOriginal: 提取器返回 null → ok:false reason=extract-empty', async () => {
  const res = await fetchOriginal('https://example.com/a', { ...BASE, extractor: extractorReturning(null) });
  assert.equal(res.ok, false);
  if (!res.ok) assert.equal(res.reason, 'extract-empty');
});

test('fetchOriginal: 非 http(s) 协议被拒绝，且不调用提取器 (SSRF)', async () => {
  let called = false;
  const spy: ArticleExtractor = async () => {
    called = true;
    return { content: '<p>x</p>', title: 't' };
  };
  const res = await fetchOriginal('ftp://example.com/a', { ...BASE, extractor: spy });
  assert.equal(res.ok, false);
  if (!res.ok) assert.equal(res.reason, 'unsupported-protocol');
  assert.equal(called, false);
});

test('fetchOriginal: 环回/内网地址被拒绝 (SSRF)', async () => {
  let called = false;
  const spy: ArticleExtractor = async () => {
    called = true;
    return { content: '<p>x</p>', title: 't' };
  };
  for (const url of ['http://127.0.0.1/x', 'http://localhost:1200/api', 'http://192.168.1.10/p', 'http://10.0.0.5/p']) {
    const res = await fetchOriginal(url, { ...BASE, extractor: spy });
    assert.equal(res.ok, false, url);
    if (!res.ok) assert.equal(res.reason, 'blocked-host', url);
  }
  assert.equal(called, false);
});

test('fetchOriginal: maxChars>0 时截断并标注；maxChars=0 不截断', async () => {
  const long = '<p>' + 'A'.repeat(5000) + '</p>';
  const truncated = await fetchOriginal('https://example.com/a', { ...BASE, maxChars: 100, extractor: extractorReturning(long) });
  assert.equal(truncated.ok, true);
  if (truncated.ok) {
    assert.ok(truncated.markdown.length < 5000);
    assert.match(truncated.markdown, /原文过长|已截断/);
  }
  const full = await fetchOriginal('https://example.com/a', { ...BASE, maxChars: 0, extractor: extractorReturning(long) });
  assert.equal(full.ok, true);
  if (full.ok) assert.ok(full.markdown.length >= 5000);
});

test('fetchOriginal: 提取器抛错 → ok:false（不崩溃）', async () => {
  const boom: ArticleExtractor = async () => {
    throw new Error('boom');
  };
  const res = await fetchOriginal('https://example.com/a', { ...BASE, extractor: boom });
  assert.equal(res.ok, false);
  if (!res.ok) assert.match(res.reason, /boom|fetch/);
});

// 阶段 13 · 原文净化（N1/N2/N3）

test('fetchOriginal: 去图片 — <img> 不出现在 markdown (N1)', async () => {
  const html =
    '<p>Intro paragraph that is sufficiently long for the minimum length check.</p>' +
    '<img src="https://x.com/a.png" alt="pic">' +
    '<p>After image, more body text to keep length safe.</p>';
  const res = await fetchOriginal('https://example.com/a', { ...BASE, extractor: extractorReturning(html) });
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.doesNotMatch(res.markdown, /!\[/, '不应有 markdown 图片');
    assert.doesNotMatch(res.markdown, /a\.png/, '不应有图片 URL');
    assert.match(res.markdown, /Intro paragraph/);
  }
});

test('fetchOriginal: 去表格 — 表格内容不出现 (N2)', async () => {
  const html =
    '<p>Body text long enough to pass the minimum length requirement for the test.</p>' +
    '<table><tr><td>CELL_X</td><td>CELL_Y</td></tr></table>';
  const res = await fetchOriginal('https://example.com/a', { ...BASE, extractor: extractorReturning(html) });
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.doesNotMatch(res.markdown, /CELL_X|CELL_Y/, '表格内容应被去除');
    assert.doesNotMatch(res.markdown, /<table|<\/table>/, '不应残留原始表格 HTML');
  }
});

test('fetchOriginal: 内联链接解包为纯文本 — 去链接保文字 (N3)', async () => {
  const html =
    '<p>See the <a href="https://ref.com/term">LoRA technique</a> for details, plus more body text to be safe.</p>';
  const res = await fetchOriginal('https://example.com/a', { ...BASE, extractor: extractorReturning(html) });
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.match(res.markdown, /LoRA technique/, '链接文字应保留');
    assert.doesNotMatch(res.markdown, /\]\(https?:\/\//, '不应有 markdown 链接');
    assert.doesNotMatch(res.markdown, /ref\.com/, '不应有链接 URL');
  }
});

test('fetchOriginal: 空文本链接/图片链接解包后不留空链接 (N3 边界)', async () => {
  const html =
    '<p>Body text that is long enough to pass the minimum length requirement here.</p>' +
    '<h2><a href="https://x.com/anchor"></a>Heading Title</h2>' +
    '<p><a href="https://x.com/img"><img src="https://x.com/p.png"></a></p>';
  const res = await fetchOriginal('https://example.com/a', { ...BASE, extractor: extractorReturning(html) });
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.match(res.markdown, /Heading Title/, '标题文字应保留');
    assert.doesNotMatch(res.markdown, /\]\(https?:\/\//, '不应有 markdown 链接');
    assert.doesNotMatch(res.markdown, /!\[/, '图片应被去除');
    assert.doesNotMatch(res.markdown, /\[\]\(\)/, '不应残留空链接');
  }
});

test('fetchOriginal: 代码块保留（净化不误删代码，供 callout 折叠）', async () => {
  const html =
    '<p>Body text long enough to satisfy the minimum length for this test case here.</p>' +
    '<pre><code>const x = 1;\nfoo(x);</code></pre>';
  const res = await fetchOriginal('https://example.com/a', { ...BASE, extractor: extractorReturning(html) });
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.match(res.markdown, /const x = 1;/, '代码内容应保留');
    assert.match(res.markdown, /```/, '围栏代码块应保留');
  }
});
