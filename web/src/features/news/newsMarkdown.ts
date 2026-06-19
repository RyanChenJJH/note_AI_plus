export type NewsMarkdownBlock =
  | { type: 'heading'; level: 1 | 2 | 3 | 4 | 5 | 6; text: string; line: number; anchor?: string }
  | { type: 'paragraph'; text: string; line: number }
  | { type: 'list'; ordered: boolean; items: string[]; line: number }
  | { type: 'quote'; text: string; line: number }
  | { type: 'code'; language?: string; code: string; line: number }
  | { type: 'rule'; line: number };

export type NewsMarkdownInlineToken =
  | { type: 'text'; text: string }
  | { type: 'code'; text: string }
  | { type: 'link'; text: string; href: string };

const ANCHOR_RE = /<a\s+id=["']([^"']+)["']\s*><\/a>/i;
const ANCHOR_GLOBAL_RE = /<a\s+id=["'][^"']+["']\s*><\/a>/gi;
const FENCE_RE = /^```([\w-]+)?\s*$/;
const HEADING_RE = /^(#{1,6})\s+(.+?)\s*$/;
const ORDERED_LIST_RE = /^\s*\d+[.)]\s+(.+)$/;
const UNORDERED_LIST_RE = /^\s*[-*+]\s+(.+)$/;
const QUOTE_RE = /^\s*>\s?(.*)$/;
const RULE_RE = /^\s*(-{3,}|\*{3,}|_{3,})\s*$/;
const INLINE_RE = /(`[^`]+`|\[([^\]]+)\]\(([^)\s]+)\))/g;

export function parseNewsMarkdown(markdown: string): NewsMarkdownBlock[] {
  const blocks: NewsMarkdownBlock[] = [];
  const lines = markdown.split(/\r?\n/);
  let i = 0;
  let pendingAnchor: string | undefined;

  while (i < lines.length) {
    const startLine = i + 1;
    const prepared = prepareLine(lines[i], pendingAnchor);
    pendingAnchor = prepared.pendingAnchor;
    const line = prepared.line;

    if (!line.trim()) {
      i++;
      continue;
    }

    const fence = line.match(FENCE_RE);
    if (fence) {
      const language = fence[1];
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !FENCE_RE.test(lines[i])) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      blocks.push({ type: 'code', language, code: codeLines.join('\n'), line: startLine });
      pendingAnchor = undefined;
      continue;
    }

    const heading = line.match(HEADING_RE);
    if (heading) {
      blocks.push({
        type: 'heading',
        level: heading[1].length as 1 | 2 | 3 | 4 | 5 | 6,
        text: plainMarkdownText(heading[2]),
        line: startLine,
        anchor: prepared.anchor,
      });
      pendingAnchor = undefined;
      i++;
      continue;
    }

    if (RULE_RE.test(line)) {
      blocks.push({ type: 'rule', line: startLine });
      i++;
      continue;
    }

    const unordered = line.match(UNORDERED_LIST_RE);
    const ordered = line.match(ORDERED_LIST_RE);
    if (unordered || ordered) {
      const list = collectList(lines, i, Boolean(ordered));
      blocks.push({ type: 'list', ordered: Boolean(ordered), items: list.items, line: startLine });
      i = list.nextIndex;
      pendingAnchor = undefined;
      continue;
    }

    const quote = line.match(QUOTE_RE);
    if (quote) {
      const collected: string[] = [quote[1]];
      i++;
      while (i < lines.length) {
        const next = stripAnchors(lines[i]).match(QUOTE_RE);
        if (!next) break;
        collected.push(next[1]);
        i++;
      }
      blocks.push({ type: 'quote', text: plainMarkdownText(collected.join(' ')), line: startLine });
      pendingAnchor = undefined;
      continue;
    }

    const paragraph: string[] = [line.trim()];
    i++;
    while (i < lines.length) {
      const next = stripAnchors(lines[i]).trim();
      if (!next || isBlockStart(next)) break;
      paragraph.push(next);
      i++;
    }
    blocks.push({ type: 'paragraph', text: paragraph.join(' '), line: startLine });
    pendingAnchor = undefined;
  }

  return blocks;
}

export function tokenizeMarkdownInline(text: string): NewsMarkdownInlineToken[] {
  const tokens: NewsMarkdownInlineToken[] = [];
  let lastIndex = 0;

  for (const match of text.matchAll(INLINE_RE)) {
    if (match.index === undefined) continue;
    if (match.index > lastIndex) {
      tokens.push({ type: 'text', text: cleanInlineText(text.slice(lastIndex, match.index)) });
    }

    const raw = match[0];
    if (raw.startsWith('`')) {
      tokens.push({ type: 'code', text: raw.slice(1, -1) });
    } else {
      tokens.push({ type: 'link', text: cleanInlineText(match[2]), href: match[3] });
    }
    lastIndex = match.index + raw.length;
  }

  if (lastIndex < text.length) {
    tokens.push({ type: 'text', text: cleanInlineText(text.slice(lastIndex)) });
  }

  return tokens.filter((token) => token.text.length > 0);
}

function prepareLine(raw: string, currentAnchor: string | undefined) {
  const anchor = raw.match(ANCHOR_RE)?.[1]?.trim() || currentAnchor;
  const line = stripAnchors(raw).trim();
  return { line, anchor, pendingAnchor: line ? undefined : anchor };
}

function collectList(lines: string[], startIndex: number, ordered: boolean) {
  const items: string[] = [];
  let i = startIndex;
  const re = ordered ? ORDERED_LIST_RE : UNORDERED_LIST_RE;

  while (i < lines.length) {
    const line = stripAnchors(lines[i]);
    const item = line.match(re);
    if (!item) break;
    items.push(plainMarkdownText(item[1]));
    i++;
  }

  return { items, nextIndex: i };
}

function isBlockStart(line: string): boolean {
  return (
    FENCE_RE.test(line) ||
    HEADING_RE.test(line) ||
    ORDERED_LIST_RE.test(line) ||
    UNORDERED_LIST_RE.test(line) ||
    QUOTE_RE.test(line) ||
    RULE_RE.test(line)
  );
}

function stripAnchors(line: string): string {
  return line.replace(ANCHOR_GLOBAL_RE, '');
}

function plainMarkdownText(text: string): string {
  return cleanInlineText(text.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/`([^`]+)`/g, '$1')).trim();
}

function cleanInlineText(text: string): string {
  return text
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/_([^_]+)_/g, '$1')
    .replace(/~~([^~]+)~~/g, '$1');
}
