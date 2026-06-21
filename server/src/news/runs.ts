import { randomUUID } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isObject } from '../util.ts';
import {
  enrichHorizonItems,
  fetchHorizonItems,
  filterHorizonItems,
  generateHorizonSummary,
  limitHorizonStage,
  markHorizonScoreItemFailed,
  scoreHorizonItem,
  selectedSourcesForDomain,
  validateHorizonConfig,
} from './horizon.ts';
import type { HorizonBridgeOptions, HorizonBridgeRunner } from './horizon.ts';
import { domainNeedsRsshub } from './horizon.ts';
import { ensureRsshubUp, type EnsureRsshubOptions, type EnsureRsshubResult } from './rsshub.ts';
import { describeRsshubAdapter } from './rsshub-adapters.ts';
import { augmentSummaryFile } from './original/augment.ts';
import { NEWS_DOMAIN_IDS, NEWS_DOMAIN_NAMES } from './types.ts';
import type {
  NewsConfig,
  NewsDomainId,
  NewsLanguage,
  NewsRunRequest,
  NewsRunStage,
  NewsRunState,
  NewsRunSummary,
  NewsRunStatus,
} from './types.ts';

const RUN_HOURS = [24, 48, 168] as const;
const LANGUAGES: NewsLanguage[] = ['zh', 'en'];
const ACTIVE_STATUSES: NewsRunStatus[] = ['queued', 'running'];

export type EnsureRsshubFn = (cfg: NewsConfig, opts?: EnsureRsshubOptions) => Promise<EnsureRsshubResult>;

export interface NewsRunStartOptions extends HorizonBridgeOptions {
  runner?: HorizonBridgeRunner;
  /** 测试注入点：替换 RSSHub 就绪逻辑。 */
  ensureRsshub?: EnsureRsshubFn;
  /** 测试注入点：替换原文增强（阶段12）。 */
  augmentSummaryFile?: typeof augmentSummaryFile;
}

interface DomainOutcome {
  summaries: NewsRunSummary[];
  cancelled?: boolean;
  missingEnv?: string[];
  error?: string;
}

export class ActiveNewsRunError extends Error {
  activeRun: NewsRunState;

  constructor(activeRun: NewsRunState) {
    super(`已有资讯获取任务正在运行：${activeRun.runId}`);
    this.activeRun = activeRun;
  }
}

export class NewsRunStore {
  private runs = new Map<string, NewsRunState>();
  private controls = new Map<string, AbortController>();
  private hydratedDirs = new Set<string>();
  private persistDir: string | undefined;

  usePersistence(runtimeDir: string): void {
    const dir = join(runtimeDir, 'aida-runs');
    this.persistDir = dir;
    if (this.hydratedDirs.has(dir)) return;

    mkdirSync(dir, { recursive: true });
    for (const name of readdirSync(dir)) {
      if (!name.endsWith('.json')) continue;
      try {
        const parsed = JSON.parse(readFileSync(join(dir, name), 'utf8')) as unknown;
        if (!isObject(parsed) || typeof parsed.runId !== 'string') continue;
        const run = parsed as unknown as NewsRunState;
        if (isActiveStatus(run.status)) {
          run.status = 'failed';
          run.error = '服务已重启，原任务已中断';
          run.logs = Array.isArray(run.logs) ? run.logs : [];
          run.logs.push(`[${new Date().toISOString()}] 失败：服务已重启，原任务已中断`);
          run.updatedAt = new Date().toISOString();
        }
        this.runs.set(run.runId, run);
        this.persist(run);
      } catch {
        // Ignore broken history files; they should not block new runs.
      }
    }
    this.hydratedDirs.add(dir);
  }

