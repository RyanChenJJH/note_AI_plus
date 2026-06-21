// 阶段 10 资讯模块共享类型（v3，与 server/src/news/types.ts 对齐）。

export type NewsLanguage = 'zh' | 'en';

export type NewsDomainId = 'ai' | 'techdev' | 'bizvc' | 'policy';

export type NewsAiProvider =
  | 'openai'
  | 'anthropic'
  | 'azure'
  | 'ali'
  | 'gemini'
  | 'doubao'
  | 'minimax'
  | 'deepseek'
  | 'ollama';

export interface NewsAiConfig {
  provider: NewsAiProvider;
  model: string;
  baseUrl?: string;
  apiKey: string;
  apiKeyEnv: string;
  temperature: number;
  maxTokens: number;
  throttleSec: number;
  analysisConcurrency: number;
  enrichmentConcurrency: number;
  languages: NewsLanguage[];
}

export interface NewsRunDefaults {
  languages: NewsLanguage[];
  threshold: number;
  enrich: boolean;
  topicDedup: boolean;
  timeoutMinutes: number;
  maxItemsForAi: number;
  maxItemsForEnrich: number;
}

export interface NewsRunRequest {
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

export type NewsRunStatus = 'queued' | 'running' | 'succeeded' | 'failed' | 'cancelled';

export interface NewsRunCreated {
  runId: string;
  status: NewsRunStatus;
}

export type NewsRunStage = 'validate' | 'fetch' | 'score' | 'filter' | 'enrich' | 'summarize' | 'done';

export interface NewsRunSummary {
  domain: NewsDomainId;
  language: NewsLanguage;
  summaryPath?: string;
  itemsUsed?: number;
}

export interface NewsRunState {
  runId: string;
  status: NewsRunStatus;
  stage: NewsRunStage;
  progress: number;
  request: NewsRunRequest;
  logs: string[];
  createdAt: string;
  updatedAt: string;
  stageStartedAt?: string;
  horizonRunIds: Partial<Record<NewsDomainId, string>>;
  summaryLanguages: NewsLanguage[];
  summaries: NewsRunSummary[];
  error?: string;
}

export interface NewsRunListResult {
  activeRun: NewsRunState | null;
  runs: NewsRunState[];
}

export interface NewsMarkdownTocItem {
  id: string;
  level: 1 | 2 | 3;
  title: string;
  line: number;
}

export interface NewsPreviewResult {
  runId: string;
  domain: NewsDomainId;
  language: NewsLanguage;
  markdown: string;
  toc: NewsMarkdownTocItem[];
  summaryPath?: string;
}

export interface NewsSavedFile {
  domain: NewsDomainId;
  language: NewsLanguage;
  path: string;
}

export interface NewsSaveResult {
  runId: string;
  paths: string[];
  files: NewsSavedFile[];
}

// —— 源目录（catalog）——

export type NewsCatalogKind =
  | 'rss'
  | 'github_user'
  | 'github_repo'
  | 'ossinsight'
  | 'hackernews'
  | 'reddit_sub'
  | 'reddit_user'
  | 'telegram'
  | 'twitter';

export type NewsRssSourceNature = 'official' | 'third_party';

export interface NewsCatalogCommon {
  id: string;
  name: string;
  description: string;
  domains: NewsDomainId[];
  custom?: boolean;
}

export interface NewsRssCatalogSource extends NewsCatalogCommon {
  kind: 'rss';
  via: 'direct' | 'rsshub';
  sourceNature: NewsRssSourceNature;
  url?: string;
  rsshubPath?: string;
}
export interface NewsGithubUserCatalogSource extends NewsCatalogCommon {
  kind: 'github_user';
  username: string;
  cnName?: string;
  identity?: string;
}
export interface NewsGithubRepoCatalogSource extends NewsCatalogCommon {
  kind: 'github_repo';
  owner: string;
  repo: string;
}
export interface NewsOssInsightCatalogSource extends NewsCatalogCommon {
  kind: 'ossinsight';
  period: 'past_24_hours' | 'past_28_days';
  languages: string[];
  keywords: string[];
  minStars: number;
  maxItems: number;
}
export interface NewsHackerNewsCatalogSource extends NewsCatalogCommon {
  kind: 'hackernews';
  fetchTopStories: number;
  minScore: number;
}
export interface NewsRedditSubCatalogSource extends NewsCatalogCommon {
  kind: 'reddit_sub';
  subreddit: string;
  sort: string;
  timeFilter: string;
  fetchLimit: number;
  minScore: number;
}
export interface NewsRedditUserCatalogSource extends NewsCatalogCommon {
  kind: 'reddit_user';
  username: string;
  sort: string;
  fetchLimit: number;
}
export interface NewsTelegramCatalogSource extends NewsCatalogCommon {
  kind: 'telegram';
  channel: string;
  fetchLimit: number;
}
export interface NewsTwitterCatalogSource extends NewsCatalogCommon {
  kind: 'twitter';
  username: string;
  cnName?: string;
  identity?: string;
}

export type NewsCatalogSource =
  | NewsRssCatalogSource
  | NewsGithubUserCatalogSource
  | NewsGithubRepoCatalogSource
  | NewsOssInsightCatalogSource
  | NewsHackerNewsCatalogSource
  | NewsRedditSubCatalogSource
  | NewsRedditUserCatalogSource
  | NewsTelegramCatalogSource
  | NewsTwitterCatalogSource;

export type NewsSelection = Record<NewsDomainId, string[]>;

export interface NewsDomain {
  id: NewsDomainId;
  name: string;
  enabled: boolean;
}

export interface NewsRsshubConfig {
  baseUrl: string;
  projectPath: string;
  autoStart: boolean;
}

export interface NewsTwitterSettings {
  fetchLimit: number;
  fetchReplyText: boolean;
  maxRepliesPerTweet: number;
  maxTweetsToExpand: number;
  replyMinLikes: number;
  apifyToken: string;
  apifyTokenEnv: string;
}

export interface NewsRedditSettings {
  fetchComments: number;
}

/** 阶段 12：资讯原文抓取归档参数（与 server/src/news/types.ts 对齐）。 */
export interface NewsOriginalTextConfig {
  enabled: boolean;
  concurrency: number;
  timeoutMs: number;
  maxChars: number;
  minChars: number;
}

export interface NewsConfig {
  version: 3;
  horizonPath: string;
  saveDir: string;
  runtimeDir: string;
  rsshub: NewsRsshubConfig;
  ai: NewsAiConfig;
  domains: NewsDomain[];
  catalog: NewsCatalogSource[];
  selection: NewsSelection;
  twitter: NewsTwitterSettings;
  reddit: NewsRedditSettings;
  defaults: NewsRunDefaults;
  originalText: NewsOriginalTextConfig;
}

export const NEWS_DOMAIN_IDS: NewsDomainId[] = ['ai', 'techdev', 'bizvc', 'policy'];

export const NEWS_DOMAIN_NAMES: Record<NewsDomainId, string> = {
  ai: 'AI人工智能',
  techdev: '科技与开发',
  bizvc: '商业与创投',
  policy: '时事与政策',
};
