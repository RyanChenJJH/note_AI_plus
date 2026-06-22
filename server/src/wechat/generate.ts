// 公众号推文两步生成：选题(plan) → 成稿(compose)。失败转明确 error（回前端展示，不静默）。
import { resolveApiKey } from '../config.ts';
import { loadSkillGeneric } from '../ai/skill.ts';
import { getProvider } from '../ai/provider.ts';
import type { ChatMessage, ChatProvider } from '../ai/provider.ts';
import type { AiConfig } from '../types.ts';
import type { WechatConfig } from './types.ts';

export const L1_START = '<<<L1>>>';
export const L1_END = '<<<END L1>>>';

export type GenOk<K extends string> = { [P in K]: string };
export type GenResult<K extends string> = GenOk<K> | { error: string };

export async function planTopics(
  input: { source: string },
  cfg: WechatConfig,
  provider?: ChatProvider,
): Promise<GenResult<'topics'>> {
  if (!hasText(input.source)) return { error: '资讯内容为空' };
  const user = [
    '【任务】只做"选题评分 + 组稿"，先不要成稿。',
    '按 SKILL 的双门槛 + 三维评分，从下面资讯里精选 2-3 条，给出：选题清单(含评分/落选理由)、封面条目、主线。',
    '【资讯 md】',
    input.source,
  ].join('\n');
  const r = await runChat(cfg, user, provider);
  return 'error' in r ? r : { topics: r.text };
}

export async function composeDraft(
  input: { source: string; topics: string },
  cfg: WechatConfig,
  provider?: ChatProvider,
): Promise<GenResult<'draft'>> {
  if (!hasText(input.source)) return { error: '资讯内容为空' };
  const user = [
    '【任务】按下面"已确认的选题方案"成稿，产出 SKILL 规定的完整结构（含正文、来源风险、合规检查、配图、变现等）。',
    '【输出契约·重要】把"可直接发布的公众号正文(L1)"用一对独立标记包裹：',
    `  起始行：${L1_START}`,
    `  结束行：${L1_END}`,
    '标记之间只放正文本身（不含选题说明/合规检查等元信息）。其余各段照常输出在标记之外。',
    '【已确认的选题方案】',
    input.topics,
    '【资讯 md】',
    input.source,
  ].join('\n');
  const r = await runChat(cfg, user, provider);
  return 'error' in r ? r : { draft: r.text };
}

/** 公共：载 skill → 取 key → 调模型，统一把失败转 error。 */
async function runChat(
  cfg: WechatConfig,
  userContent: string,
  provider?: ChatProvider,
): Promise<{ text: string } | { error: string }> {
  if (!hasText(userContent)) return { error: '资讯内容为空' };

  let systemPrompt: string;
  try {
    systemPrompt = loadSkillGeneric(cfg.skillPath).systemPrompt;
  } catch (e) {
    return { error: `载入 skill 失败：${msg(e)}` };
  }

  const apiKey = resolveApiKey(cfg.ai);
  if (needsKey(cfg.ai.provider) && !apiKey) {
    return { error: `未配置 API Key（请设置环境变量 ${cfg.ai.apiKeyEnv || 'DEEPSEEK_API_KEY'}）` };
  }

  const aiCfg: AiConfig = {
    enabled: true,
    provider: cfg.ai.provider,
    baseUrl: cfg.ai.baseUrl,
    apiKey,
    apiKeyEnv: cfg.ai.apiKeyEnv,
    model: cfg.ai.model,
    temperature: cfg.ai.temperature,
    timeoutMs: cfg.ai.timeoutMs,
    skillPath: cfg.skillPath,
    maxTokens: cfg.ai.maxTokens,
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.max(1000, cfg.ai.timeoutMs));
  try {
    const messages: ChatMessage[] = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userContent },
    ];
    const text = await (provider ?? getProvider(cfg.ai.provider)).chat(messages, aiCfg, controller.signal);
    if (!text.trim()) return { error: '模型返回为空' };
    return { text };
  } catch (e) {
    return { error: failReason(e, cfg.ai.timeoutMs) };
  } finally {
    clearTimeout(timer);
  }
}

function hasText(s: string): boolean {
  return typeof s === 'string' && s.trim().length > 0;
}
function needsKey(p: WechatConfig['ai']['provider']): boolean {
  return p !== 'ollama';
}
function failReason(e: unknown, timeoutMs: number): string {
  if (e && typeof e === 'object' && (e as { name?: string }).name === 'AbortError') {
    return `AI 超时（>${Math.round(timeoutMs / 1000)}s）`;
  }
  return `AI 调用失败：${msg(e)}`;
}
function msg(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
