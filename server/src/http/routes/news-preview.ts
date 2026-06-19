import { loadNewsConfig } from '../../news/config.ts';
import { getDefaultNewsRunStore } from '../../news/runs.ts';
import { readNewsRunPreview } from '../../news/preview.ts';
import { sendError, sendJson } from '../http-util.ts';
import type { Ctx } from '../router.ts';

export function getNewsPreview(ctx: Ctx): void {
  const runId = ctx.params.runId;
  const cfg = loadNewsConfig(ctx.deps.newsConfigPath);
  if (ctx.deps.newsRuntimeDir) cfg.runtimeDir = ctx.deps.newsRuntimeDir;
  const store = ctx.deps.newsRuns ?? getDefaultNewsRunStore();
  store.usePersistence(cfg.runtimeDir);
  const run = store.get(runId);
  if (!run) {
    sendError(ctx.res, 404, `News run not found: ${runId}`);
    return;
  }

  const preview = readNewsRunPreview(run, {
    domain: ctx.url.searchParams.get('domain'),
    language: ctx.url.searchParams.get('language'),
  });
  if (!preview.ok) {
    sendError(ctx.res, preview.status, preview.error);
    return;
  }

  sendJson(ctx.res, 200, preview.value);
}
