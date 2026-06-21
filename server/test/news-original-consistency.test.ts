import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readNewsRunPreview } from '../src/news/preview.ts';
import { saveNewsRunSummary } from '../src/news/save.ts';
import { defaultNewsConfig } from '../src/news/config.ts';
import type { NewsRunState } from '../src/news/types.ts';

// 增强后的摘要（已含原文折叠块，位于参考链接与标签之间）。
const AUGMENTED = `# 速递

<a id="item-1"></a>
## [标题A](https://example.com/a) ⭐️ 9.0/10

摘要A。

<details><summary>参考链接</summary>
<ul><li><a href="https://ref.com/a">Ref A</a></li></ul>
</details>

<details><summary>原文</summary>

> 来源：https://example.com/a

正文内容第一段。

</details>

**标签**: \`#AI\`

---
`;

function runWith(summaryPath: string): NewsRunState {
  return {
    runId: 'news-x',
    status: 'succeeded',
    stage: 'done',
    progress: 100,
    request: {
      domains: ['ai'],
      hours: 24,
      languages: ['zh'],
      threshold: 6,
      enrich: false,
      topicDedup: true,
      timeoutMinutes: 10,
      maxItemsForAi: 60,
      maxItemsForEnrich: 10,
    },
    logs: [],
    createdAt: 'x',
    updatedAt: 'x',
    horizonRunIds: {},
    summaryLanguages: ['zh'],
    summaries: [{ domain: 'ai', language: 'zh', summaryPath }],
  };
}

test('一致性：预览读取增强摘要，含原文折叠块', () => {
  const work = mkdtempSync(join(tmpdir(), 'aida-orig-'));
  try {
    const path = join(work, 'sum.md');
    writeFileSync(path, AUGMENTED, 'utf8');
    const res = readNewsRunPreview(runWith(path));
    assert.equal(res.ok, true);
    if (res.ok) assert.match(res.value.markdown, /<summary>原文<\/summary>/);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});

test('一致性：保存的 md 含原文，且不重复注入（恰好一个原文块）', () => {
  const work = mkdtempSync(join(tmpdir(), 'aida-orig-'));
  try {
    const path = join(work, 'sum.md');
    writeFileSync(path, AUGMENTED, 'utf8');
    const cfg = defaultNewsConfig();
    cfg.saveDir = join(work, 'out');
    const res = saveNewsRunSummary(runWith(path), cfg);
    assert.equal(res.ok, true);
    if (res.ok) {
      const saved = readFileSync(res.value.files[0].path, 'utf8');
      assert.match(saved, /<summary>原文<\/summary>/);
      assert.equal((saved.match(/<summary>原文<\/summary>/g) ?? []).length, 1);
    }
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});
