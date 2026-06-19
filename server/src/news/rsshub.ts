import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import type { NewsConfig, NewsDomainId } from './types.ts';
import { domainNeedsRsshub } from './horizon.ts';

export interface EnsureRsshubResult {
  ok: boolean;
  message: string;
  started: boolean;
}

export interface EnsureRsshubOptions {
  signal?: AbortSignal;
  /** 注入点：便于测试替换健康检查与容器启动。 */
  healthCheck?: (baseUrl: string, signal?: AbortSignal) => Promise<boolean>;
  startContainer?: (projectPath: string, signal?: AbortSignal) => Promise<{ ok: boolean; message: string }>;
  /** 启动后轮询健康检查的最长时间（ms）与间隔（ms）。 */
  readyTimeoutMs?: number;
  pollIntervalMs?: number;
}

/**
 * 确保 RSSHub 可用（#12）：先健康检查，不通且 autoStart 时 docker compose up -d，再轮询直到就绪。
 * 失败不抛异常，返回可读 message，由调用方决定是否继续（direct 源仍可抓）。
 */
export async function ensureRsshubUp(cfg: NewsConfig, opts: EnsureRsshubOptions = {}): Promise<EnsureRsshubResult> {
  const baseUrl = cfg.rsshub.baseUrl.trim() || 'http://localhost:1200';
  const health = opts.healthCheck ?? defaultHealthCheck;

  if (await health(baseUrl, opts.signal)) {
    return { ok: true, started: false, message: `RSSHub 已在运行：${baseUrl}` };
  }
  if (!cfg.rsshub.autoStart) {
    return { ok: false, started: false, message: `RSSHub 不可达且未开启自动启动：${baseUrl}` };
  }
  if (!cfg.rsshub.projectPath.trim() || !existsSync(cfg.rsshub.projectPath)) {
    return { ok: false, started: false, message: `RSSHub 项目路径无效，无法自动启动：${cfg.rsshub.projectPath}` };
  }

  const start = opts.startContainer ?? defaultStartContainer;
  const startResult = await start(cfg.rsshub.projectPath, opts.signal);
  if (!startResult.ok) {
    return { ok: false, started: false, message: `RSSHub 自动启动失败：${startResult.message}` };
  }

  const ready = await waitForReady(baseUrl, health, opts);
  return ready
    ? { ok: true, started: true, message: `RSSHub 已自动启动并就绪：${baseUrl}` }
    : { ok: false, started: true, message: `RSSHub 已发出启动命令但未在限定时间内就绪：${baseUrl}（请检查 Docker Desktop 与端口 1200）` };
}

export function runNeedsRsshub(cfg: NewsConfig, domains: NewsDomainId[]): boolean {
  return domains.some((domain) => domainNeedsRsshub(cfg, domain));
}

async function waitForReady(
  baseUrl: string,
  health: (baseUrl: string, signal?: AbortSignal) => Promise<boolean>,
  opts: EnsureRsshubOptions,
): Promise<boolean> {
  const timeout = opts.readyTimeoutMs ?? 40000;
  const interval = opts.pollIntervalMs ?? 2000;
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    if (opts.signal?.aborted) return false;
    if (await health(baseUrl, opts.signal)) return true;
    await delay(interval, opts.signal);
  }
  return health(baseUrl, opts.signal);
}

async function defaultHealthCheck(baseUrl: string, signal?: AbortSignal): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort, { once: true });
  try {
    const res = await fetch(`${baseUrl.replace(/\/+$/, '')}/`, { signal: controller.signal });
    return res.ok || res.status === 404; // 服务在跑即可，根路径可能 404
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

function defaultStartContainer(projectPath: string, signal?: AbortSignal): Promise<{ ok: boolean; message: string }> {
  return new Promise((resolve) => {
    const child = spawn('docker', ['compose', 'up', '-d'], { cwd: projectPath, windowsHide: true });
    const stderr: Buffer[] = [];
    let spawnError: Error | undefined;
    child.on('error', (err: Error) => {
      spawnError = err;
    });
    child.stderr?.on('data', (chunk: Buffer) => stderr.push(chunk));
    const onAbort = () => child.kill();
    signal?.addEventListener('abort', onAbort, { once: true });
    child.on('close', (code) => {
      signal?.removeEventListener('abort', onAbort);
      if (spawnError) {
        resolve({ ok: false, message: `无法执行 docker compose：${spawnError.message}（请确认已安装并启动 Docker Desktop）` });
        return;
      }
      const err = Buffer.concat(stderr).toString('utf8').trim();
      resolve(code === 0 ? { ok: true, message: 'docker compose up -d 成功' } : { ok: false, message: err || `docker compose 退出码 ${code}` });
    });
  });
}

function delay(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      resolve();
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}
