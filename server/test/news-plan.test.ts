import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import { createApiServer } from '../src/http/server.ts';
import type { Deps } from '../src/http/server.ts';
import { defaultNewsConfig } from '../src/news/config.ts';
import { planNewsRunRequest } from '../src/news/planner.ts';
import { NewsRunStore } from '../src/news/runs.ts';
import type { NewsRunRequest } from '../src/news/types.ts';

const JSON_HEADERS = { 'Content-Type': 'application/json' };

function tmp(): string {
  return mkdtempSync(join(tmpdir(), 'aida-news-plan-'));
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

test('planNewsRunRequest: parses hours, domains and language from Chinese intent (no sourceTypes in v2)', () => {
  const request = planNewsRunRequest('抓近 48 小时 AI 和政策资讯，中文输出，只看重要', defaultNewsConfig());
  assert.equal(request.hours, 48);
  assert.deepEqual(request.domains, ['ai', 'policy']);
  assert.deepEqual(request.languages, ['zh']);
  assert.equal(request.threshold, 7);
  assert.equal(request.enrich, true);
  assert.equal(request.topicDedup, true);
  // v2 NewsRunRequest 不再有 sourceTypes
  assert.equal((request as unknown as Record<string, unknown>).sourceTypes, undefined);
});

test('planNewsRunRequest: only selects configured enabled domains', () => {
  const cfg = defaultNewsConfig();
  cfg.domains = cfg.domains.filter((domain) => domain.id !== 'policy');
  const request = planNewsRunRequest('抓 AI 和政策资讯', cfg);
  assert.deepEqual(request.domains, ['ai']);
});

test('POST /api/news/plan: returns run request without starting a pipeline', async () => {
  const work = tmp();
  try {
    await withServer(
      deps(work, {
        newsBridge: async () => {
          throw new Error('plan must not run Horizon');
        },
      }),
      async (base) => {
        const res = await fetch(`${base}/api/news/plan`, {
          method: 'POST',
          headers: JSON_HEADERS,
          body: JSON.stringify({ prompt: '近 7 天 科技与商业 资讯，英文，严格' }),
        });
        assert.equal(res.status, 200);
        const request = (await res.json()) as NewsRunRequest;
        assert.equal(request.hours, 168);
        assert.deepEqual(request.domains, ['techdev', 'bizvc']);
        assert.deepEqual(request.languages, ['en']);
        assert.equal(request.threshold, 7);
      },
    );
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});

test('POST /api/news/plan: rejects empty prompt', async () => {
  const work = tmp();
  try {
    await withServer(deps(work), async (base) => {
      const res = await fetch(`${base}/api/news/plan`, { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ prompt: '   ' }) });
      assert.equal(res.status, 400);
      const body = (await res.json()) as { error?: string };
      assert.match(body.error ?? '', /资讯获取意图/);
    });
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});
