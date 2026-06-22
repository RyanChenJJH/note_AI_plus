import { writeExport } from '../exporter.ts';
import type { WechatConfig } from './types.ts';

export type WechatSaveKind = 'draft' | 'layout';

/** 把原稿/排版稿落盘到 cfg.saveDir，文件名带分钟级时间戳。 */
export function saveWechat(content: string, kind: WechatSaveKind, cfg: WechatConfig, now = new Date()): string {
  const ts = formatLocalMinute(now);
  return kind === 'draft'
    ? writeExport(content, cfg.saveDir, `${ts}_推文原版稿`, '.md')
    : writeExport(content, cfg.saveDir, `${ts}_推文排版稿`, '.html');
}

/** 本地时间 YYYYMMDDHHmm（精确到分）。 */
function formatLocalMinute(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}${p(d.getHours())}${p(d.getMinutes())}`;
}
