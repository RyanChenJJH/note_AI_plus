import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { isObject } from '../util.ts';
import { seedNewsCatalog } from './catalog.seed.ts';
import {
  NEWS_DOMAIN_IDS,
  NEWS_DOMAIN_NAMES,
  type NewsAiProvider,
  type NewsCatalogKind,
  type NewsCatalogSource,
  type NewsConfig,
  type NewsDomain,
  type NewsDomainId,
  type NewsLanguage,
  type NewsRssSourceNature,
  type NewsSelection,
} from './types.ts';

export const NEWS_REDACTED = '********';
export const DEFAULT_HORIZON_PATH = 'E:\\Work2\\AI_Work\\tool\\Horizon';
export const DEFAULT_NEWS_SAVE_DIR = 'E:\\Work2\\Obsidians_database\\00_资源库\\01_RSS订阅';
export const DEFAULT_RSSHUB_BASE_URL = 'http://localhost:1200';
export const DEFAULT_RSSHUB_PROJECT_PATH = 'E:\\Work2\\AI_Work\\tool\\RSSHub\\RSSHub';

const AI_PROVIDERS: NewsAiProvider[] = [
  'openai',
  'anthropic',
  'azure',
  'ali',
  'gemini',
  'doubao',
  'minimax',
  'deepseek',
  'ollama',
];
const LANGUAGES: NewsLanguage[] = ['zh', 'en'];
const CATALOG_KINDS: NewsCatalogKind[] = [
  'rss',
  'github_user',
  'github_repo',
  'ossinsight',
  'hackernews',
  'reddit_sub',
  'reddit_user',
  'telegram',
  'twitter',
];

export function emptyNewsSelection(): NewsSelection {
  return { ai: [], techdev: [], bizvc: [], policy: [] };
}

export function defaultNewsDomains(): NewsDomain[] {
  return NEWS_DOMAIN_IDS.map((id) => ({ id, name: NEWS_DOMAIN_NAMES[id], enabled: true }));
}

export function defaultNewsConfig(): NewsConfig {
  return {
    version: 3,
    horizonPath: process.env.AIDA_NEWS_HORIZON_PATH ?? DEFAULT_HORIZON_PATH,
    saveDir: process.env.AIDA_NEWS_SAVE_DIR ?? DEFAULT_NEWS_SAVE_DIR,
    runtimeDir: join(import.meta.dirname, '..', '..', 'data', 'news-runtime'),
    rsshub: {
      baseUrl: process.env.AIDA_NEWS_RSSHUB_URL ?? DEFAULT_RSSHUB_BASE_URL,
      projectPath: process.env.AIDA_NEWS_RSSHUB_PATH ?? DEFAULT_RSSHUB_PROJECT_PATH,
      autoStart: true,
    },
    ai: {
      provider: 'openai',
      model: 'gpt-4',
      baseUrl: '',
      apiKey: '',
      apiKeyEnv: 'HORIZON_UI_API_KEY',
      temperature: 0.3,
      maxTokens: 4096,
      throttleSec: 0,
      analysisConcurrency: 1,
      enrichmentConcurrency: 1,
      languages: ['zh'],
    },
    domains: defaultNewsDomains(),
    catalog: seedNewsCatalog(),
    selection: emptyNewsSelection(), // 默认全不勾（#7）
    twitter: {
      fetchLimit: 10,
      fetchReplyText: false,
      maxRepliesPerTweet: 3,
      maxTweetsToExpand: 10,
      replyMinLikes: 0,
      apifyToken: '',
      apifyTokenEnv: 'APIFY_TOKEN',
    },
    reddit: { fetchComments: 3 },
    defaults: {
      languages: ['zh'],
      threshold: 6,
      enrich: true,
      topicDedup: true,
      timeoutMinutes: 10,
      maxItemsForAi: 60,
      maxItemsForEnrich: 10,
    },
    originalText: {
      enabled: true, // 阶段12（已拍板）：默认开启原文抓取
      concurrency: 3,
      timeoutMs: 12000,
      maxChars: 0, // 0 = 不截断（已拍板：完整存档）
      minChars: 200,
    },
  };
}

export function loadNewsConfig(path: string): NewsConfig {
  const cfg = readNewsConfigOrDefault(path);
  if (process.env.AIDA_NEWS_HORIZON_PATH) cfg.horizonPath = process.env.AIDA_NEWS_HORIZON_PATH;
  if (process.env.AIDA_NEWS_SAVE_DIR) cfg.saveDir = process.env.AIDA_NEWS_SAVE_DIR;
  return cfg;
}

export function saveNewsConfig(path: string, cfg: NewsConfig): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(cfg, null, 2), 'utf8');
}

