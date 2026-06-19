import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serverPort } from '../paths.ts';
import type {
  NewsCatalogSource,
  NewsConfig,
  NewsDomainId,
  NewsGithubRepoCatalogSource,
  NewsGithubUserCatalogSource,
  NewsHackerNewsCatalogSource,
  NewsLanguage,
  NewsOssInsightCatalogSource,
  NewsRedditSubCatalogSource,
  NewsRedditUserCatalogSource,
  NewsRssCatalogSource,
  NewsRunRequest,
  NewsTelegramCatalogSource,
  NewsTwitterCatalogSource,
} from './types.ts';

export type HorizonBridgeCommand =
  | 'validate'
  | 'fetch_items'
  | 'limit_stage'
  | 'score_items'
  | 'score_item'
  | 'mark_score_item_failed'
  | 'filter_items'
  | 'enrich_items'
  | 'generate_summary'
  | 'run_pipeline';

export interface HorizonBridgeError {
  code: string;
  message: string;
  details?: unknown;
}

export interface HorizonBridgeResponse<T = unknown> {
  ok: boolean;
  command: HorizonBridgeCommand;
  data?: T;
  error?: HorizonBridgeError;
  stderr?: string;
}

export interface HorizonValidateData {
  horizon_path: string;
  config_path: string;
  ai: { provider: string; model: string; languages: string[]; api_key_env: string };
  filtering: { ai_score_threshold: number; time_window_hours: number };
  enabled_sources: string[];
  selected_sources: string[];
  unknown_sources: string[];
  missing_env: string[];
  warnings: string[];
}

export interface HorizonRunPipelineData {
  run_id: string;
  fetch?: { fetched?: number; raw_before_merge?: number; source_counts?: Record<string, number> };
  score?: { scored?: number; above_threshold?: number };
  filter?: { kept?: number; threshold?: number; source_counts?: Record<string, number> };
  enrich?: { enriched?: number; citation_count?: number } | null;
  summaries?: Array<{ language?: string; summary_path?: string; items_used?: number }>;
  meta?: Record<string, unknown>;
}

export interface HorizonFetchItemsData {
  run_id: string;
  fetched?: number;
  raw_before_merge?: number;
  source_counts?: Record<string, number>;
}

export interface HorizonLimitStageData {
  run_id: string;
  stage: string;
  before: number;
  after: number;
  limit: number;
}

export interface HorizonScoreItemsData {
  run_id: string;
  scored?: number;
  above_threshold?: number;
}

export interface HorizonScoreItemData {
  run_id: string;
  index: number;
  total: number;
  scored: number;
  above_threshold?: number;
  score?: number;
  timed_out?: boolean;
  failed?: boolean;
  reason?: string;
}

export interface HorizonFilterItemsData {
  run_id: string;
  kept?: number;
  threshold?: number;
  source_counts?: Record<string, number>;
}

export interface HorizonEnrichItemsData {
  run_id: string;
  enriched?: number;
  citation_count?: number;
}

export interface HorizonGenerateSummaryData {
  run_id: string;
  language: string;
  source_stage?: string;
  total_fetched?: number;
  items_used?: number;
  summary_path?: string;
}

export interface HorizonBridgeRequest {
  command: HorizonBridgeCommand;
  payload: Record<string, unknown>;
  env?: Record<string, string>;
}

export type HorizonBridgeRunner = (
  request: HorizonBridgeRequest,
  options?: HorizonBridgeOptions,
) => Promise<HorizonBridgeResponse>;

export interface HorizonBridgeOptions {
  bridgePath?: string;
  pythonPath?: string;
  timeoutMs?: number;
  signal?: AbortSignal;
}

export interface HorizonValidateOptions extends HorizonBridgeOptions {
  runner?: HorizonBridgeRunner;
  checkEnv?: boolean;
}

export interface HorizonRunPipelineOptions extends HorizonBridgeOptions {
  runner?: HorizonBridgeRunner;
}

// —— catalog → Horizon 配置（按领域）——

/** 拼接 RSS 实际抓取 URL：direct 用 url，rsshub 用 baseUrl + path（#10）。 */
export interface ResolveRssUrlOptions {
  useRsshubProxy?: boolean;
  rsshubProxyBaseUrl?: string;
}

