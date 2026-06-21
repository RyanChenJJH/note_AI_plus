// 阶段 12：把抓取结果渲染成可折叠的「原文」块，插入到摘要的参考链接与标签之间。
// 折叠用 <details>，summary 后与 </details> 前保留空行，确保 Obsidian 能折叠并渲染内部 Markdown。
import type { FetchOriginalResult } from './fetch-original.ts';

export function buildOriginalDetails(result: FetchOriginalResult, url: string): string {
  if (result.ok) {
    return ['<details><summary>原文</summary>', '', `> 来源：${url}`, '', result.markdown.trim(), '', '</details>'].join('\n');
  }
  return [
    '<details><summary>原文（获取失败）</summary>',
    '',
    `> 未能自动获取原文（${result.reason}）。原链接：${url}`,
    '',
    '</details>',
  ].join('\n');
}
