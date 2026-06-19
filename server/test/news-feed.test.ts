import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import { createApiServer } from '../src/http/server.ts';
import type { Deps } from '../src/http/server.ts';
import { defaultNewsConfig, saveNewsConfig } from '../src/news/config.ts';
import { renderNewsFeedForRsshubSource, type NewsFeedFetchResponse, type NewsFeedFetcher } from '../src/news/rsshub-adapters.ts';
import type { NewsRssCatalogSource } from '../src/news/types.ts';

function tmp(): string {
  return mkdtempSync(join(tmpdir(), 'aida-news-feed-'));
}

function response(status: number, body: string, contentType = 'text/html'): NewsFeedFetchResponse {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (name: string) => (name.toLowerCase() === 'content-type' ? contentType : null) },
    text: async () => body,
  };
}

function source(id: string): NewsRssCatalogSource {
  return { kind: 'rss', via: 'rsshub', sourceNature: 'official', id, name: id, description: '', domains: ['ai'], rsshubPath: '/missing' };
}

async function withServer(overrides: Partial<Deps>, fn: (base: string) => Promise<void>): Promise<void> {
  const server = createApiServer(overrides);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  try {
    await fn(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

test('renderNewsFeedForRsshubSource: passes through valid RSSHub XML', async () => {
  const cfg = defaultNewsConfig();
  const fetcher: NewsFeedFetcher = async () => response(200, '<rss><channel><title>ok</title></channel></rss>', 'application/rss+xml');
  const result = await renderNewsFeedForRsshubSource(cfg, source('R08'), { fetcher });
  assert.equal(result.mode, 'rsshub');
  assert.match(result.xml, /<title>ok<\/title>/);
});

test('renderNewsFeedForRsshubSource: falls back to HTML list when route is missing', async () => {
  const cfg = defaultNewsConfig();
  const fetcher: NewsFeedFetcher = async (url) => {
    if (url.includes('/missing')) return response(404, 'not found');
    return response(200, '<html><body><a href="/news/fallback-post">Fallback Post</a></body></html>');
  };
  const result = await renderNewsFeedForRsshubSource(cfg, { ...source('R08'), name: 'Anthropic Blog' }, { fetcher, now: new Date('2026-06-11T00:00:00Z') });
  assert.equal(result.mode, 'fallback');
  assert.match(result.xml, /Fallback Post/);
  assert.match(result.xml, /https:\/\/www\.anthropic\.com\/news\/fallback-post/);
});

test('renderNewsFeedForRsshubSource: returns empty RSS when no adapter is ready', async () => {
  const cfg = defaultNewsConfig();
  const fetcher: NewsFeedFetcher = async () => response(404, 'not found');
  const result = await renderNewsFeedForRsshubSource(cfg, source('R10'), { fetcher });
  assert.equal(result.mode, 'empty');
  assert.match(result.xml, /<rss version="2.0">/);
  assert.doesNotMatch(result.xml, /not found/);
});

test('GET /api/news/feeds/:sourceId.xml: serves fallback RSS for configured source', async () => {
  const work = tmp();
  try {
    const cfg = defaultNewsConfig();
    cfg.rsshub.baseUrl = 'http://rsshub.test';
    saveNewsConfig(join(work, 'news-config.json'), cfg);

    const fetcher: NewsFeedFetcher = async (url) => {
      if (url === 'http://rsshub.test/anthropic/blog') return response(404, '<html>NotFoundError</html>');
      return response(200, '<a href="/news/fallback-post">Fallback Post</a>');
    };

    await withServer(
      {
        claudeRoot: join(work, 'claude'),
        codexRoot: join(work, 'codex'),
        manifestPath: join(work, 'manifest.json'),
        configPath: join(work, 'config.json'),
        newsConfigPath: join(work, 'news-config.json'),
        staticDir: join(work, 'static'),
        newsFeedFetch: fetcher,
      },
      async (base) => {
        const res = await fetch(`${base}/api/news/feeds/R08.xml`);
        assert.equal(res.status, 200);
        assert.match(res.headers.get('content-type') ?? '', /application\/rss\+xml/);
        assert.equal(res.headers.get('x-aida-feed-mode'), 'fallback');
        assert.match(await res.text(), /Fallback Post/);
      },
    );
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});
