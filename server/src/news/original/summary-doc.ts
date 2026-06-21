// 阶段 12：把 Horizon 生成的「每日速递」摘要 Markdown 解析为结构化资讯条目，
// 并给出「原文」块应插入的位置（参考链接之后、标签之前）。纯函数、不发网络。

export interface SummaryItem {
  /** 条目序号（来自 <a id="item-N">）。 */
  index: number;
  /** 锚点 id，如 "item-1"。 */
  anchorId: string;
  /** 资讯标题（H2 链接文字，已去除标记）。 */
  title: string;
  /** 标题指向的原文 URL；无法解析时为 null。 */
  originalUrl: string | null;
  /** 原文块插入的字符偏移：**标签** 行之前；无标签则该条收尾 --- 之前。 */
  insertOffset: number;
}

const ANCHOR_RE = /<a\s+id=["']item-(\d+)["']\s*><\/a>/gi;
const HEADING_LINK_RE = /^##\s+\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/m;
const HEADING_PLAIN_RE = /^##\s+(.+)$/m;
const TAGS_RE = /^\*\*标签\*\*/m;
const RULE_RE = /^---[ \t]*$/gm;

export function parseSummaryItems(markdown: string): SummaryItem[] {
  const anchors: Array<{ index: number; offset: number }> = [];
  for (const match of markdown.matchAll(ANCHOR_RE)) {
    anchors.push({ index: Number(match[1]), offset: match.index ?? 0 });
  }

  const items: SummaryItem[] = [];
  for (let i = 0; i < anchors.length; i += 1) {
    const start = anchors[i].offset;
    const end = i + 1 < anchors.length ? anchors[i + 1].offset : markdown.length;
    const span = markdown.slice(start, end);

    const { title, originalUrl } = parseHeading(span);
    const insertOffset = start + findInsertOffsetInSpan(span);
    items.push({ index: anchors[i].index, anchorId: `item-${anchors[i].index}`, title, originalUrl, insertOffset });
  }
  return items;
}

function parseHeading(span: string): { title: string; originalUrl: string | null } {
  const link = HEADING_LINK_RE.exec(span);
  if (link) return { title: cleanTitle(link[1]), originalUrl: link[2] };
  const plain = HEADING_PLAIN_RE.exec(span);
  if (plain) return { title: cleanTitle(stripScore(plain[1])), originalUrl: null };
  return { title: '', originalUrl: null };
}

function findInsertOffsetInSpan(span: string): number {
  const tags = TAGS_RE.exec(span);
  if (tags && tags.index !== undefined) return tags.index;

  let lastRule = -1;
  for (const match of span.matchAll(RULE_RE)) {
    if (match.index !== undefined) lastRule = match.index;
  }
  return lastRule >= 0 ? lastRule : span.length;
}

function stripScore(text: string): string {
  return text.replace(/\s*⭐️.*$/u, '').trim();
}

function cleanTitle(text: string): string {
  return text
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}
