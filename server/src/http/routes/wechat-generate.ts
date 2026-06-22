import { loadWechatConfig } from '../../wechat/config.ts';
import { planTopics, composeDraft } from '../../wechat/generate.ts';
import { readJsonBody, sendError, sendJson } from '../http-util.ts';
import { isObject } from '../../util.ts';
import type { Ctx } from '../router.ts';

const MAX_INPUT = 500_000; // 防超大体（字符）

export async function postWechatPlan(ctx: Ctx): Promise<void> {
  const body = await readJsonBody(ctx.req);
  const source = strField(body, 'source');
  if (!source) return void sendError(ctx.res, 400, '缺少资讯内容 source');
  if (source.length > MAX_INPUT) return void sendError(ctx.res, 413, '资讯内容过大');
  const cfg = loadWechatConfig(ctx.deps.wechatConfigPath);
  const r = await planTopics({ source }, cfg);
  if ('error' in r) return void sendError(ctx.res, 502, r.error);
  sendJson(ctx.res, 200, r);
}

export async function postWechatGenerate(ctx: Ctx): Promise<void> {
  const body = await readJsonBody(ctx.req);
  const source = strField(body, 'source');
  const topics = strField(body, 'topics');
  if (!source) return void sendError(ctx.res, 400, '缺少资讯内容 source');
  if (!topics) return void sendError(ctx.res, 400, '缺少已确认的选题 topics');
  if (source.length + topics.length > MAX_INPUT) return void sendError(ctx.res, 413, '输入过大');
  const cfg = loadWechatConfig(ctx.deps.wechatConfigPath);
  const r = await composeDraft({ source, topics }, cfg);
  if ('error' in r) return void sendError(ctx.res, 502, r.error);
  sendJson(ctx.res, 200, r);
}

function strField(body: unknown, key: string): string {
  return isObject(body) && typeof body[key] === 'string' ? (body[key] as string).trim() : '';
}
