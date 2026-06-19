import { coerceNewsRunRequest } from './runs.ts';
import type { NewsConfig, NewsDomainId, NewsLanguage, NewsRunRequest } from './types.ts';

const DOMAIN_MATCHERS: { domain: NewsDomainId; terms: string[] }[] = [
  { domain: 'ai', terms: ['ai', '人工智能', '大模型', 'llm', '机器学习', '模型', '智能体', '深度学习', '生成式'] },
  { domain: 'techdev', terms: ['科技', '开发', '编程', '技术', '软件', '开源', '工程', '前端', '后端', 'developer', 'programming', 'tech'] },
  { domain: 'bizvc', terms: ['商业', '创投', '投融资', '融资', '创业', '公司', '商业模式', '风投', 'business', 'startup', 'vc'] },
  { domain: 'policy', terms: ['时事', '政策', '政治', '国际', '地缘', '外交', '监管', '法规', '财经', '宏观', 'policy'] },
];

/** 将自然语言意图解析为运行参数；只回填参数，不创建任务。 */
export function planNewsRunRequest(prompt: string, cfg: NewsConfig): NewsRunRequest {
  const text = normalize(prompt);
  return coerceNewsRunRequest(
    {
      domains: parseDomains(text, cfg),
      hours: parseHours(text),
      languages: parseLanguages(text),
      threshold: parseThreshold(text),
      enrich: parseBooleanIntent(text, ['富化', 'enrich'], ['不富化', '不要富化', '无需富化', 'no enrich']),
      topicDedup: parseBooleanIntent(text, ['去重', 'dedup'], ['不去重', '不要去重', '无需去重', 'no dedup']),
    },
    cfg,
  );
}

function parseDomains(text: string, cfg: NewsConfig): NewsDomainId[] {
  const enabled = new Set(cfg.domains.filter((d) => d.enabled).map((d) => d.id));
  return DOMAIN_MATCHERS.filter((entry) => enabled.has(entry.domain) && entry.terms.some((term) => matchesTerm(text, term))).map(
    (entry) => entry.domain,
  );
}

function parseHours(text: string): 24 | 48 | 168 | undefined {
  if (matchesTerm(text, '一周') || matchesTerm(text, '七天')) return 168;
  if (matchesTerm(text, '两天') || matchesTerm(text, '二天')) return 48;
  if (matchesTerm(text, '今天') || matchesTerm(text, '今日') || matchesTerm(text, '一天')) return 24;

  const hourMatch = text.match(/(?:近|最近|过去|last|past)?\s*(\d{1,3})\s*(?:小时|小時|h|hours?)/i);
  if (hourMatch) return nearestHours(Number(hourMatch[1]));

  const dayMatch = text.match(/(?:近|最近|过去|last|past)?\s*(\d{1,2})\s*(?:天|日|d|days?)/i);
  if (dayMatch) return nearestHours(Number(dayMatch[1]) * 24);

  return undefined;
}

function nearestHours(hours: number): 24 | 48 | 168 | undefined {
  if (!Number.isFinite(hours) || hours <= 0) return undefined;
  if (hours <= 24) return 24;
  if (hours <= 48) return 48;
  return 168;
}

function parseLanguages(text: string): NewsLanguage[] | undefined {
  const wantsBoth = ['中英', '双语', '中文和英文', '中文与英文', 'zh/en', 'both languages'].some((term) => matchesTerm(text, term));
  if (wantsBoth) return ['zh', 'en'];

  const wantsZh = ['中文', '汉语', '简体', 'zh', 'chinese'].some((term) => matchesTerm(text, term));
  const wantsEn = ['英文', '英语', 'en', 'english'].some((term) => matchesTerm(text, term));
  if (wantsZh && wantsEn) return ['zh', 'en'];
  if (wantsZh) return ['zh'];
  if (wantsEn) return ['en'];
  return undefined;
}

function parseThreshold(text: string): number | undefined {
  const explicit = text.match(/(?:阈值|分数|质量|threshold|score)\s*(?:>=|:|：|到|为|=)?\s*(\d+(?:\.\d+)?)/i);
  if (explicit) return Number(explicit[1]);

  if (['高质量', '严格', '重要', '精选', '只看', '只要', 'only'].some((term) => matchesTerm(text, term))) return 7;
  if (['宽松', '多一点', '尽量多', '低门槛'].some((term) => matchesTerm(text, term))) return 4;
  return undefined;
}

function parseBooleanIntent(text: string, positive: string[], negative: string[]): boolean | undefined {
  if (negative.some((term) => matchesTerm(text, term))) return false;
  if (positive.some((term) => matchesTerm(text, term))) return true;
  return undefined;
}

function matchesTerm(text: string, rawTerm: string): boolean {
  const term = normalize(rawTerm);
  if (!term) return false;
  if (/^[a-z0-9][a-z0-9 ._-]*[a-z0-9]$|^[a-z0-9]$/i.test(term)) {
    const escaped = escapeRegExp(term).replace(/\s+/g, '\\s+');
    return new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i').test(text);
  }
  return text.includes(term);
}

function normalize(value: string): string {
  return value.toLowerCase().replace(/\s+/g, ' ').trim();
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
