import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defaultNewsConfig } from '../src/news/config.ts';
import { saveNewsRunSummary } from '../src/news/save.ts';
import type { NewsRunState, NewsRunSummary } from '../src/news/types.ts';

function tmp(): string {
  return mkdtempSync(join(tmpdir(), 'aida-news-save-'));
}

function makeRun(work: string, summaries: NewsRunSummary[]): NewsRunState {
  return {
    runId: 'news-test',
    status: 'succeeded',
    stage: 'done',
    progress: 100,
    request: { domains: ['ai'], hours: 24, languages: ['zh'], threshold: 6, enrich: true, topicDedup: true, timeoutMinutes: 10, maxItemsForAi: 60, maxItemsForEnrich: 10 },
    logs: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    horizonRunIds: { ai: 'h-ai' },
    summaryLanguages: [...new Set(summaries.map((s) => s.language))],
    summaries,
  };
}

const FIXED = new Date(2026, 5, 5); // 2026-06-05（本地时间）

test('saveNewsRunSummary: saves Horizon markdown verbatim, named 日期_领域名 (#8/#9)', () => {
  const work = tmp();
  try {
    const md = '# 标题\n\n<a id="item-1"></a>\n## 某条资讯\n\nwhats_new 内容。\n\n标签：#AI\n';
    const summaryPath = join(work, 'summary.md');
    writeFileSync(summaryPath, md, 'utf8');

    const cfg = defaultNewsConfig();
    cfg.saveDir = join(work, 'out');
    const run = makeRun(work, [{ domain: 'ai', language: 'zh', summaryPath, itemsUsed: 1 }]);

    const result = saveNewsRunSummary(run, cfg, {}, { now: FIXED });
    assert.ok(result.ok);
    if (!result.ok) return;
    assert.equal(result.value.files.length, 1);
    assert.equal(result.value.files[0].domain, 'ai');
    assert.match(result.value.files[0].path, /20260605_AI人工智能\.md$/);
    // 逐字一致：不分类、不注入正文
    assert.equal(readFileSync(result.value.files[0].path, 'utf8'), md);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});

test('saveNewsRunSummary: only writes selected domains, never unselected ones (#8)', () => {
  const work = tmp();
  try {
    const aiPath = join(work, 'ai.md');
    const tdPath = join(work, 'td.md');
    writeFileSync(aiPath, '# AI\n', 'utf8');
    writeFileSync(tdPath, '# Tech\n', 'utf8');
    const cfg = defaultNewsConfig();
    cfg.saveDir = join(work, 'out');
    const run = makeRun(work, [
      { domain: 'ai', language: 'zh', summaryPath: aiPath },
      { domain: 'techdev', language: 'zh', summaryPath: tdPath },
    ]);

    const result = saveNewsRunSummary(run, cfg, {}, { now: FIXED });
    assert.ok(result.ok);
    const names = readdirSync(join(work, 'out')).sort();
    assert.deepEqual(names, ['20260605_AI人工智能.md', '20260605_科技与开发.md']);
    // 没有“商业”“金融”等未选领域文件
    assert.ok(!names.some((n) => /商业|金融|政策|开源|安全|硬件/.test(n)));
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});

test('saveNewsRunSummary: appends language suffix only when run has multiple languages', () => {
  const work = tmp();
  try {
    const zh = join(work, 'zh.md');
    const en = join(work, 'en.md');
    writeFileSync(zh, 'zh', 'utf8');
    writeFileSync(en, 'en', 'utf8');
    const cfg = defaultNewsConfig();
    cfg.saveDir = join(work, 'out');
    const run = makeRun(work, [
      { domain: 'ai', language: 'zh', summaryPath: zh },
      { domain: 'ai', language: 'en', summaryPath: en },
    ]);

    const result = saveNewsRunSummary(run, cfg, {}, { now: FIXED });
    assert.ok(result.ok);
    const names = readdirSync(join(work, 'out')).sort();
    assert.deepEqual(names, ['20260605_AI人工智能_en.md', '20260605_AI人工智能_zh.md']);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});

test('saveNewsRunSummary: selector filters to one domain', () => {
  const work = tmp();
  try {
    const aiPath = join(work, 'ai.md');
    const tdPath = join(work, 'td.md');
    writeFileSync(aiPath, 'ai', 'utf8');
    writeFileSync(tdPath, 'td', 'utf8');
    const cfg = defaultNewsConfig();
    cfg.saveDir = join(work, 'out');
    const run = makeRun(work, [
      { domain: 'ai', language: 'zh', summaryPath: aiPath },
      { domain: 'techdev', language: 'zh', summaryPath: tdPath },
    ]);

    const result = saveNewsRunSummary(run, cfg, { domain: 'techdev' }, { now: FIXED });
    assert.ok(result.ok);
    if (!result.ok) return;
    assert.equal(result.value.files.length, 1);
    assert.equal(result.value.files[0].domain, 'techdev');
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});

test('saveNewsRunSummary: rejects runs that are not succeeded', () => {
  const work = tmp();
  try {
    const cfg = defaultNewsConfig();
    const run = makeRun(work, []);
    run.status = 'running';
    const result = saveNewsRunSummary(run, cfg, {}, { now: FIXED });
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.status, 409);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});
