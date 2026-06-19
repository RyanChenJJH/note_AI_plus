// 阶段 10：使用界面运行草稿（v3，领域驱动；来源由设置中的 selection 决定）。
import type { NewsCatalogSource, NewsConfig, NewsDomainId, NewsLanguage, NewsRunRequest } from './newsTypes.ts';
import { NEWS_DOMAIN_IDS } from './newsTypes.ts';

export interface NewsRunDraft {
  domains: NewsDomainId[];
  hours: 24 | 48 | 168;
  languages: NewsLanguage[];
  threshold: number;
  enrich: boolean;
  topicDedup: boolean;
  timeoutMinutes: number;
  maxItemsForAi: number;
  maxItemsForEnrich: number;
}

export interface NewsRunEstimate {
  estimatedItems: number;
  scoringCalls: number;
  enrichmentCalls: number;
  totalCalls: number;
  worstCaseCalls: number;
  highRisk: boolean;
}

/** 某领域下被勾选、且确实归属该领域的源（与后端一致，天然去重）。 */
export function selectedSourcesForDomain(cfg: NewsConfig, domain: NewsDomainId): NewsCatalogSource[] {
  const ids = new Set(cfg.selection[domain] ?? []);
  return cfg.catalog.filter((s) => ids.has(s.id) && s.domains.includes(domain));
}

/** 已勾选来源的可运行领域（启用 + 至少一个来源）。 */
export function runnableDomains(cfg: NewsConfig): NewsDomainId[] {
  return cfg.domains.filter((d) => d.enabled && selectedSourcesForDomain(cfg, d.id).length > 0).map((d) => d.id);
}

export function createInitialNewsRunDraft(cfg: NewsConfig): NewsRunDraft {
  return {
    domains: runnableDomains(cfg), // 配置好来源的领域默认选中
    hours: 24,
    languages: nonEmpty(cfg.defaults.languages, cfg.ai.languages.length > 0 ? cfg.ai.languages : ['zh']),
    threshold: cfg.defaults.threshold,
    enrich: cfg.defaults.enrich,
    topicDedup: cfg.defaults.topicDedup,
    timeoutMinutes: positiveInt(cfg.defaults.timeoutMinutes, 10),
    maxItemsForAi: positiveInt(cfg.defaults.maxItemsForAi, 60),
    maxItemsForEnrich: positiveInt(cfg.defaults.maxItemsForEnrich, 10),
  };
}

export function createNewsRunDraftFromRequest(request: NewsRunRequest): NewsRunDraft {
  return {
    domains: [...request.domains],
    hours: request.hours,
    languages: [...request.languages],
    threshold: request.threshold,
    enrich: request.enrich,
    topicDedup: request.topicDedup,
    timeoutMinutes: positiveInt(request.timeoutMinutes, 10),
    maxItemsForAi: positiveInt(request.maxItemsForAi, 60),
    maxItemsForEnrich: positiveInt(request.maxItemsForEnrich, 10),
  };
}

export function sanitizeNewsRunDraftForConfig(raw: Partial<NewsRunDraft>, cfg: NewsConfig): NewsRunDraft {
  const fallback = createInitialNewsRunDraft(cfg);
  const runnable = new Set(runnableDomains(cfg));
  return {
    domains: unique(stringArray(raw.domains)).filter((d): d is NewsDomainId => isDomain(d) && runnable.has(d)),
    hours: isRunHours(raw.hours) ? raw.hours : fallback.hours,
    languages: nonEmpty(unique(stringArray(raw.languages)).filter((l): l is NewsLanguage => isLanguage(l)), fallback.languages),
    threshold: typeof raw.threshold === 'number' ? clamp(raw.threshold, 0, 10) : fallback.threshold,
    enrich: typeof raw.enrich === 'boolean' ? raw.enrich : fallback.enrich,
    topicDedup: typeof raw.topicDedup === 'boolean' ? raw.topicDedup : fallback.topicDedup,
    timeoutMinutes: typeof raw.timeoutMinutes === 'number' ? positiveInt(raw.timeoutMinutes, fallback.timeoutMinutes) : fallback.timeoutMinutes,
    maxItemsForAi: typeof raw.maxItemsForAi === 'number' ? positiveInt(raw.maxItemsForAi, fallback.maxItemsForAi) : fallback.maxItemsForAi,
    maxItemsForEnrich: typeof raw.maxItemsForEnrich === 'number' ? positiveInt(raw.maxItemsForEnrich, fallback.maxItemsForEnrich) : fallback.maxItemsForEnrich,
  };
}

