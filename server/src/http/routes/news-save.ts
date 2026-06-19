import { isObject } from '../../util.ts';
import { loadNewsConfig } from '../../news/config.ts';
import { getDefaultNewsRunStore } from '../../news/runs.ts';
import { saveNewsRunSummary } from '../../news/save.ts';
import { readJsonBody, sendError, sendJson } from '../http-util.ts';
import type { Ctx } from '../router.ts';

/** POST /api/news/runs/:runId/save → 从已完成 run 的 summary 手动保存到 NewsConfig.saveDir。 */
export async function postNewsSave(ctx: Ctx): Promise<void> {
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

  const body = await readJsonBody(ctx.req);
  const language = pick(body, 'language', ctx.url.searchParams.get('language'));
  const domain = pick(body, 'domain', ctx.url.searchParams.get('domain'));
  const saved = saveNewsRunSummary(run, cfg, { domain, language });
  if (!saved.ok) {
    sendError(ctx.res, saved.status, saved.error);
    return;
  }

  sendJson(ctx.res, 200, { ok: true, ...saved.value });
}

function pick(body: unknown, key: 'language' | 'domain', queryValue: string | null): string | undefined {
  if (isObject(body) && typeof body[key] === 'string') return body[key];
  return queryValue ?? undefined;
}