export function resolveRssUrl(source: NewsRssCatalogSource, rsshubBaseUrl: string, options: ResolveRssUrlOptions = {}): string {
  if (source.via === 'rsshub') {
    if (options.useRsshubProxy !== false) {
      const baseUrl = (options.rsshubProxyBaseUrl ?? defaultRsshubProxyBaseUrl()).replace(/\/+$/, '');
      return `${baseUrl}/api/news/feeds/${encodeURIComponent(source.id)}.xml`;
    }
    return `${rsshubBaseUrl.replace(/\/+$/, '')}${source.rsshubPath ?? ''}`;
  }
  return source.url ?? '';
}

export function defaultRsshubProxyBaseUrl(): string {
  return process.env.AIDA_NEWS_FEED_PROXY_BASE_URL?.trim() || `http://127.0.0.1:${serverPort()}`;
}

/** 取某领域下被勾选、且确实归属该领域的源（天然去重，#2）。 */
export function selectedSourcesForDomain(cfg: NewsConfig, domain: NewsDomainId): NewsCatalogSource[] {
  const ids = new Set(cfg.selection[domain] ?? []);
  return cfg.catalog.filter((s) => ids.has(s.id) && s.domains.includes(domain));
}

/** 该领域选中的源涉及的 Horizon 源类型集合（供 validate 使用）。 */
export function horizonSourceTypesForDomain(cfg: NewsConfig, domain: NewsDomainId): string[] {
  const out = new Set<string>();
  for (const s of selectedSourcesForDomain(cfg, domain)) {
    if (s.kind === 'rss') out.add('rss');
    else if (s.kind === 'github_user' || s.kind === 'github_repo') out.add('github');
    else if (s.kind === 'ossinsight') out.add('ossinsight');
    else if (s.kind === 'hackernews') out.add('hackernews');
    else if (s.kind === 'reddit_sub' || s.kind === 'reddit_user') out.add('reddit');
    else if (s.kind === 'telegram') out.add('telegram');
    else if (s.kind === 'twitter') out.add('twitter');
  }
  return [...out];
}

/** 该领域选中的源是否包含 RSSHub 桥接源（决定是否需要起容器，#12）。 */
export function domainNeedsRsshub(cfg: NewsConfig, domain: NewsDomainId): boolean {
  return selectedSourcesForDomain(cfg, domain).some((s) => s.kind === 'rss' && s.via === 'rsshub');
}

export function toHorizonConfig(cfg: NewsConfig, domain: NewsDomainId): Record<string, unknown> {
  const selected = selectedSourcesForDomain(cfg, domain);
  const rss = selected.filter(isRss).map((s) => ({
    name: s.name,
    url: resolveRssUrl(s, cfg.rsshub.baseUrl),
    enabled: true,
    category: domain,
  }));
  const github = [
    ...selected.filter(isGithubUser).map((s) => ({ type: 'user_events', username: s.username, enabled: true })),
    ...selected.filter(isGithubRepo).map((s) => ({ type: 'repo_releases', owner: s.owner, repo: s.repo, enabled: true })),
  ];
  const oss = selected.filter(isOss)[0];
  const hn = selected.filter(isHn)[0];
  const subs = selected.filter(isRedditSub);
  const redditUsers = selected.filter(isRedditUser);
  const channels = selected.filter(isTelegram);
  const twitterUsers = selected.filter(isTwitter);

  const ai: Record<string, unknown> = {
    provider: cfg.ai.provider,
    model: cfg.ai.model,
    api_key_env: cfg.ai.apiKeyEnv,
    temperature: cfg.ai.temperature,
    max_tokens: cfg.ai.maxTokens,
    throttle_sec: cfg.ai.throttleSec,
    analysis_concurrency: cfg.ai.analysisConcurrency,
    enrichment_concurrency: cfg.ai.enrichmentConcurrency,
    languages: cfg.ai.languages,
  };
  if (cfg.ai.baseUrl?.trim()) ai.base_url = cfg.ai.baseUrl.trim();

  return {
    version: '1.0',
    ai,
    sources: {
      github,
      hackernews: {
        enabled: Boolean(hn),
        fetch_top_stories: hn?.fetchTopStories ?? 30,
        min_score: hn?.minScore ?? 100,
      },
      rss,
      reddit: {
        enabled: subs.length > 0 || redditUsers.length > 0,
        subreddits: subs.map((s) => ({
          subreddit: s.subreddit,
          enabled: true,
          sort: s.sort,
          time_filter: s.timeFilter,
          fetch_limit: s.fetchLimit,
          min_score: s.minScore,
        })),
        users: redditUsers.map((s) => ({ username: s.username, enabled: true, sort: s.sort, fetch_limit: s.fetchLimit })),
        fetch_comments: cfg.reddit.fetchComments,
      },
      telegram: {
        enabled: channels.length > 0,
        channels: channels.map((s) => ({ channel: s.channel, enabled: true, fetch_limit: s.fetchLimit })),
      },
      twitter: {
        enabled: twitterUsers.length > 0,
        users: twitterUsers.map((s) => s.username),
        fetch_limit: cfg.twitter.fetchLimit,
        fetch_reply_text: cfg.twitter.fetchReplyText,
        max_replies_per_tweet: cfg.twitter.maxRepliesPerTweet,
        max_tweets_to_expand: cfg.twitter.maxTweetsToExpand,
        reply_min_likes: cfg.twitter.replyMinLikes,
        apify_token_env: twitterTokenEnv(cfg),
      },
      openbb: { enabled: false, fetch_filings: false, filings_provider: 'sec', watchlists: [] },
      ossinsight: oss
        ? {
            enabled: true,
            period: oss.period,
            languages: oss.languages,
            keywords: oss.keywords,
            min_stars: oss.minStars,
            max_items: oss.maxItems,
          }
        : { enabled: false, period: 'past_24_hours', languages: ['All'], keywords: [], min_stars: 5, max_items: 30 },
    },
    filtering: { ai_score_threshold: cfg.defaults.threshold, time_window_hours: 24 },
    webhook: { enabled: false, delivery: 'summary', platform: 'generic', layout: 'markdown' },
  };
}

