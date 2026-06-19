import { loadNewsConfig } from '../../news/config.ts';
import { findRsshubSource, normalizeNewsFeedSourceId, renderNewsFeedForRsshubSource } from '../../news/rsshub-adapters.ts';
import { sendError } from '../http-util.ts';
import type { Ctx } from '../router.ts';

/** GET /api/news/feeds/:sourceId.xml -> 本地 RSSHub 兼容 feed。 */
export async function getNewsFeed(ctx: Ctx): Promise<void> {
  const sourceId = normalizeNewsFeedSourceId(ctx.params.sourceId ?? '');
  const cfg = loadNewsConfig(ctx.deps.newsConfigPath);
  if (ctx.deps.newsRuntimeDir) cfg.runtimeDir = ctx.deps.newsRuntimeDir;

  const source = findRsshubSource(cfg, sourceId);
  if (!source) {
    sendError(ctx.res, 404, `未找到 RSSHub 资讯源：${sourceId}`);
    return;
  }

  const result = await renderNewsFeedForRsshubSource(cfg, source, { fetcher: ctx.deps.newsFeedFetch });
  ctx.res.writeHead(200, {
    'Content-Type': 'application/rss+xml; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-AIDA-Feed-Mode': result.mode,
  });
  ctx.res.end(result.xml);
}