  start(cfg: NewsConfig, rawRequest: unknown, opts: NewsRunStartOptions = {}): NewsRunState {
    this.usePersistence(cfg.runtimeDir);
    const active = this.active();
    if (active) throw new ActiveNewsRunError(active);

    const req = coerceNewsRunRequest(rawRequest, cfg);
    const now = new Date().toISOString();
    const run: NewsRunState = {
      runId: makeRunId(),
      status: 'queued',
      stage: 'validate',
      progress: 0,
      request: req,
      logs: [`[${now}] 已创建资讯获取任务；领域：${req.domains.map((d) => NEWS_DOMAIN_NAMES[d]).join('、') || '（无）'}`],
      createdAt: now,
      updatedAt: now,
      stageStartedAt: now,
      horizonRunIds: {},
      summaryLanguages: [],
      summaries: [],
    };
    this.runs.set(run.runId, run);
    this.persist(run);

    setTimeout(() => {
      void this.execute(run.runId, clone(cfg), req, opts);
    }, 0);

    return clone(run);
  }

  get(runId: string): NewsRunState | undefined {
    const run = this.runs.get(runId);
    return run ? clone(run) : undefined;
  }

  list(limit = 20): NewsRunState[] {
    return [...this.runs.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, limit).map(clone);
  }

  active(): NewsRunState | undefined {
    const run = [...this.runs.values()]
      .filter((item) => isActiveStatus(item.status))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    return run ? clone(run) : undefined;
  }

  cancel(runId: string, reason = '用户取消了资讯获取任务'): NewsRunState | undefined {
    const run = this.runs.get(runId);
    if (!run) return undefined;
    if (!isActiveStatus(run.status)) return clone(run);

    this.controls.get(runId)?.abort();
    run.status = 'cancelled';
    run.error = reason;
    this.log(run, `已取消：${reason}`);
    this.persist(run);
    return clone(run);
  }

  clear(): void {
    this.runs.clear();
    this.controls.clear();
  }

  private async execute(runId: string, cfg: NewsConfig, req: NewsRunRequest, opts: NewsRunStartOptions): Promise<void> {
    const run = this.runs.get(runId);
    if (!run) return;

    const controller = new AbortController();
    this.controls.set(runId, controller);

    try {
      const domains = req.domains.filter((domain) => selectedSourcesForDomain(cfg, domain).length > 0);
      const skipped = req.domains.filter((domain) => !domains.includes(domain));
      for (const domain of skipped) {
        this.log(run, `领域「${NEWS_DOMAIN_NAMES[domain]}」未勾选任何源，已跳过`);
      }
      if (domains.length === 0) {
        this.fail(run, '所选领域均未在设置中勾选任何来源，请先到资讯设置勾选来源后再试。');
        return;
      }

      const summaries: NewsRunSummary[] = [];
      for (let index = 0; index < domains.length; index += 1) {
        const domain = domains[index];
        const prog = (fraction: number) => Math.round(((index + clamp01(fraction)) / domains.length) * 100);
        const outcome = await this.runDomain(run, cfg, domain, req, controller, opts, prog);
        if (outcome.cancelled || this.isCancelled(run)) return;
        if (outcome.missingEnv && outcome.missingEnv.length > 0) {
          this.fail(run, `缺少必要环境变量：${outcome.missingEnv.join(', ')}（影响所有领域，已终止）`);
          return;
        }
        summaries.push(...outcome.summaries);
        if (outcome.error) this.log(run, `领域「${NEWS_DOMAIN_NAMES[domain]}」未完成：${outcome.error}`);
      }

      if (summaries.length === 0) {
        this.fail(run, '所有领域均未产出摘要（可能是来源无新内容或各领域均失败，详见日志）。');
        return;
      }

      run.summaries = summaries;
      run.summaryLanguages = [...new Set(summaries.map((s) => s.language))];
      this.setStage(run, 'done', 100, `运行完成；产出 ${summaries.length} 份摘要（领域 × 语言）`);
      run.status = 'succeeded';
      run.updatedAt = new Date().toISOString();
      this.persist(run);
    } catch (err) {
      if (!this.isCancelled(run)) this.fail(run, errorMessage(err));
    } finally {
      this.controls.delete(runId);
    }
  }