/** 把某领域的 Horizon 配置写到 runtimeDir/config.<domain>.json，返回路径。 */
export function writeRuntimeHorizonConfig(cfg: NewsConfig, domain: NewsDomainId): string {
  mkdirSync(cfg.runtimeDir, { recursive: true });
  const path = join(cfg.runtimeDir, `config.${domain}.json`);
  writeFileSync(path, JSON.stringify(toHorizonConfig(cfg, domain), null, 2), 'utf8');
  return path;
}

export function buildSecretEnv(cfg: NewsConfig): Record<string, string> {
  const env: Record<string, string> = {};
  if (cfg.ai.apiKey.trim()) env[cfg.ai.apiKeyEnv] = cfg.ai.apiKey;
  if (cfg.twitter.apifyToken.trim()) env[twitterTokenEnv(cfg)] = cfg.twitter.apifyToken;
  return env;
}

function twitterTokenEnv(cfg: NewsConfig): string {
  return cfg.twitter.apifyTokenEnv.trim() || 'APIFY_TOKEN';
}

// —— 各阶段桥接调用（均按领域写配置）——

export async function validateHorizonConfig(
  cfg: NewsConfig,
  domain: NewsDomainId,
  opts: HorizonValidateOptions = {},
): Promise<HorizonBridgeResponse<HorizonValidateData>> {
  const configPath = writeRuntimeHorizonConfig(cfg, domain);
  const runner = opts.runner ?? runHorizonBridge;
  const sources = horizonSourceTypesForDomain(cfg, domain);
  const result = (await runner(
    {
      command: 'validate',
      payload: { horizonPath: cfg.horizonPath, configPath, sources, checkEnv: opts.checkEnv ?? true },
      env: buildSecretEnv(cfg),
    },
    opts,
  )) as HorizonBridgeResponse<HorizonValidateData>;
  return appendTwitterValidationDiagnostics(result, cfg, domain);
}

export async function fetchHorizonItems(
  cfg: NewsConfig,
  domain: NewsDomainId,
  req: NewsRunRequest,
  opts: HorizonRunPipelineOptions = {},
): Promise<HorizonBridgeResponse<HorizonFetchItemsData>> {
  const configPath = writeRuntimeHorizonConfig(cfg, domain);
  const runner = opts.runner ?? runHorizonBridge;
  return runner(
    {
      command: 'fetch_items',
      payload: { horizonPath: cfg.horizonPath, configPath, hours: req.hours, sources: horizonSourceTypesForDomain(cfg, domain) },
      env: buildSecretEnv(cfg),
    },
    opts,
  ) as Promise<HorizonBridgeResponse<HorizonFetchItemsData>>;
}

