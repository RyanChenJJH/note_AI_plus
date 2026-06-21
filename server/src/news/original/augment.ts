// 阶段 12：原文增强编排。读 Horizon 摘要 → 逐条抓原文 → 把「原文」块注入到参考链接与标签之间，
// 写出 note_ai_plus 自有的增强摘要文件（不改 Horizon 数据）。预览与保存都读这个增强文件。
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { parseSummaryItems } from './summary-doc.ts';
import { buildOriginalDetails } from './build-details.ts';
import { fetchOriginal, type FetchOriginalResult } from './fetch-original.ts';

export type OriginalFetcher = (
  url: string,
  o: { timeoutMs: number; maxChars: number; minChars: number; signal?: AbortSignal },
) => Promise<FetchOriginalResult>;

export interface AugmentOptions {
  concurrency: number;
  timeoutMs: number;
  maxChars: number;
  minChars: number;
  signal?: AbortSignal;
  onProgress?: (done: number, total: number) => void;
  fetcher?: OriginalFetcher;
}

export interface AugmentResult {
  markdown: string;
  total: number;
  fetched: number;
  failed: number;
}

export async function augmentSummaryMarkdown(markdown: string, opts: AugmentOptions): Promise<AugmentResult> {
  const items = parseSummaryItems(markdown);
  const targets = items.filter((item): item is typeof item & { originalUrl: string } => Boolean(item.originalUrl));
  if (opts.signal?.aborted || targets.length === 0) {
    return { markdown, total: items.length, fetched: 0, failed: 0 };
  }

  const fetcher = opts.fetcher ?? defaultFetcher;
  let done = 0;
  let fetched = 0;
  let failed = 0;

  const inserts = await mapWithConcurrency(targets, opts.concurrency, async (item) => {
    if (opts.signal?.aborted) return null;
    const res = await fetcher(item.originalUrl, {
      timeoutMs: opts.timeoutMs,
      maxChars: opts.maxChars,
      minChars: opts.minChars,
      signal: opts.signal,
    });
    if (res.ok) fetched += 1;
    else failed += 1;
    done += 1;
    opts.onProgress?.(done, targets.length);
    return { offset: item.insertOffset, block: buildOriginalDetails(res, item.originalUrl) };
  });

  // 从后往前插入，保证前面条目的 offset 不被影响。
  const ordered = inserts
    .filter((value): value is { offset: number; block: string } => value !== null)
    .sort((a, b) => b.offset - a.offset);

  let out = markdown;
  for (const ins of ordered) {
    out = `${out.slice(0, ins.offset)}${ins.block}\n\n${out.slice(ins.offset)}`;
  }
  return { markdown: out, total: items.length, fetched, failed };
}

export interface AugmentFileResult {
  path: string;
  total: number;
  fetched: number;
  failed: number;
}

/** 读 srcPath（Horizon 摘要）→ 增强 → 写 destPath（note_ai_plus 自有）。 */
export async function augmentSummaryFile(
  srcPath: string,
  destPath: string,
  opts: AugmentOptions,
): Promise<AugmentFileResult> {
  const markdown = readFileSync(srcPath, 'utf8');
  const result = await augmentSummaryMarkdown(markdown, opts);
  mkdirSync(dirname(destPath), { recursive: true });
  writeFileSync(destPath, result.markdown, 'utf8');
  return { path: destPath, total: result.total, fetched: result.fetched, failed: result.failed };
}

function defaultFetcher(
  url: string,
  o: { timeoutMs: number; maxChars: number; minChars: number; signal?: AbortSignal },
): Promise<FetchOriginalResult> {
  return fetchOriginal(url, o);
}

async function mapWithConcurrency<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  const poolSize = Math.min(Math.max(1, limit), items.length);
  let next = 0;
  const workers = Array.from({ length: poolSize }, async () => {
    while (true) {
      const i = next;
      next += 1;
      if (i >= items.length) break;
      results[i] = await fn(items[i]);
    }
  });
  await Promise.all(workers);
  return results;
}
