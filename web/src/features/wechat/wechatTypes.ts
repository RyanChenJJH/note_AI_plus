export type WechatProvider = 'openai-compatible' | 'anthropic' | 'ollama';

export interface WechatAiConfig {
  provider: WechatProvider;
  baseUrl: string;
  apiKey: string;
  apiKeyEnv: string;
  model: string;
  temperature: number;
  timeoutMs: number;
  maxTokens: number;
}

export interface WechatConfig {
  skillPath: string;
  saveDir: string;
  ai: WechatAiConfig;
}

export type WechatSaveKind = 'draft' | 'layout';