  /** 跑单个领域的完整管线，产出该领域的摘要（领域级容错，#2/D2）。 */
  private async runDomain(
    run: NewsRunState,
    cfg: NewsConfig,
    domain: NewsDomainId,
    req: NewsRunRequest,
    controller: AbortController,
    opts: NewsRunStartOptions,
    prog: (fraction: number) => number,
  ): Promise<DomainOutcome> {
    const label = NEWS_DOMAIN_NAMES[domain];
    const stageOptions = (): NewsRunStartOptions => ({
      runner: opts.runner,
      bridgePath: opts.bridgePath,
      pythonPath: opts.pythonPath,
      signal: controller.signal,
      timeoutMs: opts.timeoutMs,
    });

    // RSSHub 自动起容器（#12）
    if (domainNeedsRsshub(cfg, domain)) {
      this.setStage(run, 'validate', prog(0.02), `[${label}] 准备 RSSHub`);
      const ensure = opts.ensureRsshub ?? ensureRsshubUp;
      const result = await ensure(cfg, { signal: controller.signal });
      if (this.isCancelled(run)) return { summaries: [], cancelled: true };
      this.log(run, `[${label}] ${result.message}`);
      for (const source of selectedSourcesForDomain(cfg, domain)) {
        if (source.kind === 'rss' && source.via === 'rsshub') this.log(run, `[${label}] RSSHub 代理：${describeRsshubAdapter(source)}`);
      }
      if (!result.ok) this.log(run, `[${label}] RSSHub 服务不可用；RSSHub 源将通过本地代理尝试备用适配器，无适配器的源会返回空 RSS`);
    }

    this.setStage(run, 'validate', prog(0.05), `[${label}] 校验 Horizon 配置与模型环境`);
    const validate = await validateHorizonConfig(cfg, domain, stageOptions());
    if (this.isCancelled(run)) return { summaries: [], cancelled: true };
    if (!validate.ok) return { summaries: [], error: bridgeMessage(validate.error, 'Horizon 配置校验失败') };
    const missingEnv = validate.data?.missing_env ?? [];
    if (missingEnv.length > 0) return { summaries: [], missingEnv };
    for (const warning of validate.data?.warnings ?? []) this.log(run, `[${label}] 配置警告：${warning}`);

    this.setStage(run, 'fetch', prog(0.2), `[${label}] 抓取资讯源（近 ${req.hours} 小时）`);
    const fetch = await fetchHorizonItems(cfg, domain, req, stageOptions());
    if (this.isCancelled(run)) return { summaries: [], cancelled: true };
    if (!fetch.ok) return { summaries: [], error: bridgeMessage(fetch.error, 'Horizon 抓取失败') };
    const horizonRunId = typeof fetch.data?.run_id === 'string' ? fetch.data.run_id : undefined;
    if (!horizonRunId) return { summaries: [], error: 'Horizon 抓取未返回 run id' };
    run.horizonRunIds = { ...run.horizonRunIds, [domain]: horizonRunId };
    let fetched = numberOrUndefined(fetch.data?.fetched);
    if (fetched !== undefined) this.log(run, `[${label}] 抓取 ${fetched} 条`);

    if (fetched !== undefined && fetched > req.maxItemsForAi) {
      const limited = await limitHorizonStage(cfg, domain, horizonRunId, 'raw', req.maxItemsForAi, stageOptions());
      if (this.isCancelled(run)) return { summaries: [], cancelled: true };
      if (!limited.ok) return { summaries: [], error: bridgeMessage(limited.error, '限制评分条数失败') };
      this.log(run, `[${label}] 费用保护：评分输入从 ${limited.data?.before ?? fetched} 限制为 ${limited.data?.after ?? req.maxItemsForAi} 条`);
      fetched = numberOrUndefined(limited.data?.after) ?? req.maxItemsForAi;
    }

    const summaryStage = await this.scoreFilterEnrich(run, cfg, domain, req, horizonRunId, stageOptions, prog, fetched);
    if (summaryStage === null) return { summaries: [], cancelled: this.isCancelled(run) || undefined, error: this.isCancelled(run) ? undefined : '评分/筛选/富化阶段失败' };

    this.setStage(run, 'summarize', prog(0.92), `[${label}] 生成 Markdown 摘要`);
    const summaries: NewsRunSummary[] = [];
    for (const language of req.languages) {
      const summary = await generateHorizonSummary(cfg, domain, horizonRunId, language, summaryStage, stageOptions());
      if (this.isCancelled(run)) return { summaries, cancelled: true };
      if (!summary.ok) return { summaries, error: bridgeMessage(summary.error, 'Horizon 摘要生成失败') };
      let summaryPath = typeof summary.data?.summary_path === 'string' ? summary.data.summary_path : undefined;
      this.log(run, `[${label}] ${language} 摘要已生成${summary.data?.items_used !== undefined ? `（${summary.data.items_used} 条）` : ''}`);
      if (summaryPath && cfg.originalText.enabled) {
        summaryPath = await this.augmentOriginalText(run, cfg, domain, language, summaryPath, controller, opts);
        if (this.isCancelled(run)) return { summaries, cancelled: true };
      }
      summaries.push({ domain, language, summaryPath, itemsUsed: numberOrUndefined(summary.data?.items_used) });
    }
    return { summaries };
  }

