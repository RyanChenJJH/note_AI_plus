import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultNewsConfig } from '../src/news/config.ts';
import {
  domainNeedsRsshub,
  horizonSourceTypesForDomain,
  resolveRssUrl,
  selectedSourcesForDomain,
  toHorizonConfig,
} from '../src/news/horizon.ts';
import type { NewsRssCatalogSource } from '../src/news/types.ts';

interface HorizonSources {
  rss: Array<{ url: string }>;
  github: Array<{ type: string; username?: string; owner?: string; repo?: string }>;
  ossinsight: { enabled: boolean; period: string; keywords: string[] };
  hackernews: { enabled: boolean; fetch_top_stories: number };
  reddit: { enabled: boolean };
  telegram: { enabled: boolean };
  twitter: { enabled: boolean; users: string[]; apify_token_env: string };
  openbb: { enabled: boolean };
}

function sourcesOf(cfg: ReturnType<typeof defaultNewsConfig>, domain: 'ai' | 'techdev' | 'bizvc' | 'policy'): HorizonSources {
  return (toHorizonConfig(cfg, domain) as { sources: HorizonSources }).sources;
}

test('resolveRssUrl: direct uses url, rsshub joins baseUrl + path', () => {
  const direct: NewsRssCatalogSource = { kind: 'rss', via: 'direct', sourceNature: 'third_party', id: 'd', name: 'd', description: '', domains: ['ai'], url: 'https://x/feed' };
  const hub: NewsRssCatalogSource = { kind: 'rss', via: 'rsshub', sourceNature: 'official', id: 'h', name: 'h', description: '', domains: ['ai'], rsshubPath: '/anthropic/blog' };
  assert.equal(resolveRssUrl(direct, 'http://localhost:1200'), 'https://x/feed');
  assert.equal(resolveRssUrl(hub, 'http://localhost:1200/', { rsshubProxyBaseUrl: 'http://127.0.0.1:8787' }), 'http://127.0.0.1:8787/api/news/feeds/h.xml');
  assert.equal(resolveRssUrl(hub, 'http://localhost:1200/', { useRsshubProxy: false }), 'http://localhost:1200/anthropic/blog');
});

test('selectedSourcesForDomain: only returns selected sources that belong to the domain', () => {
  const cfg = defaultNewsConfig();
  cfg.selection.ai = ['R01', 'R17', 'ghost']; // R17 虎嗅 属于 bizvc，不应出现在 ai
  assert.deepEqual(selectedSourcesForDomain(cfg, 'ai').map((s) => s.id), ['R01']);
});

test('toHorizonConfig: maps a mixed ai selection into native Horizon sources (#17)', () => {
  const cfg = defaultNewsConfig();
  cfg.selection.ai = ['R01', 'R08', 'G02', 'C05', 'C04', 'T01'];
  const s = sourcesOf(cfg, 'ai');

  const urls = s.rss.map((r) => r.url);
  assert.ok(urls.includes('http://export.arxiv.org/rss/cs.AI'));
  assert.ok(urls.some((url) => url.endsWith('/api/news/feeds/R08.xml')));
  assert.deepEqual(s.github, [{ type: 'user_events', username: 'karpathy', enabled: true }]);
  assert.equal(s.ossinsight.enabled, true);
  assert.equal(s.ossinsight.period, 'past_24_hours');
  assert.ok(s.ossinsight.keywords.includes('llm'));
  assert.equal(s.hackernews.enabled, true);
  assert.equal(s.hackernews.fetch_top_stories, 30);
  assert.deepEqual(s.twitter.users, ['karpathy']);
  assert.equal(s.twitter.enabled, true);
  assert.equal(s.twitter.apify_token_env, 'APIFY_TOKEN');
  assert.equal(s.openbb.enabled, false);
});

test('toHorizonConfig: unselected source kinds are disabled', () => {
  const cfg = defaultNewsConfig();
  cfg.selection.ai = ['R01'];
  const s = sourcesOf(cfg, 'ai');
  assert.equal(s.hackernews.enabled, false);
  assert.equal(s.reddit.enabled, false);
  assert.equal(s.telegram.enabled, false);
  assert.equal(s.twitter.enabled, false);
  assert.equal(s.ossinsight.enabled, false);
  assert.deepEqual(s.github, []);
});

test('toHorizonConfig: github repo_releases path is supported alongside user_events (#17)', () => {
  const cfg = defaultNewsConfig();
  cfg.catalog = [
    ...cfg.catalog,
    { kind: 'github_repo', id: 'GR1', name: 'uv', description: 'releases', domains: ['techdev'], owner: 'astral-sh', repo: 'uv' },
  ];
  cfg.selection.techdev = ['G01', 'GR1'];
  const s = sourcesOf(cfg, 'techdev');
  assert.ok(s.github.some((g) => g.type === 'user_events' && g.username === 'torvalds'));
  assert.ok(s.github.some((g) => g.type === 'repo_releases' && g.owner === 'astral-sh' && g.repo === 'uv'));
});

test('horizonSourceTypesForDomain + domainNeedsRsshub', () => {
  const cfg = defaultNewsConfig();
  cfg.selection.ai = ['R01', 'R08', 'G02', 'C04'];
  assert.deepEqual(horizonSourceTypesForDomain(cfg, 'ai').sort(), ['github', 'hackernews', 'rss']);
  assert.equal(domainNeedsRsshub(cfg, 'ai'), true);
  cfg.selection.ai = ['R01'];
  assert.equal(domainNeedsRsshub(cfg, 'ai'), false);
});
