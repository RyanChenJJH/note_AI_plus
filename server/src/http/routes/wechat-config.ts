import { loadWechatConfig, mergeWechatConfig, redactWechatConfig, saveWechatConfig } from '../../wechat/config.ts';
import { readJsonBody, sendJson } from '../http-util.ts';
import type { Ctx } from '../router.ts';

export function getWechatConfig(ctx: Ctx): void {
  sendJson(ctx.res, 200, redactWechatConfig(loadWechatConfig(ctx.deps.wechatConfigPath)));
}

export async function putWechatConfig(ctx: Ctx): Promise<void> {
  const body = await readJsonBody(ctx.req);
  const merged = mergeWechatConfig(loadWechatConfig(ctx.deps.wechatConfigPath), body);
  saveWechatConfig(ctx.deps.wechatConfigPath, merged);
  sendJson(ctx.res, 200, { ok: true });
}
