import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseSummaryItems } from '../src/news/original/summary-doc.ts';

// 两条资讯，结构对齐 Horizon 真实输出（标题链接 / 背景 / 参考链接 details / 社区讨论 / 标签）。
const TWO_ITEMS = `# Horizon 每日速递 - 2026-06-20

> 从 2 条内容中筛选出 2 条重要资讯。

---

1. [标题A](#item-1) ⭐️ 9.0/10
2. [标题B](#item-2) ⭐️ 5.0/10

---

<a id="item-1"></a>
## [标题A](https://example.com/a) ⭐️ 9.0/10

摘要A。

rss · Source · 6月17日 10:00

**背景**: 背景A。

<details><summary>参考链接</summary>
<ul>
<li><a href="https://ref.com/a">Ref A</a></li>
</ul>
</details>

**标签**: \`#AI\`, \`#x\`

---

<a id="item-2"></a>
## [标题B](https://example.com/b) ⭐️ 5.0/10

摘要B。

rss · Source · 6月16日 00:00

**背景**: 背景B。

<details><summary>参考链接</summary>
<ul>
<li><a href="https://ref.com/b">Ref B</a></li>
</ul>
</details>

**社区讨论**: 讨论B。

**标签**: \`#B\`

---
`;

// 一条没有 **标签** 行的资讯（注入点应退回到该条收尾 ---）。
const NO_TAGS = `<a id="item-1"></a>
## [无标签标题](https://example.com/x) ⭐️ 7.0/10

摘要X。

**背景**: 背景X。

---
`;

test('parseSummaryItems: 切分出每条资讯并保留顺序与锚点', () => {
  const items = parseSummaryItems(TWO_ITEMS);
  assert.equal(items.length, 2);
  assert.equal(items[0].index, 1);
  assert.equal(items[0].anchorId, 'item-1');
  assert.equal(items[1].index, 2);
  assert.equal(items[1].anchorId, 'item-2');
});

test('parseSummaryItems: 从标题 H2 提取原文 URL 与标题文字', () => {
  const items = parseSummaryItems(TWO_ITEMS);
  assert.equal(items[0].originalUrl, 'https://example.com/a');
  assert.equal(items[0].title, '标题A');
  assert.equal(items[1].originalUrl, 'https://example.com/b');
});

test('parseSummaryItems: 注入点落在 **标签** 行之前', () => {
  const items = parseSummaryItems(TWO_ITEMS);
  assert.ok(TWO_ITEMS.slice(items[0].insertOffset).startsWith('**标签**'));
});

test('parseSummaryItems: 含社区讨论时仍插在标签前（社区讨论之后）', () => {
  const items = parseSummaryItems(TWO_ITEMS);
  const tail = TWO_ITEMS.slice(items[1].insertOffset);
  assert.ok(tail.startsWith('**标签**'));
  // 参考链接在注入点之前，社区讨论也在注入点之前 → 原文落在参考链接与标签之间。
  const head = TWO_ITEMS.slice(0, items[1].insertOffset);
  assert.ok(head.includes('参考链接'));
  assert.ok(head.includes('社区讨论'));
});

test('parseSummaryItems: 缺少标签行时注入点退回到收尾分隔线', () => {
  const items = parseSummaryItems(NO_TAGS);
  assert.equal(items.length, 1);
  assert.equal(items[0].originalUrl, 'https://example.com/x');
  assert.ok(NO_TAGS.slice(items[0].insertOffset).startsWith('---'));
});

test('parseSummaryItems: 顶部目录里的 (#item-1) 链接不被当作资讯条目', () => {
  const items = parseSummaryItems(TWO_ITEMS);
  // 只识别真正的 <a id="item-N"> 锚点，目录中的 [..](#item-1) 不计入。
  assert.equal(items.length, 2);
});