export async function limitHorizonStage(
  cfg: NewsConfig,
  domain: NewsDomainId,
  runId: string,
  stage: string,
  limit: number,
  opts: HorizonRunPipelineOptions = {},
): Promise<HorizonBridgeResponse<HorizonLimitStageData>> {
  const configPath = writeRuntimeHorizonConfig(cfg, domain);
  const runner = opts.runner ?? runHorizonBridge;
  return runner(
    { command: 'limit_stage', payload: { horizonPath: cfg.horizonPath, configPath, runId, stage, limit }, env: buildSecretEnv(cfg) },
    opts,
  ) as Promise<HorizonBridgeResponse<HorizonLimitStageData>>;
}

export async function scoreHorizonItem(
  cfg: NewsConfig,
  domain: NewsDomainId,
  runId: string,
  index: number,
  opts: HorizonRunPipelineOptions = {},
): Promise<HorizonBridgeResponse<HorizonScoreItemData>> {
  const configPath = writeRuntimeHorizonConfig(cfg, domain);
  const runner = opts.runner ?? runHorizonBridge;
  return runner(
    { command: 'score_item', payload: { horizonPath: cfg.horizonPath, configPath, runId, sourceStage: 'raw', index }, env: buildSecretEnv(cfg) },
    opts,
  ) as Promise<HorizonBridgeResponse<HorizonScoreItemData>>;
}

export async function markHorizonScoreItemFailed(
  cfg: NewsConfig,
  domain: NewsDomainId,
  runId: string,
  index: number,
  reason: string,
  opts: HorizonRunPipelineOptions = {},
): Promise<HorizonBridgeResponse<HorizonScoreItemData>> {
  const configPath = writeRuntimeHorizonConfig(cfg, domain);
  const runner = opts.runner ?? runHorizonBridge;
  return runner(
    {
      command: 'mark_score_item_failed',
      payload: { horizonPath: cfg.horizonPath, configPath, runId, sourceStage: 'raw', index, reason },
      env: buildSecretEnv(cfg),
    },
    opts,
  ) as Promise<HorizonBridgeResponse<HorizonScoreItemData>>;
}

export async function filterHorizonItems(
  cfg: NewsConfig,
  domain: NewsDomainId,
  runId: string,
  req: NewsRunRequest,
  opts: HorizonRunPipelineOptions = {},
): Promise<HorizonBridgeResponse<HorizonFilterItemsData>> {
  const configPath = writeRuntimeHorizonConfig(cfg, domain);
  const runner = opts.runner ?? runHorizonBridge;
  return runner(
    {
      command: 'filter_items',
      payload: { horizonPath: cfg.horizonPath, configPath, runId, threshold: req.threshold, topicDedup: req.topicDedup },
      env: buildSecretEnv(cfg),
    },
    opts,
  ) as Promise<HorizonBridgeResponse<HorizonFilterItemsData>>;
}

export async function enrichHorizonItems(
  cfg: NewsConfig,
  domain: NewsDomainId,
  runId: string,
  opts: HorizonRunPipelineOptions = {},
): Promise<HorizonBridgeResponse<HorizonEnrichItemsData>> {
  const configPath = writeRuntimeHorizonConfig(cfg, domain);
  const runner = opts.runner ?? runHorizonBridge;
  return runner(
    { command: 'enrich_items', payload: { horizonPath: cfg.horizonPath, configPath, runId, sourceStage: 'filtered' }, env: buildSecretEnv(cfg) },
    opts,
  ) as Promise<HorizonBridgeResponse<HorizonEnrichItemsData>>;
}

export async function generateHorizonSummary(
  cfg: NewsConfig,
  domain: NewsDomainId,
  runId: string,
  language: NewsLanguage,
  sourceStage: string,
  opts: HorizonRunPipelineOptions = {},
): Promise<HorizonBridgeResponse<HorizonGenerateSummaryData>> {
  const configPath = writeRuntimeHorizonConfig(cfg, domain);
  const runner = opts.runner ?? runHorizonBridge;
  return runner(
    {
      command: 'generate_summary',
      payload: { horizonPath: cfg.horizonPath, configPath, runId, language, sourceStage, saveToHorizonData: false },
      env: buildSecretEnv(cfg),
    },
    opts,
  ) as Promise<HorizonBridgeResponse<HorizonGenerateSummaryData>>;
}

