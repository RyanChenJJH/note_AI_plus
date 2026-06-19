import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialNewsRunDraft,
  createNewsRunDraftFromRequest,
  estimateNewsRun,
  runnableDomains,
  sanitizeNewsRunDraftForConfig,
  selectedSourcesForDomain,
  toNewsRunRequest,
  toggleRunOption,
} from '../src/features/news/newsRunRequest.ts';
import type { NewsConfig } from '../src/features/news/newsTypes.ts';

const config: NewsConfig = {
  version: 3,
  horizonPath: 'E:\\Horizon',
  saveDir: 'E:\\News',
  runtimeDir: 'E:\\Runtime',
  rsshub: { baseUrl: 'http://localhost:1200', projectPath: 'E:\\RSSHub', autoStart: true },
  ai: {
    provider: 'openai',
    model: 'gpt-4',
    baseUrl: '',
    apiKey: '********',
    apiKeyEnv: 'HORIZON_UI_API_KEY',
    temperature: 0.3,
    maxTokens: 4096,
    throttleSec: 0,
    analysisConcurrency: 1,
    enrichmentConcurrency: 1,
    languages: ['zh'],
  },
  domains: [
    { id: 'ai', name: 'AI人工智能', enabled: true },
    { id: 'techdev', name: '科技与开发', enabled: true },
    { id: 'bizvc', name: '商业与创投', enabled: true },
    { id: 'policy', name: '时事与政策', enabled: false }, // 禁用
  ],
  catalog: [
    { kind: 'rss', id: 'R1', name: 'Feed', description: 'd', domains: ['ai'], via: 'direct', sourceNature: 'third_party', url: 'https://x/feed' },
    { kind: 'hackernews', id: 'HN', name: 'HN', description: 'd', domains: ['ai'], fetchTopStories: 30, minScore: 100 },
    { kind: 'twitter', id: 'T1', name: 'k', description: 'd', domains: ['techdev'], username: 'karpathy' },
  ],
  selection: { ai: ['R1', 'HN', 'ghost'], techdev: [], bizvc: [], policy: ['R1'] },
  twitter: { fetchLimit: 10, fetchReplyText: false, maxRepliesPerTweet: 3, maxTweetsToExpand: 10, replyMinLikes: 0, apifyToken: '', apifyTokenEnv: 'APIFY_TOKEN' },
  reddit: { fetchComments: 3 },
  defaults: { languages: ['zh', 'en'], threshold: 7, enrich: true, topicDedup: false, timeoutMinutes: 10, maxItemsForAi: 60, maxItemsForEnrich: 10 },
};

test('runnableDomains: enabled domains with at least one selected source', () => {
  // ai has R1+HN selected; techdev empty; bizvc empty; policy disabled (even though selection has R1)
  assert.deepEqual(runnableDomains(config), ['ai']);
});

test('selectedSourcesForDomain: filters by selection and domain membership', () => {
  assert.deepEqual(selectedSourcesForDomain(config, 'ai').map((s) => s.id), ['R1', 'HN']); // ghost dropped
  assert.deepEqual(selectedSourcesForDomain(config, 'policy').map((s) => s.id), []); // R1 not a policy source
});

test('createInitialNewsRunDraft: domains default to runnable, languages from defaults', () => {
  const draft = createInitialNewsRunDraft(config);
  assert.deepEqual(draft.domains, ['ai']);
  assert.equal(draft.hours, 24);
  assert.deepEqual(draft.languages, ['zh', 'en']);
  assert.equal(draft.threshold, 7);
  assert.equal(draft.enrich, true);
});

test('toNewsRunRequest: dedupes domains/languages and clamps threshold', () => {
  const request = toNewsRunRequest({
    domains: ['ai', 'ai'],
    hours: 24,
    languages: ['zh', 'zh'],
    threshold: 12,
    enrich: false,
    topicDedup: true,
    timeoutMinutes: Number.NaN,
    maxItemsForAi: Number.NaN,
    maxItemsForEnrich: Number.NaN,
  });
  assert.deepEqual(request.domains, ['ai']);
  assert.deepEqual(request.languages, ['zh']);
  assert.equal(request.threshold, 10);
  assert.equal(request.timeoutMinutes, 10);
  assert.equal(request.maxItemsForAi, 60);
});

test('createNewsRunDraftFromRequest: copies arrays defensively', () => {
  const request = {
    domains: ['ai'] as const,
    hours: 168 as const,
    languages: ['zh'] as const,
    threshold: 6,
    enrich: false,
    topicDedup: true,
    timeoutMinutes: 5,
    maxItemsForAi: 20,
    maxItemsForEnrich: 3,
  };
  const draft = createNewsRunDraftFromRequest({ ...request, domains: [...request.domains], languages: [...request.languages] });
  draft.domains.push('techdev');
  assert.deepEqual(request.domains, ['ai']);
  assert.deepEqual(draft.domains, ['ai', 'techdev']);
});

test('sanitizeNewsRunDraftForConfig: keeps only runnable domains and valid languages', () => {
  const draft = sanitizeNewsRunDraftForConfig(
    { domains: ['ai', 'techdev', 'policy', 'bogus' as never], languages: ['zh', 'bad' as never], threshold: -1 },
    config,
  );
  assert.deepEqual(draft.domains, ['ai']); // techdev empty, policy disabled, bogus invalid
  assert.deepEqual(draft.languages, ['zh']);
  assert.equal(draft.threshold, 0);
});

test('estimateNewsRun: sums per-domain items and caps scoring/enrichment', () => {
  const estimate = estimateNewsRun(config, {
    domains: ['ai'],
    hours: 24,
    languages: ['zh'],
    threshold: 6,
    enrich: true,
    topicDedup: true,
    timeoutMinutes: 10,
    maxItemsForAi: 20,
    maxItemsForEnrich: 3,
  });
  assert.equal(estimate.estimatedItems, 42); // rss 12 + hn 30
  assert.equal(estimate.scoringCalls, 20); // capped at maxItemsForAi
  assert.equal(estimate.enrichmentCalls, 6); // min(ceil(20*0.35)=7, 3) * 2
  assert.equal(estimate.totalCalls, 26);
});

test('toggleRunOption: adds/removes; minOne guard optional', () => {
  assert.deepEqual(toggleRunOption(['ai'], 'techdev'), ['ai', 'techdev']);
  assert.deepEqual(toggleRunOption(['ai'], 'ai'), []); // default minOne=false
  assert.deepEqual(toggleRunOption(['ai'], 'ai', true), ['ai']); // minOne keeps last
});
