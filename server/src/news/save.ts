import { readFileSync } from 'node:fs';
import { writeExport } from '../exporter.ts';
import { NEWS_DOMAIN_NAMES } from './types.ts';
import type { NewsConfig, NewsRunState, NewsRunSummary, NewsSavedFile, NewsSaveResult } from './types.ts';

export interface SaveNewsRunSelector {
  domain?: string | null;
  language?: string | null;
}

export interface SaveNewsRunOptions {
  now?: Date;
}

export type NewsSaveReadResult = { ok: true; value: NewsSaveResult } | { ok: false; status: number; error: string };

/**
 * 把已完成 run 的摘要保存到 saveDir（#9：逐字保存 summaryPath 指向的内容）。
 * 阶段12 起 summaryPath 可能指向 note_ai_plus 增强后的摘要（含原文折叠块），此处仍逐字落盘、不再二次注入。
 * 文件名 `日期_领域名[_语言].md`（多语言时才加语言后缀，#8/D2）。
 * 不传 domain/language 时保存全部领域 × 语言的摘要。
 */
export function saveNewsRunSummary(
  run: NewsRunState,
  cfg: NewsConfig,
  selector: SaveNewsRunSelector = {},
  opts: SaveNewsRunOptions = {},
): NewsSaveReadResult {
  if (run.status !== 'succeeded') {
    return { ok: false, status: 409, error: `News run is not ready to save: ${run.status}` };
  }

  let targets = run.summaries.filter((s) => s.summaryPath);
  if (selector.domain) targets = targets.filter((s) => s.domain === selector.domain);
  if (selector.language) targets = targets.filter((s) => s.language === selector.language);
  if (targets.length === 0) {
    return { ok: false, status: 404, error: '没有可保存的摘要（领域/语言不匹配或摘要文件缺失）。' };
  }

  const multiLang = new Set(run.summaries.map((s) => s.language)).size > 1;
  const datePrefix = formatLocalDate(opts.now ?? new Date());
  const files: NewsSavedFile[] = [];
  try {
    for (const summary of targets) {
      const markdown = readFileSync(summary.summaryPath as string, 'utf8'); // 逐字保存增强后的摘要，不再分类/二次注入（#9/阶段12）
      const filename = summaryFilename(datePrefix, summary, multiLang);
      const path = writeExport(markdown, cfg.saveDir, filename);
      files.push({ domain: summary.domain, language: summary.language, path });
    }
  } catch (err) {
    return { ok: false, status: 500, error: `Cannot save news summary: ${errorMessage(err)}` };
  }

  return { ok: true, value: { runId: run.runId, paths: files.map((f) => f.path), files } };
}

function summaryFilename(datePrefix: string, summary: NewsRunSummary, multiLang: boolean): string {
  const domainName = NEWS_DOMAIN_NAMES[summary.domain] ?? summary.domain;
  return `${datePrefix}_${domainName}${multiLang ? `_${summary.language}` : ''}.md`;
}

function formatLocalDate(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
