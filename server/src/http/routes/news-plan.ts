import { loadNewsConfig } from '../../news/config.ts';
import { planNewsRunRequest } from '../../news/planner.ts';
import { isObject } from '../../util.ts';
import { readJsonBody, sendError, sendJson } from '../http-util.ts';
import type { Ctx } from '../router.ts';

/** POST /api/news/plan → 将自然语言意图解析为资讯运行参数，不自动运行。 */
export async function postNewsPlan(ctx: Ctx): Promise<void> {
  const body = await readJsonBody(ctx.req);
  if (!isObject(body) || typeof body.prompt !== 'string' || !body.prompt.trim()) {
    sendError(ctx.res, 400, '请输入要解析的资讯获取意图');
    return;
  }

  const cfg = loadNewsConfig(ctx.deps.newsConfigPath);
  sendJson(ctx.res, 200, planNewsRunRequest(body.prompt, cfg));
}
