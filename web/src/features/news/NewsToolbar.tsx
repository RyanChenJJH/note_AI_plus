// 阶段 9：使用界面运行控制。去掉「来源」，保留四领域；估算内联展示（无弹窗，#新增-1）。
import { useMemo, useState } from 'react';
import { Clock, Gauge, Languages, SlidersHorizontal, Tags } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import {
  createInitialNewsRunDraft,
  createNewsRunDraftFromRequest,
  estimateNewsRun,
  runnableDomains,
  sanitizeNewsRunDraftForConfig,
  selectedSourcesForDomain,
  toNewsRunRequest,
  toggleRunOption,
  type NewsRunDraft,
} from './newsRunRequest';
import { NewsPromptBox } from './NewsPromptBox';
import { NEWS_DOMAIN_NAMES, type NewsConfig, type NewsLanguage, type NewsRunRequest, type NewsRunState } from './newsTypes';

const HOURS: { value: '24' | '48' | '168'; label: string }[] = [
  { value: '24', label: '24h' },
  { value: '48', label: '48h' },
  { value: '168', label: '7d' },
];

const LANGUAGES: { value: NewsLanguage; label: string }[] = [
  { value: 'zh', label: '中文' },
  { value: 'en', label: '英文' },
];

const RUN_DRAFT_STORAGE_KEY = 'aida.news.runDraft.v2';

export function NewsToolbar({
  config,
  loading,
  error,
  creating,
  currentRun,
  onCreate,
  onCancel,
}: {
  config: NewsConfig | null;
  loading: boolean;
  error: string | null;
  creating: boolean;
  currentRun: NewsRunState | null;
  onCreate: (request: NewsRunRequest) => void;
  onCancel: () => void;
}) {
  if (loading || !config) return <p className="text-sm text-muted-foreground">加载中…</p>;
  if (error) return <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>;
  return <NewsToolbarReady key={configKey(config)} config={config} creating={creating} currentRun={currentRun} onCreate={onCreate} onCancel={onCancel} />;
}

