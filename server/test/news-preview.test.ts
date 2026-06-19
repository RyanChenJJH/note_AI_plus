import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { extractMarkdownToc, readNewsRunPreview } from '../src/news/preview.ts';
import type { NewsRunState, NewsRunSummary } from '../src/news/types.ts';

function tmp(): string {
  return mkdtempSync(join(tmpdir(), 'aida-news-preview-'));
}

function makeRun(summaries: NewsRunSummary[], status: NewsRunState['status'] = 'succeeded'): NewsRunState {
  return {
    runId: 'news-test',
    status,
    stage: 'done',
    progress: 100,
    request: { domains: ['ai'], hours: 24, languages: ['zh'], threshold: 6, enrich: true, topicDedup: true, timeoutMinutes: 10, maxItemsForAi: 60, maxItemsForEnrich: 10 },
    logs: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    horizonRunIds: {},
    summaryLanguages: [...new Set(summaries.map((s) => s.language))],
    summaries,
  };
}

test('extractMarkdownToc: extracts headings and Horizon item anchors', () => {
  const markdown = ['# Horizon Daily', '', '<a id="item-1"></a>', '## [OpenAI updates](https://example.com/openai) 9/10', '### Why it matters', '## Plain Heading'].join('\n');
  const toc = extractMarkdownToc(markdown);
  assert.equal(toc[0].level, 1);
  assert.equal(toc[0].title, 'Horizon Daily');
  assert.equal(toc[1].id, 'item-1');
  assert.equal(toc[1].title, 'OpenAI updates 9/10');
  assert.equal(toc[2].level, 3);
});

test('readNewsRunPreview: defaults to first summary domain/language', () => {
  const work = tmp();
  try {
    const ai = join(work, 'ai.md');
    writeFileSync(ai, '# AI\n', 'utf8');
    const run = makeRun([{ domain: 'ai', language: 'zh', summaryPath: ai }]);
    const result = readNewsRunPreview(run, {});
    assert.ok(result.ok);
    if (!result.ok) return;
    assert.equal(result.value.domain, 'ai');
    assert.equal(result.value.language, 'zh');
    assert.equal(result.value.markdown, '# AI\n');
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});

test('readNewsRunPreview: selects the requested domain', () => {
  const work = tmp();
  try {
    const ai = join(work, 'ai.md');
    const td = join(work, 'td.md');
    writeFileSync(ai, 'ai-body', 'utf8');
    writeFileSync(td, 'td-body', 'utf8');
    const run = makeRun([
      { domain: 'ai', language: 'zh', summaryPath: ai },
      { domain: 'techdev', language: 'zh', summaryPath: td },
    ]);
    const result = readNewsRunPreview(run, { domain: 'techdev' });
    assert.ok(result.ok);
    if (!result.ok) return;
    assert.equal(result.value.domain, 'techdev');
    assert.equal(result.value.markdown, 'td-body');
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});

test('readNewsRunPreview: 409 when run is not succeeded; 404 for unknown domain', () => {
  const work = tmp();
  try {
    const ai = join(work, 'ai.md');
    writeFileSync(ai, 'x', 'utf8');
    const running = makeRun([{ domain: 'ai', language: 'zh', summaryPath: ai }], 'running');
    const r1 = readNewsRunPreview(running, {});
    assert.equal(r1.ok, false);
    if (!r1.ok) assert.equal(r1.status, 409);

    const done = makeRun([{ domain: 'ai', language: 'zh', summaryPath: ai }]);
    const r2 = readNewsRunPreview(done, { domain: 'policy' });
    assert.equal(r2.ok, false);
    if (!r2.ok) assert.equal(r2.status, 404);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});
