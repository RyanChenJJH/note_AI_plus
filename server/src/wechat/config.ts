import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { isObject } from '../util.ts';
import { DEFAULT_WECHAT_SAVE_DIR, DEFAULT_WECHAT_SKILL_DIR } from '../paths.ts';
import type { AiProvider } from '../types.ts';
import type { WechatConfig } from './types.ts';

export const WECHAT_REDACTED = '********';
const PROVIDERS: AiProvider[] = ['openai-compatible', 'anthropic', 'ollama'];

export function defaultWechatConfig(): WechatConfig {
  return {
    skillPath: process.env.AIDA_WECHAT_SKILL_DIR ?? DEFAULT_WECHAT_SKILL_DIR,
    saveDir: process.env.AIDA_WECHAT_SAVE_DIR ?? DEFAULT_WECHAT_SAVE_DIR,
    ai: {
      provider: 'openai-compatible',
      baseUrl: 'https://api.deepseek.com/v1',
      apiKey: '',
      apiKeyEnv: 'DEEPSEEK_API_KEY',
      model: 'deepseek-chat',
      temperature: 0.4,
      timeoutMs: 120000,
      maxTokens: 8192,
    },
  };
}

export function loadWechatConfig(path: string): WechatConfig {
  const cfg = readOrDefault(path);
  if (process.env.AIDA_WECHAT_SKILL_DIR) cfg.skillPath = process.env.AIDA_WECHAT_SKILL_DIR;
  if (process.env.AIDA_WECHAT_SAVE_DIR) cfg.saveDir = process.env.AIDA_WECHAT_SAVE_DIR;
  return cfg;
}

export function saveWechatConfig(path: string, cfg: WechatConfig): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(cfg, null, 2), 'utf8');
}

export function redactWechatConfig(cfg: WechatConfig): WechatConfig {
  return { ...cfg, ai: { ...cfg.ai, apiKey: cfg.ai.apiKey ? WECHAT_REDACTED : '' } };
}

export function mergeWechatConfig(old: WechatConfig, incoming: unknown): WechatConfig {
  if (!isObject(incoming)) return old;
  const next = defaultWechatConfig();
  next.skillPath = typeof incoming.skillPath === 'string' ? incoming.skillPath : old.skillPath;
  next.saveDir = typeof incoming.saveDir === 'string' ? incoming.saveDir : old.saveDir;
  const ai = isObject(incoming.ai) ? incoming.ai : {};
  next.ai = {
    provider: PROVIDERS.includes(ai.provider as AiProvider) ? (ai.provider as AiProvider) : old.ai.provider,
    baseUrl: typeof ai.baseUrl === 'string' ? ai.baseUrl : old.ai.baseUrl,
    apiKey: typeof ai.apiKey === 'string' && ai.apiKey !== WECHAT_REDACTED ? ai.apiKey : old.ai.apiKey,
    apiKeyEnv: typeof ai.apiKeyEnv === 'string' && ai.apiKeyEnv.trim() ? ai.apiKeyEnv.trim() : old.ai.apiKeyEnv,
    model: typeof ai.model === 'string' ? ai.model : old.ai.model,
    temperature: typeof ai.temperature === 'number' ? ai.temperature : old.ai.temperature,
    timeoutMs: typeof ai.timeoutMs === 'number' ? ai.timeoutMs : old.ai.timeoutMs,
    maxTokens: typeof ai.maxTokens === 'number' ? ai.maxTokens : old.ai.maxTokens,
  };
  return next;
}

function readOrDefault(path: string): WechatConfig {
  if (!existsSync(path)) return defaultWechatConfig();
  try {
    const parsed: unknown = JSON.parse(readFileSync(path, 'utf8'));
    if (isObject(parsed)) {
      const merged = mergeWechatConfig(defaultWechatConfig(), parsed);
      const ai = isObject(parsed.ai) ? parsed.ai : {};
      if (typeof ai.apiKey === 'string') merged.ai.apiKey = ai.apiKey; // 文件内明文直采（占位不应入库）
      return merged;
    }
  } catch {
    console.warn(`[wechat-config] 无法解析，按默认处理：${path}`);
  }
  return defaultWechatConfig();
}