  /** 阶段12：对某领域×语言的摘要做原文增强，summaryPath 改指增强文件；失败回退原文件。 */
  private async augmentOriginalText(
    run: NewsRunState,
    cfg: NewsConfig,
    domain: NewsDomainId,
    language: NewsLanguage,
    srcPath: string,
    controller: AbortController,
    opts: NewsRunStartOptions,
  ): Promise<string> {
    const label = NEWS_DOMAIN_NAMES[domain];
    const augment = opts.augmentSummaryFile ?? augmentSummaryFile;
    const destPath = join(cfg.runtimeDir, 'news-summaries', `${run.runId}_${domain}_${language}.md`);
    this.log(run, `[${label}] ${language} 开始抓取原文…`);
    try {
      const result = await augment(srcPath, destPath, {
        concurrency: cfg.originalText.concurrency,
        timeoutMs: cfg.originalText.timeoutMs,
        maxChars: cfg.originalText.maxChars,
        minChars: cfg.originalText.minChars,
        signal: controller.signal,
      });
      this.log(run, `[${label}] ${language} 原文增强完成：成功 ${result.fetched}/${result.total}，失败 ${result.failed}`);
      return result.path;
    } catch (err) {
      this.log(run, `[${label}] ${language} 原文增强失败，保留原摘要：${errorMessage(err)}`);
      return srcPath;
    }
  }

