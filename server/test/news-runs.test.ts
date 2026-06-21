import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import { createApiServer } from '../src/http/server.ts';
import type { Deps } from '../src/http/server.ts';
import { defaultNewsConfig, saveNewsConfig } from '../src/news/config.ts';
import type { HorizonBridgeRequest, HorizonBridgeResponse, HorizonBridgeRunner } from '../src/news/horizon.ts';
import { coerceNewsRunRequest, NewsRunStore } from '../src/news/runs.ts';
import type { NewsConfig, NewsRunState, NewsSelection } from '../src/news/types.ts';

const JSON_HEADERS = { 'Content-Type': 'application/json' };

function tmp(): string {
  return mkdtempSync(join(tmpdir(), 'aida-news-runs-'));
}

function selection(partial: Partial<NewsSelection>): NewsSelection {
  return { ai: [], techdev: [], bizvc: [], policy: [], ...partial };
}

function cfgWith(work: string, sel: Partial<NewsSelection>, mutate?: (cfg: NewsConfig) => void): NewsConfig {
  const cfg = defaultNewsConfig();
  cfg.runtimeDir = join(work, 'runtime');
  cfg.horizonPath = join(work, 'Horizon');
  cfg.selection = selection(sel);
  mutate?.(cfg);
  return cfg;
}

/** 通用 mock runner：按 configPath 推断领域，给每个领域稳定 run_id。 */
function makeRunner(opts: { fetched?: number; kept?: number; onCall?: (r: HorizonBridgeRequest) => void } = {}): HorizonBridgeRunner {
  return async (request) => {
    opts.onCall?.(request);
    const domain = String(request.payload.configPath ?? '').match(/config\.(\w+)\.json/)?.[1] ?? 'x';
    const runId = `h-${domain}`;
    switch (request.command) {
      case 'validate':
        return { ok: true, command: 'validate', data: { selected_sources: request.payload.sources, missing_env: [], warnings: [] } } as HorizonBridgeResponse;
      case 'fetch_items':
        return { ok: true, command: request.command, data: { run_id: runId, fetched: opts.fetched ?? 2 } };
      case 'limit_stage':
        return {
          ok: true,
          command: request.command,
          data: { run_id: runId, stage: request.payload.stage, before: 99, after: request.payload.limit, limit: request.payload.limit },
        };
      case 'score_item':
        return { ok: true, command: request.command, data: { run_id: runId, index: request.payload.index, total: opts.fetched ?? 2, scored: Number(request.payload.index) + 1, score: 8 } };
      case 'filter_items':
        return { ok: true, command: request.command, data: { run_id: runId, kept: opts.kept ?? 1 } };
      case 'enrich_items':
        return { ok: true, command: request.command, data: { run_id: runId, enriched: 1 } };
      default:
        return { ok: true, command: request.command, data: { run_id: runId, language: request.payload.language, summary_path: join('/tmp', `${domain}-${request.payload.language}.md`) } };
    }
  };
}

