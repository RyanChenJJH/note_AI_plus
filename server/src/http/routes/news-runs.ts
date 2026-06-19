import { loadNewsConfig } from '../../news/config.ts';
import { ActiveNewsRunError, getDefaultNewsRunStore } from '../../news/runs.ts';
import { readJsonBody, sendError, sendJson } from '../http-util.ts';
import type { Ctx } from '../router.ts';

/** POST /api/news/runs → 创建阶段 8 资讯获取异步任务。 */
export async function postNewsRun(ctx: Ctx): Promise<void> {
  const body = await readJsonBody(ctx.req);
  const cfg = loadNewsConfig(ctx.deps.newsConfigPath);
  if (ctx.deps.newsRuntimeDir) cfg.runtimeDir = ctx.deps.newsRuntimeDir;
  const store = ctx.deps.newsRuns ?? getDefaultNewsRunStore();
  store.usePersistence(cfg.runtimeDir);
  try {
    const run = store.start(cfg, body, {
      runner: ctx.deps.newsBridge,
      bridgePath: ctx.deps.newsBridgePath,
      pythonPath: ctx.deps.newsBridgePython,
    });
    sendJson(ctx.res, 202, { runId: run.runId, status: run.status });
  } catch (err) {
    if (err instanceof ActiveNewsRunError) {
      sendJson(ctx.res, 409, { ok: false, error: err.message, activeRun: err.activeRun });
      return;
    }
    throw err;
  }
}

/** GET /api/news/runs → 最近任务列表与当前活跃任务。 */
export function listNewsRuns(ctx: Ctx): void {
  const cfg = loadNewsConfig(ctx.deps.newsConfigPath);
  if (ctx.deps.newsRuntimeDir) cfg.runtimeDir = ctx.deps.newsRuntimeDir;
  const store = ctx.deps.newsRuns ?? getDefaultNewsRunStore();
  store.usePersistence(cfg.runtimeDir);
  sendJson(ctx.res, 200, { activeRun: store.active() ?? null, runs: store.list(20) });
}

/** GET /api/news/runs/:runId → 查询任务状态、阶段进度和日志。 */
export function getNewsRun(ctx: Ctx): void {
  const cfg = loadNewsConfig(ctx.deps.newsConfigPath);
  if (ctx.deps.newsRuntimeDir) cfg.runtimeDir = ctx.deps.newsRuntimeDir;
  const runId = ctx.params.runId;
  const store = ctx.deps.newsRuns ?? getDefaultNewsRunStore();
  store.usePersistence(cfg.runtimeDir);
  const run = store.get(runId);
  if (!run) {
    sendError(ctx.res, 404, `未找到资讯获取任务：${runId}`);
    return;
  }
  sendJson(ctx.res, 200, run);
}

/** POST /api/news/runs/:runId/cancel → 取消正在运行的资讯获取任务。 */
export function postNewsCancel(ctx: Ctx): void {
  const cfg = loadNewsConfig(ctx.deps.newsConfigPath);
  if (ctx.deps.newsRuntimeDir) cfg.runtimeDir = ctx.deps.newsRuntimeDir;
  const runId = ctx.params.runId;
  const store = ctx.deps.newsRuns ?? getDefaultNewsRunStore();
  store.usePersistence(cfg.runtimeDir);
  const run = store.cancel(runId);
  if (!run) {
    sendError(ctx.res, 404, `未找到资讯获取任务：${runId}`);
    return;
  }
  sendJson(ctx.res, 200, run);
}
