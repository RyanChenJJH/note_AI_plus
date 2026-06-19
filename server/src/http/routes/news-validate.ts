import { isObject } from '../../util.ts';
import { loadNewsConfig, mergeNewsConfig } from '../../news/config.ts';
import { selectedSourcesForDomain, validateHorizonConfig } from '../../news/horizon.ts';
import { NEWS_DOMAIN_IDS } from '../../news/types.ts';
import type { NewsConfig, NewsDomainId } from '../../news/types.ts';
import { readJsonBody, sendJson } from '../http-util.ts';
import type { Ctx } from '../router.ts';

/** POST /api/news/validate → 校验指定领域（默认首个有勾选的领域）的 Horizon 配置与环境变量。 */
export async function postNewsValidate(ctx: Ctx): Promise<void> {
  const body = await readJsonBody(ctx.req);
  const base = loadNewsConfig(ctx.deps.newsConfigPath);
  const cfg = mergeNewsConfig(base, body);
  const domain = pickDomain(body, cfg);
  const result = await validateHorizonConfig(cfg, domain, {
    runner: ctx.deps.newsBridge,
    bridgePath: ctx.deps.newsBridgePath,
    pythonPath: ctx.deps.newsBridgePython,
  });
  sendJson(ctx.res, result.ok ? 200 : 502, result);
}

function pickDomain(body: unknown, cfg: NewsConfig): NewsDomainId {
  if (isObject(body) && typeof body.domain === 'string' && NEWS_DOMAIN_IDS.includes(body.domain as NewsDomainId)) {
    return body.domain as NewsDomainId;
  }
  return NEWS_DOMAIN_IDS.find((d) => selectedSourcesForDomain(cfg, d).length > 0) ?? 'ai';
}
