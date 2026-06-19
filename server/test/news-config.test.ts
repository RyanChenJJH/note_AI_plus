import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import { createApiServer } from '../src/http/server.ts';
import type { Deps } from '../src/http/server.ts';
import {
  defaultNewsConfig,
  loadNewsConfig,
  mergeNewsConfig,
  NEWS_REDACTED,
  redactNewsConfig,
  saveNewsConfig,
} from '../src/news/config.ts';
import type { NewsConfig } from '../src/news/types.ts';

const JSON_HEADERS = { 'Content-Type': 'application/json' };

function tmp(): string {
  return mkdtempSync(join(tmpdir(), 'aida-news-config-'));
}

function deps(work: string): Partial<Deps> {
  return {
    claudeRoot: join(work, 'claude'),
    codexRoot: join(work, 'codex'),
    manifestPath: join(work, 'manifest.json'),
    configPath: join(work, 'config.json'),
    newsConfigPath: join(work, 'news-config.json'),
    exportDir: join(work, 'exports'),
    aiNotesDir: join(work, 'ai-notes'),
    staticDir: join(work, 'static'),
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

test('news config v3: missing file loads defaults; official catalog seeded, selection empty', () => {
  const work = tmp();
  try {
    const path = join(work, 'news-config.json');
    const cfg = loadNewsConfig(path);
    assert.equal(cfg.version, 3);
    assert.equal(cfg.horizonPath, 'E:\\Work2\\AI_Work\\tool\\Horizon');
    assert.equal(cfg.saveDir, 'E:\\Work2\\Obsidians_database\\00_资源库\\01_RSS订阅');
    assert.equal(cfg.ai.languages[0], 'zh');
    assert.ok(cfg.catalog.length > 100, 'catalog should be seeded from inventory');
    assert.ok(
      cfg.catalog
        .filter((source) => source.kind === 'rss')
        .every((source) => source.sourceNature === 'official' || source.sourceNature === 'third_party'),
      'all RSS sources should include official/third-party nature',
    );
    assert.equal(cfg.rsshub.baseUrl, 'http://localhost:1200');
    assert.ok(cfg.rsshub.projectPath.includes('RSSHub'));
    // 默认全不勾（#7）
    for (const domain of ['ai', 'techdev', 'bizvc', 'policy'] as const) {
      assert.deepEqual(cfg.selection[domain], []);
    }
    assert.equal(existsSync(path), false);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});

test('news config v3: seed contains official-classified RSS sources plus existing non-RSS sources', () => {
  const cfg = defaultNewsConfig();
  const karpathy = cfg.catalog.find((s) => s.id === 'G02');
  assert.ok(karpathy && karpathy.kind === 'github_user');
  if (karpathy.kind === 'github_user') {
    assert.equal(karpathy.username, 'karpathy');
    assert.equal(karpathy.cnName, '安德烈·卡帕西');
    assert.ok(karpathy.identity && karpathy.identity.length > 0);
    assert.deepEqual(karpathy.domains, ['ai', 'techdev']);
  }
  assert.ok(cfg.catalog.some((s) => s.kind === 'ossinsight'));

  const openai = cfg.catalog.find((s) => s.id === 'R04');
  assert.ok(openai && openai.kind === 'rss');
  if (openai.kind === 'rss') {
    assert.equal(openai.via, 'direct');
    assert.equal(openai.sourceNature, 'official');
  }

  const arxiv = cfg.catalog.find((s) => s.id === 'R01');
  assert.ok(arxiv && arxiv.kind === 'rss');
  if (arxiv.kind === 'rss') {
    assert.equal(arxiv.via, 'direct');
    assert.equal(arxiv.sourceNature, 'third_party');
  }

  // RSSHub 源用 via:'rsshub' + path，并带官方 / 第三方性质。
  const anthropic = cfg.catalog.find((s) => s.id === 'R08');
  assert.ok(anthropic && anthropic.kind === 'rss' && anthropic.via === 'rsshub' && anthropic.rsshubPath === '/anthropic/blog');
  if (anthropic.kind === 'rss') assert.equal(anthropic.sourceNature, 'official');

  const jiqizhixin = cfg.catalog.find((s) => s.id === 'R13');
  assert.ok(jiqizhixin && jiqizhixin.kind === 'rss');
  if (jiqizhixin.kind === 'rss') {
    assert.equal(jiqizhixin.via, 'rsshub');
    assert.equal(jiqizhixin.rsshubPath, '/jiqizhixin');
    assert.equal(jiqizhixin.sourceNature, 'third_party');
  }

  const lilianWeng = cfg.catalog.find((s) => s.id === 'R11');
  assert.ok(lilianWeng && lilianWeng.kind === 'rss');
  if (lilianWeng.kind === 'rss') {
    assert.equal(lilianWeng.via, 'direct');
    assert.equal(lilianWeng.url, 'https://lilianweng.github.io/index.xml');
    assert.equal(lilianWeng.sourceNature, 'third_party');
  }

  // 每条来源都带说明（#3）
  assert.ok(cfg.catalog.every((s) => s.description.length > 0));
});

test('news config v3: redact hides model apiKey and Twitter token', () => {
  const cfg = defaultNewsConfig();
  cfg.ai.apiKey = 'model-secret';
  cfg.twitter.apifyToken = 'apify-secret';

  const redacted = redactNewsConfig(cfg);
  assert.equal(redacted.ai.apiKey, NEWS_REDACTED);
  assert.equal(redacted.twitter.apifyToken, NEWS_REDACTED);
  assert.equal(cfg.ai.apiKey, 'model-secret'); // 不修改原对象
});

test('news config v3: merge preserves secrets, coerces catalog/selection/domains', () => {
  const old = defaultNewsConfig();
  old.ai.apiKey = 'old-key';
  old.twitter.apifyToken = 'old-token';

  const merged = mergeNewsConfig(old, {
    horizonPath: 'E:\\Horizon2',
    saveDir: 'E:\\News',
    rsshub: { baseUrl: 'http://localhost:1200', autoStart: false },
    ai: { provider: 'deepseek', model: 'deepseek-chat', apiKey: NEWS_REDACTED, languages: ['zh', 'en', 'bad'], analysisConcurrency: 0 },
    twitter: { apifyToken: NEWS_REDACTED, fetchLimit: 0 },
    defaults: { languages: ['en'], threshold: 99 },
    catalog: [
      { kind: 'rss', id: 'X1', name: 'A', description: 'd', domains: ['ai', 'bogus'], via: 'direct', url: 'https://example.com/feed.xml', sourceNature: 'official' },
      { kind: 'twitter', id: 'X2', name: 'who', description: '', domains: ['ai'], username: '@karpathy', cnName: '卡帕西', identity: '研究者' },
      { kind: 'rss', id: 'BAD', name: 'no-url', description: '', domains: ['ai'], via: 'direct' }, // 缺 url → 丢弃
    ],
    selection: { ai: ['X1', 'X2', 'ghost'], techdev: ['X1'], bizvc: [], policy: [] },
    domains: [{ id: 'policy', name: '我的政策', enabled: false }],
  });

  assert.equal(merged.horizonPath, 'E:\\Horizon2');
  assert.equal(merged.ai.provider, 'deepseek');
  assert.equal(merged.ai.apiKey, 'old-key');
  assert.equal(merged.twitter.apifyToken, 'old-token');
  assert.equal(merged.twitter.fetchLimit, 1);
  assert.equal(merged.rsshub.autoStart, false);
  assert.deepEqual(merged.ai.languages, ['zh', 'en']);
  assert.equal(merged.ai.analysisConcurrency, 1);
  assert.deepEqual(merged.defaults.languages, ['en']);
  assert.equal(merged.defaults.threshold, 10); // clamp 0..10
  // catalog：丢弃缺 url 的 BAD，保留 X1/X2；bogus 领域被过滤
  assert.equal(merged.catalog.length, 2);
  const x1 = merged.catalog.find((s) => s.id === 'X1');
  assert.deepEqual(x1?.domains, ['ai']);
  assert.ok(x1 && x1.kind === 'rss' && x1.sourceNature === 'official');
  const x2 = merged.catalog.find((s) => s.id === 'X2');
  assert.ok(x2 && x2.kind === 'twitter' && x2.username === 'karpathy'); // @ 去除
  // selection：只保留存在于 catalog 的 id（ghost 被剔除）
  assert.deepEqual(merged.selection.ai, ['X1', 'X2']);
  assert.deepEqual(merged.selection.techdev, ['X1']);
  // domains：policy 被覆盖，其余保留四个齐全
  assert.equal(merged.domains.length, 4);
  const policy = merged.domains.find((d) => d.id === 'policy');
  assert.equal(policy?.enabled, false);
  assert.equal(policy?.name, '我的政策');
});

test('news config v3: legacy v1 file is backed up and rebuilt as v3', () => {
  const work = tmp();
  try {
    const path = join(work, 'news-config.json');
    writeFileSync(path, JSON.stringify({ version: 1, sources: { rss: [{ name: 'old', url: 'x' }] } }), 'utf8');
    const cfg = loadNewsConfig(path);
    assert.equal(cfg.version, 3);
    assert.ok(cfg.catalog.length > 100);
    assert.ok(existsSync(join(work, 'news-config.v1.bak.json')), 'legacy config should be backed up');
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});

test('news config v3: v2 file is backed up, upgraded to official catalog, and selection is reset', () => {
  const work = tmp();
  try {
    const path = join(work, 'news-config.json');
    writeFileSync(
      path,
      JSON.stringify({
        version: 2,
        horizonPath: 'E:\\CustomHorizon',
        saveDir: 'E:\\CustomNews',
        rsshub: { baseUrl: 'http://localhost:1300', projectPath: 'E:\\CustomRSSHub', autoStart: false },
        ai: { provider: 'deepseek', model: 'deepseek-chat', apiKey: 'secret', apiKeyEnv: 'DEEPSEEK_API_KEY', languages: ['en'] },
        selection: { ai: ['R01', 'R04'], techdev: ['R06'], bizvc: ['R17'], policy: ['R28'] },
      }),
      'utf8',
    );

    const cfg = loadNewsConfig(path);

    assert.equal(cfg.version, 3);
    assert.equal(cfg.horizonPath, 'E:\\CustomHorizon');
    assert.equal(cfg.saveDir, 'E:\\CustomNews');
    assert.equal(cfg.rsshub.baseUrl, 'http://localhost:1300');
    assert.equal(cfg.rsshub.autoStart, false);
    assert.equal(cfg.ai.provider, 'deepseek');
    assert.equal(cfg.ai.model, 'deepseek-chat');
    assert.equal(cfg.ai.apiKey, 'secret');
    assert.deepEqual(cfg.ai.languages, ['en']);
    assert.deepEqual(cfg.selection, { ai: [], techdev: [], bizvc: [], policy: [] });
    assert.ok(existsSync(join(work, 'news-config.v2.bak.json')), 'v2 config should be backed up');
    assert.ok(cfg.catalog.some((s) => s.kind === 'rss' && s.sourceNature === 'official'));
    assert.ok(cfg.catalog.some((s) => s.kind === 'rss' && s.sourceNature === 'third_party'));
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});

test('news config v3: save/load round-trips config including selection', () => {
  const work = tmp();
  try {
    const path = join(work, 'nested', 'news-config.json');
    const cfg = defaultNewsConfig();
    cfg.ai.apiKey = 'secret';
    cfg.selection.ai = ['R01', 'C04'];
    saveNewsConfig(path, cfg);

    const loaded = loadNewsConfig(path);
    assert.equal(loaded.ai.apiKey, 'secret');
    assert.deepEqual(loaded.selection.ai, ['R01', 'C04']);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});

test('GET/PUT /api/news/config: returns defaults, redacts secrets, persists updates', async () => {
  const work = tmp();
  try {
    const d = deps(work);
    await withServer(d, async (base) => {
      let cfg = (await (await fetch(`${base}/api/news/config`)).json()) as NewsConfig;
      assert.equal(cfg.ai.apiKey, '');
      assert.equal(cfg.version, 3);

      const put = await fetch(`${base}/api/news/config`, {
        method: 'PUT',
        headers: JSON_HEADERS,
        body: JSON.stringify({
          ai: { provider: 'openai', model: 'mimo-v2.5-pro', apiKey: 'secret-123', apiKeyEnv: 'XIAOMI_API_KEY' },
          selection: { ai: ['R01'], techdev: [], bizvc: [], policy: [] },
        }),
      });
      assert.equal(put.status, 200);
      assert.deepEqual(await put.json(), { ok: true });

      cfg = (await (await fetch(`${base}/api/news/config`)).json()) as NewsConfig;
      assert.equal(cfg.ai.apiKey, NEWS_REDACTED);
      assert.equal(cfg.ai.model, 'mimo-v2.5-pro');
      assert.deepEqual(cfg.selection.ai, ['R01']);

      await fetch(`${base}/api/news/config`, {
        method: 'PUT',
        headers: JSON_HEADERS,
        body: JSON.stringify({ ai: { apiKey: NEWS_REDACTED, model: 'm2' } }),
      });
      const saved = JSON.parse(readFileSync(d.newsConfigPath as string, 'utf8')) as NewsConfig;
      assert.equal(saved.ai.apiKey, 'secret-123');
      assert.equal(saved.ai.model, 'm2');
    });
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});