  /** 评分 → 筛选 → 富化；返回最终摘要来源阶段，失败/取消返回 null。 */
  private async scoreFilterEnrich(
    run: NewsRunState,
    cfg: NewsConfig,
    domain: NewsDomainId,
    req: NewsRunRequest,
    horizonRunId: string,
    stageOptions: () => NewsRunStartOptions,
    prog: (fraction: number) => number,
    knownScoreTotal: number | undefined,
  ): Promise<string | null> {
    const label = NEWS_DOMAIN_NAMES[domain];
    const scoreTotal = knownScoreTotal ?? countHorizonStageItems(cfg.horizonPath, horizonRunId, 'raw');
    if (scoreTotal === undefined) {
      this.setStage(run, 'score', prog(0.45), `[${label}] 评分（条数未知，降级未评分预览）`);
      return 'raw';
    }
    if (scoreTotal <= 0) {
      this.setStage(run, 'score', prog(0.45), `[${label}] 没有可评分资讯，跳过评分/筛选/富化`);
      return 'raw';
    }

    this.setStage(run, 'score', prog(0.3), `[${label}] AI 评分资讯重要性（0/${scoreTotal}）`);
    for (let i = 0; i < scoreTotal; i += 1) {
      const itemNo = i + 1;
      let score = await scoreHorizonItem(cfg, domain, horizonRunId, i, stageOptions());
      if (this.isCancelled(run)) return null;
      if (!score.ok) {
        const reason = bridgeMessage(score.error, `第 ${itemNo}/${scoreTotal} 条评分失败`);
        this.log(run, `[${label}] 评分 ${itemNo}/${scoreTotal} 失败，写 0 分占位后继续：${reason}`);
        score = await markHorizonScoreItemFailed(cfg, domain, horizonRunId, i, reason, stageOptions());
        if (this.isCancelled(run)) return null;
        if (!score.ok) {
          this.log(run, `[${label}] 评分阶段无法写占位，降级未评分预览：${bridgeMessage(score.error, 'Horizon 评分失败')}`);
          return 'raw';
        }
      }
      this.updateProgress(run, prog(0.3 + (itemNo / scoreTotal) * 0.2));
    }

    this.setStage(run, 'filter', prog(0.6), `[${label}] 按阈值 ${req.threshold} 筛选`);
    const filter = await filterHorizonItems(cfg, domain, horizonRunId, req, stageOptions());
    if (this.isCancelled(run)) return null;
    if (!filter.ok) {
      this.log(run, `[${label}] 筛选失败：${bridgeMessage(filter.error, 'Horizon 筛选失败')}`);
      return null;
    }
    const kept = numberOrUndefined(filter.data?.kept);
    if (kept !== undefined) this.log(run, `[${label}] 保留 ${kept} 条`);

    if (!req.enrich || kept === 0) {
      if (req.enrich) this.log(run, `[${label}] 无保留资讯，跳过富化`);
      return 'filtered';
    }

    if (kept !== undefined && kept > req.maxItemsForEnrich) {
      const limited = await limitHorizonStage(cfg, domain, horizonRunId, 'filtered', req.maxItemsForEnrich, stageOptions());
      if (this.isCancelled(run)) return null;
      if (!limited.ok) {
        this.log(run, `[${label}] 限制富化条数失败：${bridgeMessage(limited.error, '限制富化条数失败')}`);
        return null;
      }
      this.log(run, `[${label}] 费用保护：富化输入从 ${limited.data?.before ?? kept} 限制为 ${limited.data?.after ?? req.maxItemsForEnrich} 条`);
    }

    this.setStage(run, 'enrich', prog(0.78), `[${label}] 富化重要资讯背景`);
    const enrich = await enrichHorizonItems(cfg, domain, horizonRunId, stageOptions());
    if (this.isCancelled(run)) return null;
    if (!enrich.ok) {
      this.log(run, `[${label}] 富化失败：${bridgeMessage(enrich.error, 'Horizon 富化失败')}`);
      return null;
    }
    const enriched = numberOrUndefined(enrich.data?.enriched);
    if (enriched !== undefined) this.log(run, `[${label}] 富化 ${enriched} 条`);
    return 'enriched';
  }

  private setStage(run: NewsRunState, stage: NewsRunStage, progress: number, message: string): void {
    if (this.isCancelled(run)) return;
    run.status = 'running';
    run.stage = stage;
    run.progress = progress;
    run.stageStartedAt = new Date().toISOString();
    this.log(run, message);
  }

  private updateProgress(run: NewsRunState, progress: number): void {
    if (this.isCancelled(run)) return;
    run.progress = progress;
    run.updatedAt = new Date().toISOString();
    this.persist(run);
  }

  private fail(run: NewsRunState, message: string): void {
    if (this.isCancelled(run)) return;
    run.status = 'failed';
    run.error = message;
    run.updatedAt = new Date().toISOString();
    this.log(run, `失败：${message}`);
  }

  private log(run: NewsRunState, message: string): void {
    run.logs.push(`[${new Date().toISOString()}] ${message}`);
    run.updatedAt = new Date().toISOString();
    this.persist(run);
  }

