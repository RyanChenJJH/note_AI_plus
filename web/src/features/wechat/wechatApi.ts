import { request } from '@/lib/api';
import type { WechatConfig, WechatSaveKind } from './wechatTypes';

export const getWechatConfig = () => request<WechatConfig>('/api/wechat/config');

export const putWechatConfig = (cfg: WechatConfig) =>
  request<{ ok: boolean }>('/api/wechat/config', { method: 'PUT', body: JSON.stringify(cfg) });

export const postWechatPlan = (source: string) =>
  request<{ topics: string }>('/api/wechat/plan', { method: 'POST', body: JSON.stringify({ source }) });

export const postWechatGenerate = (source: string, topics: string) =>
  request<{ draft: string }>('/api/wechat/generate', { method: 'POST', body: JSON.stringify({ source, topics }) });

export const postWechatSave = (content: string, kind: WechatSaveKind) =>
  request<{ ok: boolean; path: string }>('/api/wechat/save', { method: 'POST', body: JSON.stringify({ content, kind }) });
