import { loadNewsConfig, mergeNewsConfig, redactNewsConfig, saveNewsConfig } from '../../news/config.ts';
import { readJsonBody, sendJson } from '../http-util.ts';
import type { Ctx } from '../router.ts';

/** GET /api/news/config → 阶段 8 资讯配置（密钥脱敏）。 */
export function getNewsConfig(ctx: Ctx): void {
  sendJson(ctx.res, 200, redactNewsConfig(loadNewsConfig(ctx.deps.newsConfigPath)));
}

/** PUT /api/news/config → 合并保存；密钥占位符表示不改。 */
export async function putNewsConfig(ctx: Ctx): Promise<void> {
  const body = await readJsonBody(ctx.req);
  const merged = mergeNewsConfig(loadNewsConfig(ctx.deps.newsConfigPath), body);
  saveNewsConfig(ctx.deps.newsConfigPath, merged);
  sendJson(ctx.res, 200, { ok: true });
}