  private persist(run: NewsRunState): void {
    if (!this.persistDir) return;
    mkdirSync(this.persistDir, { recursive: true });
    writeFileSync(join(this.persistDir, `${run.runId}.json`), JSON.stringify(run, null, 2), 'utf8');
  }

  private isCancelled(run: NewsRunState): boolean {
    return run.status === 'cancelled';
  }
}

let defaultStore: NewsRunStore | undefined;

export function getDefaultNewsRunStore(): NewsRunStore {
  defaultStore ??= new NewsRunStore();
  return defaultStore;
}

export function coerceNewsRunRequest(raw: unknown, cfg: NewsConfig): NewsRunRequest {
  const defaults = cfg.defaults;
  const body = isObject(raw) ? raw : {};
  return {
    domains: coerceDomains(body.domains),
    hours: isRunHours(body.hours) ? body.hours : 24,
    languages: coerceLanguages(body.languages, defaults.languages),
    threshold: coerceThreshold(body.threshold, defaults.threshold),
    enrich: typeof body.enrich === 'boolean' ? body.enrich : defaults.enrich,
    topicDedup: typeof body.topicDedup === 'boolean' ? body.topicDedup : defaults.topicDedup,
    timeoutMinutes: coercePositiveInt(body.timeoutMinutes, defaults.timeoutMinutes),
    maxItemsForAi: coercePositiveInt(body.maxItemsForAi, defaults.maxItemsForAi),
    maxItemsForEnrich: coercePositiveInt(body.maxItemsForEnrich, defaults.maxItemsForEnrich),
  };
}

function coerceDomains(raw: unknown): NewsDomainId[] {
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.filter((v): v is NewsDomainId => typeof v === 'string' && NEWS_DOMAIN_IDS.includes(v as NewsDomainId)))];
}

function isRunHours(v: unknown): v is 24 | 48 | 168 {
  return RUN_HOURS.includes(v as 24 | 48 | 168);
}

function coerceLanguages(raw: unknown, fallback: NewsLanguage[]): NewsLanguage[] {
  if (!Array.isArray(raw)) return fallback;
  const out = raw.filter((v): v is NewsLanguage => typeof v === 'string' && LANGUAGES.includes(v as NewsLanguage));
  return out.length > 0 ? [...new Set(out)] : fallback;
}

function coerceThreshold(raw: unknown, fallback: number): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return fallback;
  return Math.max(0, Math.min(10, raw));
}

function coercePositiveInt(raw: unknown, fallback: number): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return fallback;
  return Math.max(1, Math.floor(raw));
}

function horizonStageItemsPath(horizonPath: string, runId: string, stage: string): string {
  const filenameByStage: Record<string, string> = {
    raw: 'raw_items.json',
    scored: 'scored_items.json',
    filtered: 'filtered_items.json',
    enriched: 'enriched_items.json',
  };
  const filename = filenameByStage[stage] ?? `${stage}_items.json`;
  return join(horizonPath, 'data', 'mcp-runs', runId, filename);
}

function countHorizonStageItems(horizonPath: string, runId: string, stage: string): number | undefined {
  try {
    const items = JSON.parse(readFileSync(horizonStageItemsPath(horizonPath, runId, stage), 'utf8')) as unknown;
    return Array.isArray(items) ? items.length : undefined;
  } catch {
    return undefined;
  }
}

function bridgeMessage(error: { code?: string; message?: string } | undefined, fallback: string): string {
  if (!error) return fallback;
  return error.code ? `${error.code}: ${error.message ?? fallback}` : error.message ?? fallback;
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function numberOrUndefined(v: unknown): number | undefined {
  return typeof v === 'number' && Number.isFinite(v) ? v : undefined;
}

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, n));
}

function isActiveStatus(status: NewsRunStatus): boolean {
  return ACTIVE_STATUSES.includes(status);
}

function makeRunId(): string {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  return `news-${stamp}-${randomUUID().slice(0, 8)}`;
}

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}
