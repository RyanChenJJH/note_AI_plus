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
