// 阶段 10「资讯源官方分类」共享类型（v3）。详见 docs/AI资讯获取/22。
// v3 在 v2 的 catalog/selection 分离之上，为 RSS 源增加官方/第三方性质。

export type NewsLanguage = 'zh' | 'en';

/** 四大领域（与 20260604 清单一致）。 */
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

/** 运行默认值。注意 v2 去掉了 hours（时间范围仅在使用界面选择，见 #15）。 */
export interface NewsRunDefaults {
  languages: NewsLanguage[];
  threshold: number;
  enrich: boolean;
  topicDedup: boolean;
  timeoutMinutes: number;
  maxItemsForAi: number;
  maxItemsForEnrich: number;
}

/** 使用界面发起的运行请求（领域驱动；不再有 sourceTypes）。 */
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

export type NewsRunStage =
  | 'validate'
  | 'fetch'
  | 'score'
  | 'filter'
  | 'enrich'
  | 'summarize'
  | 'done';

/** 一份摘要 = 某领域 × 某语言。 */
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
  /** 每个领域对应一个 Horizon run id（领域 → run id）。 */
  horizonRunIds: Partial<Record<NewsDomainId, string>>;
  summaryLanguages: NewsLanguage[];
  summaries: NewsRunSummary[];
  error?: string;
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

/** 一份已保存文件 = 某领域 × 某语言。 */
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
  /** 稳定 id：复用清单编号（R01/C04/G02/T01/TG01…）；自定义源用 custom-<uuid>。 */
  id: string;
  name: string;
  /** 清单「说明」列（#3）。 */
  description: string;
  /** 归属领域（多领域；决定在哪些领域 Tab 显示）（#2）。 */
  domains: NewsDomainId[];
  /** 手动新增标记（#13）。 */
  custom?: boolean;
}

export interface NewsRssCatalogSource extends NewsCatalogCommon {
  kind: 'rss';
  /** direct=网站自带 RSS；rsshub=经 RSSHub 桥接（#10）。 */
  via: 'direct' | 'rsshub';
  /** 官方分类版清单中的「官方资讯来源 / 第三方资讯来源」。 */
  sourceNature: NewsRssSourceNature;
  url?: string; // via=direct
  rsshubPath?: string; // via=rsshub，如 '/anthropic/blog'，运行时拼 baseUrl
}

export interface NewsGithubUserCatalogSource extends NewsCatalogCommon {
  kind: 'github_user';
  username: string;
  cnName?: string; // 中文名（#4）
  identity?: string; // 身份（#4）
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
  cnName?: string; // 中文名（#4）
  identity?: string; // 身份（#4）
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

/** 各领域勾选的源 id 列表；默认全空（#7）。 */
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

/** Twitter/X 全局抓取参数（账号在 catalog，密钥与限额在此）。 */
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

/** 阶段 12：资讯原文抓取归档参数（详见 docs/AI资讯获取/24）。 */
export interface NewsOriginalTextConfig {
  /** 是否在摘要生成后抓取并注入每条资讯的原文。 */
  enabled: boolean;
  /** 并发抓取上限（>=1）。 */
  concurrency: number;
  /** 单条抓取超时（ms，>=1000）。 */
  timeoutMs: number;
  /** 原文最大字数；0 = 不截断（>=0）。 */
  maxChars: number;
  /** 正文短于此字数判为抓取失败，走占位兜底（>=0）。 */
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
  /** 阶段 12：资讯原文抓取归档配置。 */
  originalText: NewsOriginalTextConfig;
}

export const NEWS_DOMAIN_IDS: NewsDomainId[] = ['ai', 'techdev', 'bizvc', 'policy'];

export const NEWS_DOMAIN_NAMES: Record<NewsDomainId, string> = {
  ai: 'AI人工智能',
  techdev: '科技与开发',
  bizvc: '商业与创投',
  policy: '时事与政策',
};
