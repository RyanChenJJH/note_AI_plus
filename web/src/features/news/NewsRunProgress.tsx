import { AlertTriangle, CheckCircle2, Clock3, LoaderCircle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { NEWS_DOMAIN_NAMES, type NewsDomainId, type NewsLanguage, type NewsRunStage, type NewsRunState, type NewsRunStatus } from './newsTypes';

const STAGES: { id: NewsRunStage; label: string }[] = [
  { id: 'validate', label: '校验' },
  { id: 'fetch', label: '抓取' },
  { id: 'score', label: '评分' },
  { id: 'filter', label: '筛选' },
  { id: 'enrich', label: '富化' },
  { id: 'summarize', label: '摘要' },
  { id: 'done', label: '完成' },
];

export function NewsRunProgress({ run, polling }: { run: NewsRunState | null; polling: boolean }) {
  if (!run) {
    return (
      <section className="space-y-4">
        <Header status="idle" polling={false} />
        <div className="space-y-2">
          <div className="h-2 rounded-full bg-muted" />
          <div className="h-2 w-5/6 rounded-full bg-muted" />
          <div className="h-2 w-2/3 rounded-full bg-muted" />
        </div>
        <p className="text-sm text-muted-foreground">创建任务后，这里会显示阶段进度与运行日志。</p>
      </section>
    );
  }

  const activeIndex = stageIndex(run.stage);
  const progress = clamp(run.progress, 0, 100);
  const elapsed = stageElapsedText(run);

  return (
    <section className="flex h-full min-h-0 flex-col">
      <Header status={run.status} polling={polling} />

      <div className="mt-4 space-y-2">
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>{stageLabel(run.stage)}</span>
          <span>{Math.round(progress)}%</span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-muted">
          <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${progress}%` }} />
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2">
        {STAGES.map((stage, index) => {
          const done = run.status === 'succeeded' || index < activeIndex;
          const active = index === activeIndex && run.status !== 'succeeded';
          return (
            <span
              key={stage.id}
              className={cn(
                'rounded-md border px-2 py-1 text-xs',
                done
                  ? 'border-accent/40 bg-accent/10 text-accent'
                  : active
                    ? 'border-border bg-card text-foreground'
                    : 'border-border bg-muted/60 text-muted-foreground',
              )}
            >
              {stage.label}
            </span>
          );
        })}
      </div>

      <div className="mt-5 space-y-3 text-sm">
        <MetaLine label="Run ID" value={run.runId} />
        {horizonRunsText(run.horizonRunIds) && <MetaLine label="Horizon" value={horizonRunsText(run.horizonRunIds)} />}
        {elapsed && <MetaLine label="当前阶段耗时" value={elapsed} />}
        <MetaLine label="语言" value={languageList(run.summaryLanguages.length > 0 ? run.summaryLanguages : run.request.languages)} />
        {run.error && (
          <div className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{run.error}</div>
        )}
      </div>

      <div className="mt-5 min-h-0 flex-1">
        <h3 className="text-sm font-semibold text-foreground">运行日志</h3>
        <div className="mt-2 max-h-[22rem] space-y-2 overflow-y-auto rounded-md border border-border bg-card/70 p-3">
          {run.logs.length > 0 ? (
            run.logs.map((log, index) => (
              <p key={`${index}-${log}`} className="break-words font-mono text-xs leading-relaxed text-muted-foreground">
                {log}
              </p>
            ))
          ) : (
            <p className="text-xs text-muted-foreground">暂无日志。</p>
          )}
        </div>
      </div>
    </section>
  );
}

function Header({ status, polling }: { status: NewsRunStatus | 'idle'; polling: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
        <StatusIcon status={status} polling={polling} />
        运行状态
      </div>
      <span className="rounded-md bg-muted px-2 py-1 text-xs text-muted-foreground">{statusText(status)}</span>
    </div>
  );
}

function StatusIcon({ status, polling }: { status: NewsRunStatus | 'idle'; polling: boolean }) {
  const className = cn('size-4 text-accent', polling && 'animate-spin');
  if (polling || status === 'running' || status === 'queued') return <LoaderCircle className={className} />;
  if (status === 'succeeded') return <CheckCircle2 className={className} />;
  if (status === 'failed' || status === 'cancelled') return <AlertTriangle className={className} />;
  return <Clock3 className={className} />;
}

function MetaLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="space-y-1">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="break-all text-foreground">{value}</p>
    </div>
  );
}

function statusText(status: NewsRunStatus | 'idle'): string {
  const labels: Record<NewsRunStatus | 'idle', string> = {
    idle: '未开始',
    queued: '排队中',
    running: '运行中',
    succeeded: '已完成',
    failed: '失败',
    cancelled: '已取消',
  };
  return labels[status];
}

function stageLabel(stage: NewsRunStage): string {
  return STAGES.find((item) => item.id === stage)?.label ?? stage;
}

function stageIndex(stage: NewsRunStage): number {
  return Math.max(0, STAGES.findIndex((item) => item.id === stage));
}

function languageList(languages: NewsLanguage[]): string {
  return languages.map((language) => (language === 'zh' ? '中文' : '英文')).join(' / ') || '未返回';
}

function horizonRunsText(runIds: Partial<Record<NewsDomainId, string>> | undefined): string {
  const entries = Object.entries(runIds ?? {}) as [NewsDomainId, string][];
  return entries.map(([domain, id]) => `${NEWS_DOMAIN_NAMES[domain]}: ${id}`).join(' · ');
}

function stageElapsedText(run: NewsRunState): string | null {
  const started = Date.parse(run.stageStartedAt ?? '');
  if (!Number.isFinite(started)) return null;
  const fallbackEnd = Date.parse(run.updatedAt);
  const end = run.status === 'running' || run.status === 'queued'
    ? Date.now()
    : Number.isFinite(fallbackEnd)
      ? fallbackEnd
      : Date.now();
  const seconds = Math.max(0, Math.floor((end - started) / 1000));
  const minutes = Math.floor(seconds / 60);
  const restSeconds = seconds % 60;
  if (minutes <= 0) return `${restSeconds} 秒`;
  return `${minutes} 分 ${restSeconds} 秒`;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}
