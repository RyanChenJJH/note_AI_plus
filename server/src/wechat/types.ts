// AI 推文制作配置类型。密钥不入库：只存 apiKeyEnv 变量名，运行时读 process.env。
import type { AiProvider } from '../types.ts';

export interface WechatAiConfig {
  provider: AiProvider;   // 'openai-compatible' | 'anthropic' | 'ollama'
  baseUrl: string;
  apiKey: string;         // 历史明文（脱敏返回）；运行时优先环境变量
  apiKeyEnv: string;      // 默认 DEEPSEEK_API_KEY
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