export function redactNewsConfig(cfg: NewsConfig): NewsConfig {
  const next = clone(cfg);
  next.ai.apiKey = cfg.ai.apiKey ? NEWS_REDACTED : '';
  next.twitter.apifyToken = cfg.twitter.apifyToken ? NEWS_REDACTED : '';
  return next;
}

export function mergeNewsConfig(old: NewsConfig, incoming: unknown): NewsConfig {
  if (!isObject(incoming)) return old;
  const next = clone(old);

  if (typeof incoming.horizonPath === 'string') next.horizonPath = incoming.horizonPath;
  if (typeof incoming.saveDir === 'string') next.saveDir = incoming.saveDir;
  if (typeof incoming.runtimeDir === 'string') next.runtimeDir = incoming.runtimeDir;

  if (isObject(incoming.rsshub)) {
    const r = incoming.rsshub;
    if (typeof r.baseUrl === 'string') next.rsshub.baseUrl = r.baseUrl.trim() || next.rsshub.baseUrl;
    if (typeof r.projectPath === 'string') next.rsshub.projectPath = r.projectPath;
    if (typeof r.autoStart === 'boolean') next.rsshub.autoStart = r.autoStart;
  }

  if (isObject(incoming.ai)) mergeAi(next, incoming.ai);
  if (isObject(incoming.twitter)) mergeTwitter(next, incoming.twitter);
  if (isObject(incoming.reddit) && typeof incoming.reddit.fetchComments === 'number') {
    next.reddit.fetchComments = clampInt(incoming.reddit.fetchComments, 0);
  }
  if (isObject(incoming.defaults)) mergeDefaults(next, incoming.defaults);
  if (isObject(incoming.originalText)) mergeOriginalText(next, incoming.originalText);
  if (Array.isArray(incoming.domains)) next.domains = coerceDomains(incoming.domains, next.domains);
  if (Array.isArray(incoming.catalog)) next.catalog = coerceCatalog(incoming.catalog, next.catalog);
  if (isObject(incoming.selection)) next.selection = coerceSelection(incoming.selection, next.catalog);

  return next;
}

function mergeOriginalText(next: NewsConfig, o: Record<string, unknown>): void {
  if (typeof o.enabled === 'boolean') next.originalText.enabled = o.enabled;
  if (typeof o.concurrency === 'number') next.originalText.concurrency = minOne(o.concurrency);
  if (typeof o.timeoutMs === 'number') next.originalText.timeoutMs = Math.max(1000, Math.floor(o.timeoutMs));
  if (typeof o.maxChars === 'number') next.originalText.maxChars = clampInt(o.maxChars, 0);
  if (typeof o.minChars === 'number') next.originalText.minChars = clampInt(o.minChars, 0);
}

function mergeAi(next: NewsConfig, ai: Record<string, unknown>): void {
  if (isProvider(ai.provider)) next.ai.provider = ai.provider;
  if (typeof ai.model === 'string') next.ai.model = ai.model;
  if (typeof ai.baseUrl === 'string') next.ai.baseUrl = ai.baseUrl;
  if (typeof ai.apiKey === 'string' && ai.apiKey !== NEWS_REDACTED) next.ai.apiKey = ai.apiKey;
  if (typeof ai.apiKeyEnv === 'string') next.ai.apiKeyEnv = ai.apiKeyEnv;
  if (typeof ai.temperature === 'number') next.ai.temperature = ai.temperature;
  if (typeof ai.maxTokens === 'number') next.ai.maxTokens = minOne(ai.maxTokens);
  if (typeof ai.throttleSec === 'number') next.ai.throttleSec = Math.max(0, ai.throttleSec);
  if (typeof ai.analysisConcurrency === 'number') next.ai.analysisConcurrency = minOne(ai.analysisConcurrency);
  if (typeof ai.enrichmentConcurrency === 'number') next.ai.enrichmentConcurrency = minOne(ai.enrichmentConcurrency);
  if (Array.isArray(ai.languages)) next.ai.languages = coerceLanguages(ai.languages, next.ai.languages);
}

function mergeTwitter(next: NewsConfig, tw: Record<string, unknown>): void {
  if (typeof tw.fetchLimit === 'number') next.twitter.fetchLimit = minOne(tw.fetchLimit);
  if (typeof tw.fetchReplyText === 'boolean') next.twitter.fetchReplyText = tw.fetchReplyText;
  if (typeof tw.maxRepliesPerTweet === 'number') next.twitter.maxRepliesPerTweet = minOne(tw.maxRepliesPerTweet);
  if (typeof tw.maxTweetsToExpand === 'number') next.twitter.maxTweetsToExpand = minOne(tw.maxTweetsToExpand);
  if (typeof tw.replyMinLikes === 'number') next.twitter.replyMinLikes = clampInt(tw.replyMinLikes, 0);
  if (typeof tw.apifyToken === 'string' && tw.apifyToken !== NEWS_REDACTED) next.twitter.apifyToken = tw.apifyToken;
  if (typeof tw.apifyTokenEnv === 'string') next.twitter.apifyTokenEnv = tw.apifyTokenEnv;
}