async function waitForStoreRun(store: NewsRunStore, runId: string, predicate: (run: NewsRunState) => boolean): Promise<NewsRunState> {
  const deadline = Date.now() + 3000;
  let last: NewsRunState | undefined;
  while (Date.now() < deadline) {
    last = store.get(runId);
    if (last && predicate(last)) return last;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error(`Timed out; last=${JSON.stringify(last)}`);
}

function deps(work: string, overrides: Partial<Deps> = {}): Partial<Deps> {
  return {
    claudeRoot: join(work, 'claude'),
    codexRoot: join(work, 'codex'),
    manifestPath: join(work, 'manifest.json'),
    configPath: join(work, 'config.json'),
    newsConfigPath: join(work, 'news-config.json'),
    exportDir: join(work, 'exports'),
    aiNotesDir: join(work, 'ai-notes'),
    staticDir: join(work, 'static'),
    newsRuntimeDir: join(work, 'news-runtime'),
    newsRuns: new NewsRunStore(),
    ...overrides,
  };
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

async function getRun(base: string, runId: string): Promise<NewsRunState> {
  const res = await fetch(`${base}/api/news/runs/${encodeURIComponent(runId)}`);
  assert.equal(res.status, 200);
  return (await res.json()) as NewsRunState;
}

async function waitForRun(base: string, runId: string, predicate: (run: NewsRunState) => boolean): Promise<NewsRunState> {
  const deadline = Date.now() + 3000;
  let last: NewsRunState | undefined;
  while (Date.now() < deadline) {
    last = await getRun(base, runId);
    if (predicate(last)) return last;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error(`Timed out; last=${JSON.stringify(last)}`);
}

test('coerceNewsRunRequest: domains-driven sanitize with defaults', () => {
  const cfg = defaultNewsConfig();
  const req = coerceNewsRunRequest({ domains: ['ai', '', 'policy', 'ai', 'bogus'], hours: 48, languages: ['zh', 'bad', 'en'], threshold: 12 }, cfg);
  assert.deepEqual(req.domains, ['ai', 'policy']);
  assert.equal(req.hours, 48);
  assert.deepEqual(req.languages, ['zh', 'en']);
  assert.equal(req.threshold, 10);
  assert.equal(req.maxItemsForAi, 60);
});

test('NewsRunStore: fails when selected domains have no sources', async () => {
  const work = tmp();
  try {
    const store = new NewsRunStore();
    const created = store.start(cfgWith(work, {}), { domains: ['ai'], languages: ['zh'] }, { runner: makeRunner() });
    const failed = await waitForStoreRun(store, created.runId, (r) => r.status === 'failed');
    assert.match(failed.error ?? '', /未在设置中勾选任何来源/);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});

test('NewsRunStore: single domain happy path produces one summary per language', async () => {
  const work = tmp();
  try {
    const calls: HorizonBridgeRequest[] = [];
    const store = new NewsRunStore();
    const created = store.start(
      cfgWith(work, { ai: ['R01'] }), // ArXiv cs.AI（直接 RSS）
      { domains: ['ai'], languages: ['zh'], enrich: false },
      { runner: makeRunner({ fetched: 2, onCall: (r) => calls.push(r) }) },
    );
    const done = await waitForStoreRun(store, created.runId, (r) => r.status === 'succeeded');
    assert.equal(done.progress, 100);
    assert.equal(done.horizonRunIds.ai, 'h-ai');
    assert.equal(done.summaries.length, 1);
    assert.equal(done.summaries[0].domain, 'ai');
    assert.equal(done.summaries[0].language, 'zh');
    assert.match(done.logs.join('\n'), /\[AI人工智能\] 抓取 2 条/);
    const fetchCall = calls.find((c) => c.command === 'fetch_items');
    assert.deepEqual(fetchCall?.payload.sources, ['rss']);
    assert.match(String(fetchCall?.payload.configPath), /config\.ai\.json$/);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});

test('NewsRunStore: multi-domain runs once per domain with distinct horizon runs', async () => {
  const work = tmp();
  try {
    const store = new NewsRunStore();
    const created = store.start(
      cfgWith(work, { ai: ['R01'], techdev: ['R23'] }), // ai: ArXiv；techdev: Ars Technica
      { domains: ['ai', 'techdev'], languages: ['zh'], enrich: false },
      { runner: makeRunner() },
    );
    const done = await waitForStoreRun(store, created.runId, (r) => r.status === 'succeeded');
    assert.equal(done.summaries.length, 2);
    assert.deepEqual(
      done.summaries.map((s) => s.domain).sort(),
      ['ai', 'techdev'],
    );
    assert.equal(done.horizonRunIds.ai, 'h-ai');
    assert.equal(done.horizonRunIds.techdev, 'h-techdev');
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});

test('NewsRunStore: auto-starts RSSHub when domain has an rsshub source', async () => {
  const work = tmp();
  try {
    const store = new NewsRunStore();
    let ensureCalls = 0;
    const created = store.start(
      cfgWith(work, { ai: ['R08'] }), // Anthropic Blog（RSSHub）
      { domains: ['ai'], languages: ['zh'], enrich: false },
      {
        runner: makeRunner(),
        ensureRsshub: async () => {
          ensureCalls += 1;
          return { ok: true, started: true, message: 'RSSHub 已自动启动并就绪' };
        },
      },
    );
    const done = await waitForStoreRun(store, created.runId, (r) => r.status === 'succeeded');
    assert.equal(ensureCalls, 1);
    assert.match(done.logs.join('\n'), /RSSHub 已自动启动并就绪/);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});

test('NewsRunStore: does not touch RSSHub when domain has only direct sources', async () => {
  const work = tmp();
  try {
    const store = new NewsRunStore();
    let ensureCalls = 0;
    const created = store.start(
      cfgWith(work, { ai: ['R01'] }),
      { domains: ['ai'], languages: ['zh'], enrich: false },
      { runner: makeRunner(), ensureRsshub: async () => ((ensureCalls += 1), { ok: true, started: false, message: 'x' }) },
    );
    await waitForStoreRun(store, created.runId, (r) => r.status === 'succeeded');
    assert.equal(ensureCalls, 0);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});

test('NewsRunStore: fails when a selected Twitter source has no Apify token', async () => {
  const work = tmp();
  const oldToken = process.env.APIFY_TOKEN;
  delete process.env.APIFY_TOKEN;
  try {
    const store = new NewsRunStore();
    const created = store.start(
      cfgWith(work, { ai: ['T01'] }), // karpathy（Twitter）
      { domains: ['ai'], languages: ['zh'] },
      { runner: makeRunner() },
    );
    const failed = await waitForStoreRun(store, created.runId, (r) => r.status === 'failed');
    assert.match(failed.error ?? '', /缺少必要环境变量：APIFY_TOKEN/);
  } finally {
    if (oldToken === undefined) delete process.env.APIFY_TOKEN;
    else process.env.APIFY_TOKEN = oldToken;
    rmSync(work, { recursive: true, force: true });
  }
});

test('NewsRunStore: degrades to raw summary when scoring fallback cannot be written', async () => {
  const work = tmp();
  try {
    const store = new NewsRunStore();
    const calls: HorizonBridgeRequest[] = [];
    const created = store.start(
      cfgWith(work, { ai: ['R01'] }),
      { domains: ['ai'], languages: ['zh'], enrich: true },
      {
        runner: async (request) => {
          calls.push(request);
          if (request.command === 'validate') return { ok: true, command: request.command, data: { missing_env: [], warnings: [] } };
          if (request.command === 'fetch_items') return { ok: true, command: request.command, data: { run_id: 'h-ai', fetched: 1 } };
          if (request.command === 'score_item') return { ok: false, command: request.command, error: { code: 'HZ_BRIDGE_TIMEOUT', message: 'timed out' } };
          if (request.command === 'mark_score_item_failed') return { ok: false, command: request.command, error: { code: 'HZ_STAGE_NOT_FOUND', message: 'missing raw item' } };
          if (request.command === 'filter_items' || request.command === 'enrich_items') assert.fail(`unexpected ${request.command}`);
          return { ok: true, command: request.command, data: { run_id: 'h-ai', language: request.payload.language, source_stage: request.payload.sourceStage } };
        },
      },
    );
    const done = await waitForStoreRun(store, created.runId, (r) => r.status === 'succeeded');
    assert.match(done.logs.join('\n'), /降级未评分预览/);
    const summaryCall = calls.find((c) => c.command === 'generate_summary');
    assert.equal(summaryCall?.payload.sourceStage, 'raw');
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});

test('NewsRunStore: applies AI and enrichment item limits', async () => {
  const work = tmp();
  try {
    const store = new NewsRunStore();
    const limitCalls: Array<[unknown, unknown]> = [];
    const created = store.start(
      cfgWith(work, { ai: ['R01'] }),
      { domains: ['ai'], languages: ['zh'], maxItemsForAi: 2, maxItemsForEnrich: 1, enrich: true },
      {
        runner: makeRunner({
          fetched: 5,
          kept: 3,
          onCall: (r) => {
            if (r.command === 'limit_stage') limitCalls.push([r.payload.stage, r.payload.limit]);
          },
        }),
      },
    );
    const done = await waitForStoreRun(store, created.runId, (r) => r.status === 'succeeded');
    assert.match(done.logs.join('\n'), /评分输入从 99 限制为 2 条/);
    assert.match(done.logs.join('\n'), /富化输入从 99 限制为 1 条/);
    assert.deepEqual(limitCalls, [
      ['raw', 2],
      ['filtered', 1],
    ]);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});

test('HTTP /api/news/runs: starts and succeeds with selection from config file', async () => {
  const work = tmp();
  try {
    const cfg = defaultNewsConfig();
    cfg.selection = selection({ ai: ['R01'] });
    saveNewsConfig(join(work, 'news-config.json'), cfg);

    await withServer(deps(work, { newsBridge: makeRunner() }), async (base) => {
      const res = await fetch(`${base}/api/news/runs`, {
        method: 'POST',
        headers: JSON_HEADERS,
        body: JSON.stringify({ domains: ['ai'], languages: ['zh'], enrich: false }),
      });
      assert.equal(res.status, 202);
      const created = (await res.json()) as { runId: string; status: string };
      const done = await waitForRun(base, created.runId, (r) => r.status === 'succeeded');
      assert.equal(done.stage, 'done');
      assert.equal(done.summaries[0]?.domain, 'ai');
    });
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});

test('HTTP /api/news/runs: rejects duplicate active runs', async () => {
  const work = tmp();
  try {
    const cfg = defaultNewsConfig();
    cfg.selection = selection({ ai: ['R01'] });
    saveNewsConfig(join(work, 'news-config.json'), cfg);

    let release!: () => void;
    let started!: () => void;
    const startedP = new Promise<void>((r) => (started = r));

    await withServer(
      deps(work, {
        newsBridge: async (request) => {
          if (request.command === 'validate') return { ok: true, command: request.command, data: { missing_env: [], warnings: [] } };
          if (request.command === 'fetch_items') {
            started();
            await new Promise<void>((r) => (release = r));
            return { ok: true, command: request.command, data: { run_id: 'h-ai', fetched: 0 } };
          }
          return { ok: true, command: request.command, data: { run_id: 'h-ai', language: 'zh' } };
        },
      }),
      async (base) => {
        const first = await fetch(`${base}/api/news/runs`, { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ domains: ['ai'], languages: ['zh'] }) });
        const created = (await first.json()) as { runId: string };
        await startedP;
        const second = await fetch(`${base}/api/news/runs`, { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ domains: ['ai'], languages: ['zh'] }) });
        assert.equal(second.status, 409);
        release();
        await waitForRun(base, created.runId, (r) => r.status === 'succeeded');
      },
    );
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});

test('HTTP /api/news/runs/:id/cancel: cancels an active run', async () => {
  const work = tmp();
  try {
    const cfg = defaultNewsConfig();
    cfg.selection = selection({ ai: ['R01'] });
    saveNewsConfig(join(work, 'news-config.json'), cfg);

    let started!: () => void;
    const startedP = new Promise<void>((r) => (started = r));
    await withServer(
      deps(work, {
        newsBridge: async (request) => {
          if (request.command === 'validate') return { ok: true, command: request.command, data: { missing_env: [], warnings: [] } };
          if (request.command === 'fetch_items') {
            started();
            await new Promise<void>(() => undefined);
          }
          return { ok: true, command: request.command, data: { run_id: 'h-ai', language: 'zh' } };
        },
      }),
      async (base) => {
        const res = await fetch(`${base}/api/news/runs`, { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ domains: ['ai'], languages: ['zh'] }) });
        const created = (await res.json()) as { runId: string };
        await startedP;
        const cancel = await fetch(`${base}/api/news/runs/${encodeURIComponent(created.runId)}/cancel`, { method: 'POST' });
        assert.equal(cancel.status, 200);
        const cancelled = (await cancel.json()) as NewsRunState;
        assert.equal(cancelled.status, 'cancelled');
      },
    );
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});

test('GET /api/news/runs/:id: unknown run returns 404', async () => {
  const work = tmp();
  try {
    await withServer(deps(work), async (base) => {
      const res = await fetch(`${base}/api/news/runs/missing-run`);
      assert.equal(res.status, 404);
    });
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});

test('NewsRunStore: 原文增强启用时 summaryPath 指向增强文件并记日志', async () => {
  const work = tmp();
  try {
    const store = new NewsRunStore();
    const augmentCalls: Array<{ src: string; dest: string }> = [];
    const cfg = cfgWith(work, { ai: ['R01'] }); // originalText.enabled 默认 true
    const created = store.start(
      cfg,
      { domains: ['ai'], languages: ['zh'], enrich: false },
      {
        runner: makeRunner(),
        augmentSummaryFile: async (src: string, dest: string) => {
          augmentCalls.push({ src, dest });
          return { path: dest, total: 1, fetched: 1, failed: 0 };
        },
      },
    );
    const done = await waitForStoreRun(store, created.runId, (r) => r.status === 'succeeded');
    const expectedDest = join(cfg.runtimeDir, 'news-summaries', `${created.runId}_ai_zh.md`);
    assert.equal(done.summaries[0].summaryPath, expectedDest);
    assert.equal(augmentCalls.length, 1);
    assert.match(augmentCalls[0].src, /ai-zh\.md$/);
    assert.match(done.logs.join('\n'), /原文增强/);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});

test('NewsRunStore: 原文增强关闭时保留 Horizon 原路径且不调用增强', async () => {
  const work = tmp();
  try {
    const store = new NewsRunStore();
    let called = false;
    const cfg = cfgWith(work, { ai: ['R01'] }, (c) => {
      c.originalText.enabled = false;
    });
    const created = store.start(
      cfg,
      { domains: ['ai'], languages: ['zh'], enrich: false },
      {
        runner: makeRunner(),
        augmentSummaryFile: async (_src: string, dest: string) => {
          called = true;
          return { path: dest, total: 0, fetched: 0, failed: 0 };
        },
      },
    );
    const done = await waitForStoreRun(store, created.runId, (r) => r.status === 'succeeded');
    assert.equal(called, false);
    assert.match(String(done.summaries[0].summaryPath), /ai-zh\.md$/);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});
