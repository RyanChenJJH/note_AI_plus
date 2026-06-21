// 阶段 13：把抓取结果渲染成可折叠的「原文」块，插入到摘要的参考链接与标签之间。
// 改用 Obsidian 原生可折叠 callout（> [!quote]- 原文）：围栏代码块会破坏 raw-HTML <details>
// 在 Obsidian 阅读模式下的折叠，而 callout 对任意内容（含代码块）都能稳健折叠、默认收拢（-）。
// web 端由 callout→<details> 的 remark 插件渲染，保持 preview==save。
import type { FetchOriginalResult } from './fetch-original.ts';

export function buildOriginalDetails(result: FetchOriginalResult, url: string): string {
  if (result.ok) {
    const body = [`来源：${url}`, '', ...result.markdown.trim().split('\n')];
    return calloutBlock('> [!quote]- 原文', body);
  }
  const body = [`未能自动获取原文（${result.reason}）。原链接：${url}`];
  return calloutBlock('> [!warning]- 原文（获取失败）', body);
}

/** 组装 Obsidian callout：标题行 + 正文行，每行加 `> ` 前缀，空行写成单独的 `>`。
 *  标题后插一个空 `>` 行，让标题单独成段——Obsidian 折叠不受影响，web 端 callout→<details>
 *  解析也更稳健（首段即纯标记行，无需处理软换行）。 */
function calloutBlock(header: string, bodyLines: string[]): string {
  const quoted = ['', ...bodyLines].map((line) => (line.length > 0 ? `> ${line}` : '>'));
  return [header, ...quoted].join('\n');
}