function appendTwitterValidationDiagnostics(
  result: HorizonBridgeResponse<HorizonValidateData>,
  cfg: NewsConfig,
  domain: NewsDomainId,
): HorizonBridgeResponse<HorizonValidateData> {
  if (!result.ok || !result.data) return result;
  const hasTwitter = selectedSourcesForDomain(cfg, domain).some((s) => s.kind === 'twitter');
  if (!hasTwitter) return result;

  const data: HorizonValidateData = {
    ...result.data,
    missing_env: [...new Set(result.data.missing_env ?? [])],
    warnings: [...new Set(result.data.warnings ?? [])],
  };
  const tokenEnv = twitterTokenEnv(cfg);
  const hasToken = Boolean(cfg.twitter.apifyToken.trim()) || Boolean(process.env[tokenEnv]?.trim());
  if (!hasToken) data.missing_env = [...new Set([...data.missing_env, tokenEnv])];
  return { ...result, data };
}

// —— 类型守卫 ——

function isRss(s: NewsCatalogSource): s is NewsRssCatalogSource {
  return s.kind === 'rss';
}
function isGithubUser(s: NewsCatalogSource): s is NewsGithubUserCatalogSource {
  return s.kind === 'github_user';
}
function isGithubRepo(s: NewsCatalogSource): s is NewsGithubRepoCatalogSource {
  return s.kind === 'github_repo';
}
function isOss(s: NewsCatalogSource): s is NewsOssInsightCatalogSource {
  return s.kind === 'ossinsight';
}
function isHn(s: NewsCatalogSource): s is NewsHackerNewsCatalogSource {
  return s.kind === 'hackernews';
}
function isRedditSub(s: NewsCatalogSource): s is NewsRedditSubCatalogSource {
  return s.kind === 'reddit_sub';
}
function isRedditUser(s: NewsCatalogSource): s is NewsRedditUserCatalogSource {
  return s.kind === 'reddit_user';
}
function isTelegram(s: NewsCatalogSource): s is NewsTelegramCatalogSource {
  return s.kind === 'telegram';
}
function isTwitter(s: NewsCatalogSource): s is NewsTwitterCatalogSource {
  return s.kind === 'twitter';
}

// —— Horizon 桥接进程运行器（逻辑保持不变）——

export async function runHorizonBridge(
  request: HorizonBridgeRequest,
  options: HorizonBridgeOptions = {},
): Promise<HorizonBridgeResponse> {
  const bridgePath = options.bridgePath ?? defaultBridgePath();
  const pythonPath = options.pythonPath ?? defaultPythonPath(String(request.payload.horizonPath ?? ''));
  const timeoutMs = options.timeoutMs ?? 0;

  let child: ReturnType<typeof spawn>;
  try {
    child = spawn(pythonPath, [bridgePath, request.command], {
      cwd: String(request.payload.horizonPath || process.cwd()),
      env: {
        ...process.env,
        PYTHONUTF8: '1',
        PYTHONIOENCODING: 'utf-8',
        PYTHONPATH: buildPythonPath(String(request.payload.horizonPath ?? ''), process.env.PYTHONPATH),
        ...request.env,
      },
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    });
  } catch (error) {
    return {
      ok: false,
      command: request.command,
      error: { code: 'HZ_BRIDGE_SPAWN_ERROR', message: error instanceof Error ? error.message : String(error) },
    };
  }

  const stdout: Buffer[] = [];
  const stderr: Buffer[] = [];
  let childError: Error | undefined;
  child.on('error', (error: Error) => {
    childError = error;
  });
  if (!child.stdout || !child.stderr || !child.stdin) {
    return {
      ok: false,
      command: request.command,
      error: { code: 'HZ_BRIDGE_SPAWN_ERROR', message: 'Bridge process stdio pipes were not available.' },
    };
  }
  child.stdout.on('data', (chunk: Buffer) => stdout.push(chunk));
  child.stderr.on('data', (chunk: Buffer) => stderr.push(chunk));
  try {
    child.stdin.end(JSON.stringify(request.payload));
  } catch (error) {
    childError = error instanceof Error ? error : new Error(String(error));
  }

  const exit = await waitForChild(child, timeoutMs, options.signal);
  const rawOut = Buffer.concat(stdout).toString('utf8').trim();
  const rawErr = Buffer.concat(stderr).toString('utf8').trim();
  if ((exit.timedOut || exit.aborted) && !rawOut) {
    return {
      ok: false,
      command: request.command,
      error: {
        code: exit.aborted ? 'HZ_BRIDGE_CANCELLED' : 'HZ_BRIDGE_TIMEOUT',
        message: exit.aborted ? 'Horizon bridge was cancelled.' : `Horizon bridge timed out after ${timeoutMs}ms.`,
        details: rawErr || undefined,
      },
      stderr: rawErr,
    };
  }
  if (childError && !rawOut) {
    return {
      ok: false,
      command: request.command,
      error: { code: 'HZ_BRIDGE_SPAWN_ERROR', message: childError.message, details: rawErr || undefined },
      stderr: rawErr,
    };
  }
  const parsed = parseBridgeJson(rawOut, request.command, rawErr);
  if (rawErr) parsed.stderr = rawErr;
  if (exit.code !== 0 && parsed.ok) {
    return {
      ok: false,
      command: request.command,
      error: { code: 'HZ_BRIDGE_EXITED', message: `Bridge exited with code ${exit.code}` },
      stderr: rawErr,
    };
  }
  return parsed;
}