export function toNewsRunRequest(draft: NewsRunDraft): NewsRunRequest {
  return {
    domains: unique(draft.domains),
    hours: draft.hours,
    languages: nonEmpty(unique(draft.languages), ['zh']),
    threshold: clamp(draft.threshold, 0, 10),
    enrich: draft.enrich,
    topicDedup: draft.topicDedup,
    timeoutMinutes: positiveInt(draft.timeoutMinutes, 10),
    maxItemsForAi: positiveInt(draft.maxItemsForAi, 60),
    maxItemsForEnrich: positiveInt(draft.maxItemsForEnrich, 10),
  };
}

function estimateDomainItems(cfg: NewsConfig, domain: NewsDomainId): number {
  let items = 0;
  for (const s of selectedSourcesForDomain(cfg, domain)) {
    switch (s.kind) {
      case 'rss':
        items += 12;
        break;
      case 'github_user':
      case 'github_repo':
        items += 5;
        break;
      case 'ossinsight':
        items += s.maxItems;
        break;
      case 'hackernews':
        items += s.fetchTopStories;
        break;
      case 'reddit_sub':
      case 'reddit_user':
        items += s.fetchLimit;
        break;
      case 'telegram':
        items += s.fetchLimit;
        break;
      case 'twitter':
        items += cfg.twitter.fetchLimit;
        break;
    }
  }
  return items;
}

export function estimateNewsRun(cfg: NewsConfig, request: NewsRunRequest): NewsRunEstimate {
  let estimatedItems = 0;
  let scoringCalls = 0;
  let enrichmentCalls = 0;
  for (const domain of request.domains) {
    const domainItems = estimateDomainItems(cfg, domain);
    estimatedItems += domainItems;
    const scored = Math.min(domainItems, request.maxItemsForAi);
    scoringCalls += scored;
    if (request.enrich) {
      const important = Math.ceil(scored * 0.35);
      enrichmentCalls += Math.min(important, request.maxItemsForEnrich) * 2;
    }
  }
  const totalCalls = scoringCalls + enrichmentCalls;
  const hasHeavySource = request.domains.some((domain) =>
    selectedSourcesForDomain(cfg, domain).some((s) => s.kind === 'twitter' || s.kind === 'reddit_sub' || s.kind === 'reddit_user'),
  );
  return {
    estimatedItems,
    scoringCalls,
    enrichmentCalls,
    totalCalls,
    worstCaseCalls: totalCalls * 3,
    highRisk: totalCalls > 80 || request.domains.length > 1 || hasHeavySource,
  };
}

export function toggleRunOption<T extends string>(items: T[], value: T, minOne = false): T[] {
  const next = items.includes(value) ? items.filter((item) => item !== value) : [...items, value];
  return minOne && next.length === 0 ? items : next;
}

function nonEmpty<T>(items: T[], fallback: T[]): T[] {
  return items.length > 0 ? [...items] : [...fallback];
}

function unique<T>(items: T[]): T[] {
  return [...new Set(items)];
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

function isRunHours(value: unknown): value is 24 | 48 | 168 {
  return value === 24 || value === 48 || value === 168;
}

function isDomain(value: string): value is NewsDomainId {
  return (NEWS_DOMAIN_IDS as string[]).includes(value);
}

function isLanguage(value: string): value is NewsLanguage {
  return value === 'zh' || value === 'en';
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

function positiveInt(value: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.max(1, Math.floor(value));
}
