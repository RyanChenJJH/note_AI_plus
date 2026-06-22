// 后端 API 薄封装：所有请求走同源 /api（dev 由 Vite 代理到 127.0.0.1:8787）。
// 仅读写后端，绝不直接访问 .claude/.codex/导出目录（约束见 docs/02 §7）。
import type {
  AiCommitRequest,
  AiCommitResult,
  AiPreviewResult,
  AppConfig,
  ExportRequest,
  ExportResult,
  Range,
  Session,
  SessionDetail,
  Source,
} from './types.ts';
import type {
  NewsConfig,
  NewsDomainId,
  NewsLanguage,
  NewsPreviewResult,
  NewsRunCreated,
  NewsRunListResult,
  NewsRunRequest,
  NewsRunState,
  NewsSaveResult,
} from '@/features/news/newsTypes';

export interface ApiError {
  status: number;
  message: string;
  body?: unknown;
}

export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      headers: { 'Content-Type': 'application/json' },
      ...init,
    });
  } catch {
    // 网络层失败（后端没起/被拒）：归一为离线错误，调用方自行降级。
    throw { status: 0, message: '无法连接本地服务（请确认后端已启动）' } as ApiError;
  }
  if (!res.ok) {
    let message = `请求失败（${res.status}）`;
    let body: unknown;
    try {
      body = await res.json();
      if (isErrorBody(body)) message = body.error;
    } catch {
      /* 非 JSON 错误体，沿用默认文案 */
    }
    throw { status: res.status, message, body } as ApiError;
  }
  return (await res.json()) as T;
}

/** 安全提取错误消息：对象有 .message 时返回，否则 '未知错误'。 */
export function getApiErrorMessage(e: unknown): string {
  if (typeof e === 'object' && e !== null && 'message' in e && typeof (e as { message?: unknown }).message === 'string') {
    return (e as { message: string }).message;
  }
  return '未知错误';
}

function isErrorBody(v: unknown): v is { error: string } {
  return typeof v === 'object' && v !== null && 'error' in v && typeof (v as { error?: unknown }).error === 'string';
}

export const apiGet = <T>(path: string) => request<T>(path);

export interface SourcesResult {
  claude: { count: number };
  codex: { count: number };
}

export const getSources = () => apiGet<SourcesResult>('/api/sources');

/** 列表：某源 + 时间范围；后端 scanner 层已做范围筛选。 */
export const getSessions = (source: Source, range: Range) =>
  apiGet<Session[]>(`/api/sessions?source=${source}&range=${range}`);

/** 单会话分轮；thinking=true 时回复保留思考过程。 */
export const getSession = (id: string, thinking: boolean) =>
  apiGet<SessionDetail>(
    `/api/sessions/${encodeURIComponent(id)}${thinking ? '?thinking=true' : ''}`,
  );

/** 手动导出选中块为 md（原样），后端写文件 + 记 manifest。 */
export const postExport = (body: ExportRequest) =>
  request<ExportResult>('/api/export', {
    method: 'POST',
    body: JSON.stringify(body),
  });

// ---- AI 整理 + 配置（阶段 7）----

/** 读配置（apiKey 已脱敏）。 */
export const getConfig = () => apiGet<AppConfig>('/api/config');

/** 保存配置（apiKey 传 ******** 表示不改）。 */
export const putConfig = (cfg: AppConfig) =>
  request<{ ok: boolean }>('/api/config', { method: 'PUT', body: JSON.stringify(cfg) });

/** AI 预览：把勾选块整理成知识笔记，不写盘（10–60s）。 */
export const aiPreview = (body: { id: string; blockIds: string[] }) =>
  request<AiPreviewResult>('/api/ai/preview', { method: 'POST', body: JSON.stringify(body) });

/** AI 提交：把确认后的笔记写入知识库目录 + 记 manifest。 */
export const aiCommit = (body: AiCommitRequest) =>
  request<AiCommitResult>('/api/ai/commit', { method: 'POST', body: JSON.stringify(body) });

// ---- AI资讯获取配置（阶段 8）----

/** 读资讯配置（apiKey/token 已脱敏）。 */
export const getNewsConfig = () => apiGet<NewsConfig>('/api/news/config');

/** 保存资讯配置（apiKey/token 传 ******** 表示不改）。 */
export const putNewsConfig = (cfg: NewsConfig) =>
  request<{ ok: boolean }>('/api/news/config', { method: 'PUT', body: JSON.stringify(cfg) });

/** 创建资讯获取任务。 */
export const postNewsRun = (body: NewsRunRequest) =>
  request<NewsRunCreated>('/api/news/runs', { method: 'POST', body: JSON.stringify(body) });

export const getNewsRuns = () => apiGet<NewsRunListResult>('/api/news/runs');

/** 将自然语言意图解析为资讯获取参数；只回填，不自动运行。 */
export const postNewsPlan = (prompt: string) =>
  request<NewsRunRequest>('/api/news/plan', { method: 'POST', body: JSON.stringify({ prompt }) });

export const getNewsRun = (runId: string) =>
  apiGet<NewsRunState>(`/api/news/runs/${encodeURIComponent(runId)}`);

export const postNewsCancel = (runId: string) =>
  request<NewsRunState>(`/api/news/runs/${encodeURIComponent(runId)}/cancel`, { method: 'POST' });

export const getNewsPreview = (runId: string, domain?: NewsDomainId, language?: NewsLanguage) => {
  const qs = new URLSearchParams();
  if (domain) qs.set('domain', domain);
  if (language) qs.set('language', language);
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiGet<NewsPreviewResult>(`/api/news/runs/${encodeURIComponent(runId)}/preview${suffix}`);
};

export const postNewsSave = (runId: string, domain?: NewsDomainId, language?: NewsLanguage) =>
  request<{ ok: boolean } & NewsSaveResult>(`/api/news/runs/${encodeURIComponent(runId)}/save`, {
    method: 'POST',
    body: JSON.stringify({ ...(domain ? { domain } : {}), ...(language ? { language } : {}) }),
  });