function mergeDefaults(next: NewsConfig, d: Record<string, unknown>): void {
  if (Array.isArray(d.languages)) next.defaults.languages = coerceLanguages(d.languages, next.defaults.languages);
  if (typeof d.threshold === 'number') next.defaults.threshold = clampNum(d.threshold, 0, 10);
  if (typeof d.enrich === 'boolean') next.defaults.enrich = d.enrich;
  if (typeof d.topicDedup === 'boolean') next.defaults.topicDedup = d.topicDedup;
  if (typeof d.timeoutMinutes === 'number') next.defaults.timeoutMinutes = minOne(d.timeoutMinutes);
  if (typeof d.maxItemsForAi === 'number') next.defaults.maxItemsForAi = minOne(d.maxItemsForAi);
  if (typeof d.maxItemsForEnrich === 'number') next.defaults.maxItemsForEnrich = minOne(d.maxItemsForEnrich);
}

function readNewsConfigOrDefault(path: string): NewsConfig {
  if (!existsSync(path)) return defaultNewsConfig();
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    console.warn(`[news-config] 无法解析，按默认处理：${path}`);
    return defaultNewsConfig();
  }
  if (!isObject(parsed)) {
    backupConfig(path, 'legacy');
    return defaultNewsConfig();
  }
  if (parsed.version === 3) return mergeNewsConfig(defaultNewsConfig(), parsed);
  if (parsed.version === 2) return migrateV2NewsConfig(path, parsed);

  backupConfig(path, 'v1');
  return defaultNewsConfig();
}

function migrateV2NewsConfig(path: string, parsed: Record<string, unknown>): NewsConfig {
  backupConfig(path, 'v2');
  const seed = defaultNewsConfig();
  return mergeNewsConfig(seed, {
    ...parsed,
    version: 3,
    domains: seed.domains,
    catalog: seed.catalog,
    selection: emptyNewsSelection(),
  });
}

function backupConfig(path: string, label: 'legacy' | 'v1' | 'v2'): void {
  try {
    const bak = join(dirname(path), `news-config.${label}.bak.json`);
    if (!existsSync(bak)) copyFileSync(path, bak);
    console.warn(`[news-config] 检测到旧版配置，已备份至 ${bak} 并按 v3 清单重建。`);
  } catch (err) {
    console.warn(`[news-config] 旧配置备份失败（忽略）：${err instanceof Error ? err.message : String(err)}`);
  }
}

// —— 校验/归一 ——

function coerceDomains(raw: unknown[], fallback: NewsDomain[]): NewsDomain[] {
  const byId = new Map(fallback.map((d) => [d.id, d]));
  for (const d of raw) {
    if (!isObject(d) || !isDomainId(d.id)) continue;
    const base = byId.get(d.id) ?? { id: d.id, name: NEWS_DOMAIN_NAMES[d.id], enabled: true };
    byId.set(d.id, {
      id: d.id,
      name: typeof d.name === 'string' && d.name.trim() ? d.name : base.name,
      enabled: typeof d.enabled === 'boolean' ? d.enabled : base.enabled,
    });
  }
  return NEWS_DOMAIN_IDS.map((id) => byId.get(id) ?? { id, name: NEWS_DOMAIN_NAMES[id], enabled: true });
}

function coerceCatalog(raw: unknown[], fallback: NewsCatalogSource[]): NewsCatalogSource[] {
  const seen = new Set<string>();
  const out: NewsCatalogSource[] = [];
  for (const item of raw) {
    const source = coerceSource(item);
    if (!source || seen.has(source.id)) continue;
    seen.add(source.id);
    out.push(source);
  }
  return out.length > 0 ? out : fallback;
}