function NewsToolbarReady({
  config,
  creating,
  currentRun,
  onCreate,
  onCancel,
}: {
  config: NewsConfig;
  creating: boolean;
  currentRun: NewsRunState | null;
  onCreate: (request: NewsRunRequest) => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState<NewsRunDraft>(() => createRememberedNewsRunDraft(config));
  const enabledDomains = useMemo(() => config.domains.filter((d) => d.enabled), [config]);
  const runnable = useMemo(() => new Set(runnableDomains(config)), [config]);
  const running = currentRun?.status === 'queued' || currentRun?.status === 'running';

  const setRememberedDraft = (next: NewsRunDraft | ((prev: NewsRunDraft) => NewsRunDraft)) => {
    setDraft((prev) => {
      const resolved = typeof next === 'function' ? next(prev) : next;
      const sanitized = sanitizeNewsRunDraftForConfig(resolved, config);
      rememberNewsRunDraft(sanitized);
      return sanitized;
    });
  };
  const patch = (partial: Partial<NewsRunDraft>) => setRememberedDraft((prev) => ({ ...prev, ...partial }));

  const request = useMemo(() => toNewsRunRequest(draft), [draft]);
  const estimate = useMemo(() => estimateNewsRun(config, request), [config, request]);
  const canRun = draft.domains.length > 0 && draft.languages.length > 0 && !creating && !running;

  return (
    <section className="space-y-5">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-foreground">运行控制</h2>
        {currentRun && <span className="text-xs text-accent">{running ? '运行中' : '最近任务'}</span>}
      </div>

      <NewsPromptBox
        disabled={creating || running}
        onPlan={(planned) => setRememberedDraft(createNewsRunDraftFromRequest(planned))}
      />

      <Field icon={<Clock className="size-3.5" />} label="时间范围">
        <Segmented
          options={HOURS}
          value={String(draft.hours) as '24' | '48' | '168'}
          onChange={(hours) => patch({ hours: Number(hours) as 24 | 48 | 168 })}
          ariaLabel="资讯时间范围"
          className="w-full flex-wrap"
        />
      </Field>

      <Field icon={<Tags className="size-3.5" />} label="领域（点哪个抓哪个，来源在设置中勾选）">
        <CheckGrid
          options={enabledDomains.map((domain) => {
            const count = selectedSourcesForDomain(config, domain.id).length;
            return {
              value: domain.id,
              label: NEWS_DOMAIN_NAMES[domain.id],
              hint: count > 0 ? `${count} 源` : '未勾选',
              disabled: !runnable.has(domain.id),
            };
          })}
          value={draft.domains}
          onToggle={(domain) => patch({ domains: toggleRunOption(draft.domains, domain) })}
        />
        {runnable.size === 0 && (
          <p className="text-xs text-muted-foreground">还没有勾选任何来源。请点右上角设置，在各领域里勾选来源。</p>
        )}
      </Field>

      <Field icon={<Languages className="size-3.5" />} label="语言">
        <CheckGrid
          options={LANGUAGES}
          value={draft.languages}
          onToggle={(language) => patch({ languages: toggleRunOption(draft.languages, language) })}
        />
      </Field>

      <Field icon={<SlidersHorizontal className="size-3.5" />} label="筛选">
        <div className="grid gap-3">
          <label className="grid gap-1">
            <span className="text-xs text-muted-foreground">阈值</span>
            <Input type="number" min="0" max="10" step="0.5" value={String(draft.threshold)} onChange={(e) => patch({ threshold: Number(e.target.value) })} />
          </label>
          <ToggleLine label="富化" checked={draft.enrich} onChange={(enrich) => patch({ enrich })} />
          <ToggleLine label="主题去重" checked={draft.topicDedup} onChange={(topicDedup) => patch({ topicDedup })} />
        </div>
      </Field>

      <EstimateCard
        domainsCount={draft.domains.length}
        estimatedItems={estimate.estimatedItems}
        totalCalls={estimate.totalCalls}
        highRisk={estimate.highRisk}
      />

      <Button type="button" variant="accent" className="w-full" disabled={!canRun} onClick={() => onCreate(request)}>
        {running ? '运行中' : creating ? '创建中…' : '一键获取资讯'}
      </Button>

      {running && (
        <Button type="button" variant="outline" className="w-full" onClick={onCancel}>
          取消当前任务
        </Button>
      )}
    </section>
  );
}

function EstimateCard({ domainsCount, estimatedItems, totalCalls, highRisk }: { domainsCount: number; estimatedItems: number; totalCalls: number; highRisk: boolean }) {
  return (
    <div className="space-y-1 rounded-md border border-border bg-card/60 px-3 py-2.5 text-xs">
      <div className="flex items-center gap-2 font-medium text-muted-foreground">
        <Gauge className="size-3.5" />
        预计开销（估算）
      </div>
      <p className="text-foreground">
        {domainsCount} 个领域 · 约抓 <span className="font-medium">{estimatedItems}</span> 条 · 模型调用约 <span className="font-medium">{totalCalls}</span> 次
      </p>
      <p className={cn(highRisk ? 'text-amber-600 dark:text-amber-400' : 'text-muted-foreground')}>
        {highRisk ? '提示：多领域/重型源会使调用量与耗时偏高，按需取舍。' : '实际费用以模型服务账单为准。'}
      </p>
    </div>
  );
}

function configKey(config: NewsConfig): string {
  return JSON.stringify({
    domains: config.domains.map((d) => [d.id, d.enabled]),
    selection: config.selection,
    languages: config.ai.languages,
  });
}

function createRememberedNewsRunDraft(config: NewsConfig): NewsRunDraft {
  const fallback = createInitialNewsRunDraft(config);
  try {
    const raw = window.localStorage.getItem(RUN_DRAFT_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<NewsRunDraft>;
    return sanitizeNewsRunDraftForConfig({ ...fallback, ...parsed }, config);
  } catch {
    return fallback;
  }
}

function rememberNewsRunDraft(draft: NewsRunDraft): void {
  try {
    window.localStorage.setItem(RUN_DRAFT_STORAGE_KEY, JSON.stringify(draft));
  } catch {
    // Ignore storage failures; controls still work for the current page.
  }
}

function Field({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
        {icon}
        {label}
      </div>
      {children}
    </div>
  );
}

function CheckGrid<T extends string>({
  options,
  value,
  onToggle,
}: {
  options: { value: T; label: string; hint?: string; disabled?: boolean }[];
  value: T[];
  onToggle: (value: T) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {options.map((option) => {
        const checked = value.includes(option.value);
        return (
          <label
            key={option.value}
            className={cn(
              'flex h-9 items-center gap-2 rounded-md border px-2.5 text-sm transition-colors',
              option.disabled
                ? 'cursor-not-allowed border-border bg-muted/40 text-muted-foreground opacity-60'
                : checked
                  ? 'border-accent bg-accent/10 text-accent'
                  : 'border-border bg-card text-muted-foreground',
            )}
            title={option.disabled ? '该领域未勾选来源' : undefined}
          >
            <Checkbox checked={checked} disabled={option.disabled} onChange={() => !option.disabled && onToggle(option.value)} />
            <span className="min-w-0 flex-1 truncate">{option.label}</span>
            {option.hint && <span className="shrink-0 text-[10px] text-muted-foreground">{option.hint}</span>}
          </label>
        );
      })}
    </div>
  );
}

function ToggleLine({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center justify-between gap-3 rounded-md bg-muted/60 px-3 py-2">
      <span className="text-sm text-foreground">{label}</span>
      <Switch checked={checked} onCheckedChange={onChange} />
    </label>
  );
}
