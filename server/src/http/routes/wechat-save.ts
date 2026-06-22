import { loadWechatConfig } from '../../wechat/config.ts';
import { saveWechat, type WechatSaveKind } from '../../wechat/save.ts';
import { readJsonBody, sendError, sendJson } from '../http-util.ts';
import { isObject } from '../../util.ts';
import type { Ctx } from '../router.ts';

export async function postWechatSave(ctx: Ctx): Promise<void> {
  const body = await readJsonBody(ctx.req);
  const content = isObject(body) && typeof body.content === 'string' ? body.content : '';
  const kind = isObject(body) ? body.kind : undefined;
  if (!content.trim()) return void sendError(ctx.res, 400, '缺少要保存的内容 content');
  if (kind !== 'draft' && kind !== 'layout') return void sendError(ctx.res, 400, 'kind 必须是 draft 或 layout');
  const cfg = loadWechatConfig(ctx.deps.wechatConfigPath);
  try {
    const path = saveWechat(content, kind as WechatSaveKind, cfg);
    sendJson(ctx.res, 200, { ok: true, path });
  } catch (e) {
    sendError(ctx.res, 500, `保存失败：${e instanceof Error ? e.message : String(e)}`);
  }
}