function coerceSource(raw: unknown): NewsCatalogSource | null {
  if (!isObject(raw) || typeof raw.id !== 'string' || !raw.id.trim()) return null;
  if (typeof raw.kind !== 'string' || !CATALOG_KINDS.includes(raw.kind as NewsCatalogKind)) return null;
  const common = {
    id: raw.id.trim(),
    name: str(raw.name) || raw.id.trim(),
    description: str(raw.description),
    domains: coerceSourceDomains(raw.domains),
    custom: raw.custom === true ? true : undefined,
  };
  switch (raw.kind as NewsCatalogKind) {
    case 'rss': {
      const via = raw.via === 'rsshub' ? 'rsshub' : 'direct';
      if (via === 'rsshub' && !str(raw.rsshubPath)) return null;
      if (via === 'direct' && !str(raw.url)) return null;
      return {
        kind: 'rss',
        ...common,
        via,
        sourceNature: coerceRssSourceNature(raw.sourceNature),
        url: str(raw.url) || undefined,
        rsshubPath: str(raw.rsshubPath) || undefined,
      };
    }
    case 'github_user':
      return str(raw.username) ? { kind: 'github_user', ...common, username: str(raw.username), cnName: str(raw.cnName) || undefined, identity: str(raw.identity) || undefined } : null;
    case 'github_repo':
      return str(raw.owner) && str(raw.repo) ? { kind: 'github_repo', ...common, owner: str(raw.owner), repo: str(raw.repo) } : null;
    case 'ossinsight':
      return {
        kind: 'ossinsight',
        ...common,
        period: raw.period === 'past_28_days' ? 'past_28_days' : 'past_24_hours',
        languages: strArray(raw.languages, ['All']),
        keywords: strArray(raw.keywords, []),
        minStars: numOr(raw.minStars, 10),
        maxItems: minOne(numOr(raw.maxItems, 30)),
      };
    case 'hackernews':
      return { kind: 'hackernews', ...common, fetchTopStories: minOne(numOr(raw.fetchTopStories, 30)), minScore: clampInt(numOr(raw.minScore, 100), 0) };
    case 'reddit_sub':
      return str(raw.subreddit)
        ? {
            kind: 'reddit_sub',
            ...common,
            subreddit: str(raw.subreddit),
            sort: str(raw.sort) || 'hot',
            timeFilter: str(raw.timeFilter) || 'day',
            fetchLimit: minOne(numOr(raw.fetchLimit, 15)),
            minScore: clampInt(numOr(raw.minScore, 10), 0),
          }
        : null;
    case 'reddit_user':
      return str(raw.username) ? { kind: 'reddit_user', ...common, username: str(raw.username), sort: str(raw.sort) || 'new', fetchLimit: minOne(numOr(raw.fetchLimit, 10)) } : null;
    case 'telegram':
      return str(raw.channel) ? { kind: 'telegram', ...common, channel: str(raw.channel).replace(/^@+/, ''), fetchLimit: minOne(numOr(raw.fetchLimit, 20)) } : null;
    case 'twitter':
      return str(raw.username) ? { kind: 'twitter', ...common, username: str(raw.username).replace(/^@+/, ''), cnName: str(raw.cnName) || undefined, identity: str(raw.identity) || undefined } : null;
    default:
      return null;
  }
}

function coerceRssSourceNature(raw: unknown): NewsRssSourceNature {
  return raw === 'official' ? 'official' : 'third_party';
}

function coerceSelection(raw: Record<string, unknown>, catalog: NewsCatalogSource[]): NewsSelection {
  const validIds = new Set(catalog.map((s) => s.id));
  const selection = emptyNewsSelection();
  for (const domain of NEWS_DOMAIN_IDS) {
    const list = raw[domain];
    if (!Array.isArray(list)) continue;
    selection[domain] = [...new Set(list.filter((v): v is string => typeof v === 'string' && validIds.has(v)))];
  }
  return selection;
}

function coerceSourceDomains(raw: unknown): NewsDomainId[] {
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.filter(isDomainId))];
}

function coerceLanguages(raw: unknown[], fallback: NewsLanguage[]): NewsLanguage[] {
  const out = raw.filter((v): v is NewsLanguage => typeof v === 'string' && LANGUAGES.includes(v as NewsLanguage));
  return out.length > 0 ? [...new Set(out)] : fallback;
}

function isDomainId(v: unknown): v is NewsDomainId {
  return typeof v === 'string' && NEWS_DOMAIN_IDS.includes(v as NewsDomainId);
}

function isProvider(v: unknown): v is NewsAiProvider {
  return typeof v === 'string' && AI_PROVIDERS.includes(v as NewsAiProvider);
}

function str(v: unknown): string {
  return typeof v === 'string' ? v.trim() : '';
}

function strArray(raw: unknown, fallback: string[]): string[] {
  if (!Array.isArray(raw)) return fallback;
  const out = raw.filter((v): v is string => typeof v === 'string').map((v) => v.trim()).filter(Boolean);
  return out.length > 0 ? [...new Set(out)] : fallback;
}

function numOr(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

function clampNum(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

function clampInt(value: number, min: number): number {
  return Math.max(min, Math.floor(value));
}

function minOne(n: number): number {
  return Math.max(1, Math.floor(n));
}

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}
