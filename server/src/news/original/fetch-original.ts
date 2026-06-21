// 阶段 12：按资讯的原文 URL 抓取正文并转 Markdown。
// 主路径用 @extractus/article-extractor 做可读性提取；失败/过短/被拦截则返回 ok:false 供占位兜底。
import TurndownService from 'turndown';
import { extract } from '@extractus/article-extractor';

export interface ArticleExtractResult {
  content?: string | null;
  title?: string | null;
}

/** 抓取+提取的可注入接缝（测试用假实现，生产用 article-extractor）。 */
export type ArticleExtractor = (
  url: string,
  fetchOptions: { headers: Record<string, string>; signal: AbortSignal },
) => Promise<ArticleExtractResult | null>;

export interface FetchOriginalOptions {
  timeoutMs: number;
  maxChars: number;
  minChars: number;
  signal?: AbortSignal;
  extractor?: ArticleExtractor;
}

export type FetchOriginalResult =
  | { ok: true; markdown: string; title: string }
  | { ok: false; reason: string };

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

const turndown = new TurndownService({ headingStyle: 'atx', codeBlockStyle: 'fenced', bulletListMarker: '-' });
// 阶段 13 · 原文净化：去图片/表格（N1/N2），把内联链接解包为纯文本（去链接保文字，N3）。
// 用 addRule 而非 remove：turndown.remove() 对 void 元素 <img> 不生效（内建 image 规则优先），
// 而 addRule 会前插、优先级最高，可可靠剥离。代码块不受影响（保留），供 callout 折叠归档。
turndown.addRule('stripMedia', { filter: ['img', 'picture', 'figure', 'svg', 'table'], replacement: () => '' });
turndown.addRule('unwrapInlineLinks', { filter: 'a', replacement: (content) => content });

export async function fetchOriginal(url: string, opts: FetchOriginalOptions): Promise<FetchOriginalResult> {
  const guard = validateUrl(url);
  if (!guard.ok) return { ok: false, reason: guard.reason };

  const extractor = opts.extractor ?? defaultExtractor;
  const signal = buildSignal(opts.timeoutMs, opts.signal);

  let article: ArticleExtractResult | null;
  try {
    article = await extractor(url, {
      headers: { 'user-agent': USER_AGENT, 'accept-language': 'zh-CN,zh;q=0.9,en;q=0.8' },
      signal,
    });
  } catch (err) {
    return { ok: false, reason: errorReason(err) };
  }

  if (!article || !article.content) return { ok: false, reason: 'extract-empty' };
  const html = article.content.trim();
  if (!html) return { ok: false, reason: 'extract-empty' };

  let markdown = demoteHeadings(normalizeBlankLines(turndown.turndown(html))).trim();
  if (markdown.length < Math.max(0, opts.minChars)) return { ok: false, reason: 'too-short' };
  if (opts.maxChars > 0 && markdown.length > opts.maxChars) {
    markdown = `${markdown.slice(0, opts.maxChars).trim()}\n\n> （原文过长，已截断，完整见原链接）`;
  }
  return { ok: true, markdown, title: (article.title ?? '').trim() };
}

async function defaultExtractor(
  url: string,
  fetchOptions: { headers: Record<string, string>; signal: AbortSignal },
): Promise<ArticleExtractResult | null> {
  const article = await extract(url, {}, fetchOptions);
  return article ? { content: article.content, title: article.title } : null;
}

function validateUrl(raw: string): { ok: true } | { ok: false; reason: string } {
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return { ok: false, reason: 'invalid-url' };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return { ok: false, reason: 'unsupported-protocol' };
  if (isBlockedHost(parsed.hostname)) return { ok: false, reason: 'blocked-host' };
  return { ok: true };
}

/** 拒绝环回/内网/链路本地地址，避免 SSRF（含本地 RSSHub 代理 127.0.0.1）。 */
function isBlockedHost(host: string): boolean {
  const h = host.toLowerCase().replace(/^\[|\]$/g, '');
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local')) return true;
  if (h === '::1' || h === '0:0:0:0:0:0:0:1') return true;
  const ipv4 = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const a = Number(ipv4[1]);
    const b = Number(ipv4[2]);
    if (a === 0 || a === 127 || a === 10) return true;
    if (a === 192 && b === 168) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
  }
  return false;
}

function buildSignal(timeoutMs: number, external?: AbortSignal): AbortSignal {
  const timeout = AbortSignal.timeout(Math.max(1000, timeoutMs));
  return external ? AbortSignal.any([external, timeout]) : timeout;
}

/** 把正文里的标题降级到 #### 起，避免污染日报大纲与目录。 */
function demoteHeadings(markdown: string): string {
  return markdown.replace(/^(#{1,6})\s/gm, (_match, hashes: string) => `${'#'.repeat(Math.min(6, hashes.length + 3))} `);
}

function normalizeBlankLines(markdown: string): string {
  return markdown.replace(/\n{3,}/g, '\n\n');
}

function errorReason(err: unknown): string {
  if (err instanceof Error) {
    if (err.name === 'AbortError' || err.name === 'TimeoutError') return 'timeout';
    return err.message || 'fetch-failed';
  }
  return 'fetch-failed';
}
