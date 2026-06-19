import { readFileSync } from 'node:fs';
import type {
  NewsDomainId,
  NewsLanguage,
  NewsMarkdownTocItem,
  NewsPreviewResult,
  NewsRunState,
  NewsRunSummary,
} from './types.ts';
import { NEWS_DOMAIN_IDS } from './types.ts';

export type NewsPreviewReadResult =
  | { ok: true; value: NewsPreviewResult }
  | { ok: false; status: number; error: string };

export interface NewsPreviewSelector {
  domain?: string | null;
  language?: string | null;
}

const ANCHOR_RE = /<a\s+id=["']([^"']+)["']\s*><\/a>/i;
const ANCHOR_GLOBAL_RE = /<a\s+id=["'][^"']+["']\s*><\/a>/gi;
const HEADING_RE = /^(#{1,3})\s+(.+?)\s*$/;

export function readNewsRunPreview(run: NewsRunState, selector: NewsPreviewSelector = {}): NewsPreviewReadResult {
  if (run.status !== 'succeeded') {
    return { ok: false, status: 409, error: `News run is not ready for preview: ${run.status}` };
  }

  const domain = resolveDomain(run, selector.domain);
  if (!domain) {
    return { ok: false, status: 404, error: 'No summary is available for the requested domain.' };
  }
  const language = resolveLanguage(run, domain, selector.language);
  if (!language) {
    return { ok: false, status: 404, error: 'No summary is available for the requested language.' };
  }

  const summary = findSummary(run, domain, language);
  if (!summary) {
    return { ok: false, status: 404, error: `No ${domain}/${language} summary is available for this run.` };
  }
  if (!summary.summaryPath) {
    return { ok: false, status: 404, error: `The ${domain}/${language} summary path is not available yet.` };
  }

  try {
    const markdown = readFileSync(summary.summaryPath, 'utf8');
    return {
      ok: true,
      value: { runId: run.runId, domain, language, markdown, toc: extractMarkdownToc(markdown), summaryPath: summary.summaryPath },
    };
  } catch (err) {
    return { ok: false, status: 404, error: `Cannot read summary markdown: ${errorMessage(err)}` };
  }
}

export function extractMarkdownToc(markdown: string): NewsMarkdownTocItem[] {
  const toc: NewsMarkdownTocItem[] = [];
  const usedIds = new Set<string>();
  const lines = markdown.split(/\r?\n/);
  let pendingAnchor: string | undefined;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const anchor = line.match(ANCHOR_RE);
    let headingLine = line;
    if (anchor) {
      pendingAnchor = anchor[1].trim();
      headingLine = line.replace(ANCHOR_GLOBAL_RE, '').trim();
      if (!headingLine) continue;
    }

    const heading = headingLine.match(HEADING_RE);
    if (!heading) continue;

    const level = heading[1].length as 1 | 2 | 3;
    const title = cleanHeadingTitle(heading[2]);
    if (!title) continue;

    const baseId = pendingAnchor || slugHeading(title) || `heading-${i + 1}`;
    const id = uniqueId(baseId, usedIds);
    toc.push({ id, level, title, line: i + 1 });
    pendingAnchor = undefined;
  }

  return toc;
}

function resolveDomain(run: NewsRunState, requestedDomain?: string | null): NewsDomainId | undefined {
  if (requestedDomain) {
    if (!isDomainId(requestedDomain)) return undefined;
    return run.summaries.some((s) => s.domain === requestedDomain) ? requestedDomain : undefined;
  }
  return run.summaries[0]?.domain;
}

function resolveLanguage(run: NewsRunState, domain: NewsDomainId, requestedLanguage?: string | null): NewsLanguage | undefined {
  if (requestedLanguage) return isNewsLanguage(requestedLanguage) ? requestedLanguage : undefined;
  return run.summaries.find((s) => s.domain === domain)?.language;
}

function findSummary(run: NewsRunState, domain: NewsDomainId, language: NewsLanguage): NewsRunSummary | undefined {
  return run.summaries.find((summary) => summary.domain === domain && summary.language === language);
}

function isDomainId(v: string): v is NewsDomainId {
  return NEWS_DOMAIN_IDS.includes(v as NewsDomainId);
}

function isNewsLanguage(v: string): v is NewsLanguage {
  return v === 'zh' || v === 'en';
}

function cleanHeadingTitle(raw: string): string {
  return raw
    .replace(ANCHOR_GLOBAL_RE, '')
    .replace(/\s+#+\s*$/, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[`*_~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function slugHeading(title: string): string {
  const slug = title
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^\p{Letter}\p{Number}]+/gu, '-')
    .replace(/^-+|-+$/g, '');
  return slug ? `heading-${slug}` : '';
}

function uniqueId(baseId: string, usedIds: Set<string>): string {
  let id = baseId;
  let n = 2;
  while (usedIds.has(id)) {
    id = `${baseId}-${n}`;
    n++;
  }
  usedIds.add(id);
  return id;
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