function waitForChild(
  child: ReturnType<typeof spawn>,
  timeoutMs: number,
  signal?: AbortSignal,
): Promise<{ code: number | null; timedOut: boolean; aborted: boolean }> {
  return new Promise((resolve) => {
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const finish = (code: number | null, timedOut = false, aborted = false) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
      resolve({ code, timedOut, aborted });
    };
    const abort = () => {
      killProcessTree(child);
      finish(-1, false, true);
    };
    if (timeoutMs > 0) {
      timer = setTimeout(() => {
        killProcessTree(child);
        finish(-1, true, false);
      }, timeoutMs);
    }
    if (signal?.aborted) {
      abort();
      return;
    }
    signal?.addEventListener('abort', abort, { once: true });
    child.on('close', (code) => finish(code));
    child.on('error', () => finish(null));
  });
}

function killProcessTree(child: ReturnType<typeof spawn>): void {
  if (child.pid && process.platform === 'win32') {
    try {
      spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
      return;
    } catch {
      // Fall back to killing the direct child below.
    }
  }
  child.kill();
}

function parseBridgeJson(raw: string, command: HorizonBridgeCommand, stderr = ''): HorizonBridgeResponse {
  if (!raw) {
    return {
      ok: false,
      command,
      error: { code: 'HZ_BRIDGE_EMPTY_OUTPUT', message: 'Horizon bridge returned no JSON output.', details: stderr || undefined },
    };
  }
  try {
    const parsed = JSON.parse(raw) as HorizonBridgeResponse;
    if (typeof parsed.ok === 'boolean') return parsed;
  } catch {
    // handled below
  }
  return {
    ok: false,
    command,
    error: {
      code: 'HZ_BRIDGE_BAD_OUTPUT',
      message: 'Horizon bridge output is not valid JSON.',
      details: stderr ? { stdout: raw.slice(0, 1000), stderr } : raw.slice(0, 1000),
    },
  };
}

function defaultBridgePath(): string {
  return fileURLToPath(new URL('../../scripts/horizon_bridge.py', import.meta.url));
}

function defaultPythonPath(horizonPath: string): string {
  const explicit = process.env.AIDA_NEWS_BRIDGE_PYTHON;
  if (explicit) return explicit;
  const winVenv = join(horizonPath, '.venv', 'Scripts', 'python.exe');
  if (existsSync(winVenv)) return winVenv;
  const posixVenv = join(horizonPath, '.venv', 'bin', 'python');
  if (existsSync(posixVenv)) return posixVenv;
  return process.platform === 'win32' ? 'python' : 'python3';
}

function buildPythonPath(horizonPath: string, existing?: string): string {
  const parts: string[] = [];
  if (horizonPath) parts.push(horizonPath);
  const winSitePackages = join(horizonPath, '.venv', 'Lib', 'site-packages');
  if (existsSync(winSitePackages)) parts.push(winSitePackages);

  const posixLib = join(horizonPath, '.venv', 'lib');
  if (existsSync(posixLib)) {
    for (const name of readdirSync(posixLib)) {
      const candidate = join(posixLib, name, 'site-packages');
      if (name.startsWith('python') && existsSync(candidate)) parts.push(candidate);
    }
  }
  if (existing) parts.push(existing);
  return parts.join(delimiter);
}
