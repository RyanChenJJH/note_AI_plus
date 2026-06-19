// 阶段 9：资讯设置（v2）。左侧四领域 Tab + 自定义源 + 基础与模型；按来源类型分组勾选（#19/#3/#4/#7/#13/#15/#16）。
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { getNewsConfig, putNewsConfig, type ApiError } from '@/lib/api';
import { Modal } from '@/components/ui/modal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Checkbox } from '@/components/ui/checkbox';
import { Segmented } from '@/components/ui/segmented';
import { cn } from '@/lib/utils';
import { NewsSourceCatalog } from './NewsSourceCatalog';
import { NewsCustomSourcePanel } from './NewsCustomSourcePanel';
import {
  NEWS_DOMAIN_IDS,
  NEWS_DOMAIN_NAMES,
  type NewsAiProvider,
  type NewsConfig,
  type NewsDomainId,
  type NewsLanguage,
  type NewsRssCatalogSource,
} from './newsTypes';

const PROVIDERS: { value: NewsAiProvider; label: string }[] = [
  { value: 'openai', label: 'OpenAI' },
  { value: 'deepseek', label: 'DeepSeek' },
  { value: 'anthropic', label: 'Anthropic' },
  { value: 'gemini', label: 'Gemini' },
  { value: 'ollama', label: 'Ollama' },
];

type Tab = NewsDomainId | 'custom' | 'base';

export function NewsSettingsDialog({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved?: () => void }) {
  const [cfg, setCfg] = useState<NewsConfig | null>(null);
  const [tab, setTab] = useState<Tab>('ai');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setError(null);
    setLoading(true);
    getNewsConfig()
      .then((c) => alive && setCfg(c))
      .catch((e) => alive && setError((e as ApiError).message))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [open]);

  const patch = useCallback((p: Partial<NewsConfig>) => setCfg((c) => (c ? { ...c, ...p } : c)), []);
  const patchAi = useCallback((p: Partial<NewsConfig['ai']>) => setCfg((c) => (c ? { ...c, ai: { ...c.ai, ...p } } : c)), []);
  const patchRsshub = useCallback((p: Partial<NewsConfig['rsshub']>) => setCfg((c) => (c ? { ...c, rsshub: { ...c.rsshub, ...p } } : c)), []);
  const patchTwitter = useCallback((p: Partial<NewsConfig['twitter']>) => setCfg((c) => (c ? { ...c, twitter: { ...c.twitter, ...p } } : c)), []);

  const toggleSelection = useCallback((domain: NewsDomainId, id: string) => {
    setCfg((c) => {
      if (!c) return c;
      const list = c.selection[domain] ?? [];
      const next = list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
      return { ...c, selection: { ...c.selection, [domain]: next } };
    });
  }, []);

  const toggleMany = useCallback((domain: NewsDomainId, ids: string[], on: boolean) => {
    setCfg((c) => {
      if (!c) return c;
      const set = new Set(c.selection[domain] ?? []);
      for (const id of ids) on ? set.add(id) : set.delete(id);
      return { ...c, selection: { ...c.selection, [domain]: [...set] } };
    });
  }, []);

  const setDomainEnabled = useCallback((domain: NewsDomainId, enabled: boolean) => {
    setCfg((c) => (c ? { ...c, domains: c.domains.map((d) => (d.id === domain ? { ...d, enabled } : d)) } : c));
  }, []);

  const addCustom = useCallback((source: NewsRssCatalogSource) => {
    setCfg((c) => (c ? { ...c, catalog: [...c.catalog, source] } : c));
  }, []);

  const deleteCustom = useCallback((id: string) => {
    setCfg((c) => {
      if (!c) return c;
      const selection = { ...c.selection };
      for (const d of NEWS_DOMAIN_IDS) selection[d] = (selection[d] ?? []).filter((x) => x !== id);
      return { ...c, catalog: c.catalog.filter((s) => s.id !== id), selection };
    });
  }, []);

  const setOutputLanguages = useCallback((languages: NewsLanguage[]) => {
    setCfg((c) => (c ? { ...c, ai: { ...c.ai, languages }, defaults: { ...c.defaults, languages } } : c));
  }, []);

  async function save() {
    if (!cfg) return;
    setSaving(true);
    setError(null);
    try {
      await putNewsConfig(cfg);
      onSaved?.();
      onClose();
    } catch (e) {
      setError((e as ApiError).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="资讯设置"
      className="max-w-5xl"
      footer={
        <>
          {error && <span className="mr-auto text-xs text-destructive">{error}</span>}
          <Button variant="ghost" onClick={onClose}>
            取消
          </Button>
          <Button variant="accent" onClick={save} disabled={!cfg || saving}>
            {saving ? '保存中…' : '保存'}
          </Button>
        </>
      }
    >
      {loading || !cfg ? (
        <p className="text-sm text-muted-foreground">加载中…</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-[11rem_minmax(0,1fr)]">
          <nav className="flex flex-row flex-wrap gap-1 md:flex-col">
            {NEWS_DOMAIN_IDS.map((id) => (
              <TabButton key={id} active={tab === id} onClick={() => setTab(id)} label={NEWS_DOMAIN_NAMES[id]} count={cfg.selection[id]?.length ?? 0} />
            ))}
            <div className="my-1 hidden border-t border-border md:block" />
            <TabButton active={tab === 'custom'} onClick={() => setTab('custom')} label="自定义源" count={cfg.catalog.filter((s) => s.custom).length} />
            <TabButton active={tab === 'base'} onClick={() => setTab('base')} label="基础与模型" />
          </nav>

          <div className="min-h-[24rem] md:max-h-[60vh] md:overflow-y-auto md:pr-1">
            {isDomain(tab) && (
              <div className="space-y-3">
                <ToggleLine
                  label={`在使用界面显示「${NEWS_DOMAIN_NAMES[tab]}」`}
                  checked={cfg.domains.find((d) => d.id === tab)?.enabled ?? true}
                  onChange={(v) => setDomainEnabled(tab, v)}
                />
                <NewsSourceCatalog
                  catalog={cfg.catalog}
                  domain={tab}
                  selectedIds={cfg.selection[tab] ?? []}
                  onToggle={(id) => toggleSelection(tab, id)}
                  onToggleMany={(ids, on) => toggleMany(tab, ids, on)}
                  onDeleteCustom={deleteCustom}
                />
              </div>
            )}

            {tab === 'custom' && <NewsCustomSourcePanel catalog={cfg.catalog} onAdd={addCustom} onDelete={deleteCustom} />}

            {tab === 'base' && (
              <div className="space-y-5">
                <Panel title="基础路径">
                  <Field label="Horizon 路径">
                    <Input value={cfg.horizonPath} onChange={(e) => patch({ horizonPath: e.target.value })} />
                  </Field>
                  <Field label="保存目录">
                    <Input value={cfg.saveDir} onChange={(e) => patch({ saveDir: e.target.value })} />
                  </Field>
                </Panel>

                <Panel title="RSSHub">
                  <p className="text-xs text-muted-foreground">勾选了 RSSHub 源时，一键获取会自动确保容器就绪。</p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="RSSHub 地址">
                      <Input value={cfg.rsshub.baseUrl} onChange={(e) => patchRsshub({ baseUrl: e.target.value })} placeholder="http://localhost:1200" />
                    </Field>
                    <Field label="RSSHub 项目路径（docker compose 目录）">
                      <Input value={cfg.rsshub.projectPath} onChange={(e) => patchRsshub({ projectPath: e.target.value })} />
                    </Field>
                  </div>
                  <ToggleLine label="抓取时自动启动 RSSHub 容器" checked={cfg.rsshub.autoStart} onChange={(v) => patchRsshub({ autoStart: v })} />
                </Panel>

                <Panel title="输出语言">
                  <p className="text-xs text-muted-foreground">
                    控制 Horizon 大模型生成摘要的语言（不是抓取语言）。中文会保留 GPT-4、CUDA 等英文专有名词。
                  </p>
                  <CheckGroup
                    options={[
                      { value: 'zh', label: '中文' },
                      { value: 'en', label: '英文' },
                    ]}
                    value={cfg.ai.languages}
                    onChange={(v) => setOutputLanguages(v)}
                  />
                </Panel>

                <Panel title="模型">
                  <Field label="Provider">
                    <Segmented options={PROVIDERS} value={cfg.ai.provider} onChange={(provider) => patchAi({ provider })} ariaLabel="资讯模型 provider" className="flex-wrap" />
                  </Field>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="模型">
                      <Input value={cfg.ai.model} onChange={(e) => patchAi({ model: e.target.value })} />
                    </Field>
                    <Field label="API Key Env">
                      <Input value={cfg.ai.apiKeyEnv} onChange={(e) => patchAi({ apiKeyEnv: e.target.value })} />
                    </Field>
                  </div>
                  <Field label="Base URL">
                    <Input value={cfg.ai.baseUrl ?? ''} onChange={(e) => patchAi({ baseUrl: e.target.value })} />
                  </Field>
                  <Field label="API Key">
                    <Input type="password" value={cfg.ai.apiKey} onChange={(e) => patchAi({ apiKey: e.target.value })} placeholder="留 ******** 表示不修改" />
                  </Field>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <NumberField label="温度" value={cfg.ai.temperature} step={0.1} onChange={(temperature) => patchAi({ temperature })} />
                    <NumberField label="maxTokens" value={cfg.ai.maxTokens} step={256} onChange={(maxTokens) => patchAi({ maxTokens })} />
                    <NumberField label="throttleSec" value={cfg.ai.throttleSec} step={0.5} onChange={(throttleSec) => patchAi({ throttleSec })} />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <NumberField label="analysisConcurrency" value={cfg.ai.analysisConcurrency} onChange={(analysisConcurrency) => patchAi({ analysisConcurrency })} />
                    <NumberField label="enrichmentConcurrency" value={cfg.ai.enrichmentConcurrency} onChange={(enrichmentConcurrency) => patchAi({ enrichmentConcurrency })} />
                  </div>
                </Panel>

                <Panel title="Twitter / X 抓取（Apify）">
                  <p className="text-xs text-muted-foreground">账号在各领域 Tab 勾选；这里配置全局抓取参数与 Apify 凭证。</p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Apify Token Env">
                      <Input value={cfg.twitter.apifyTokenEnv} onChange={(e) => patchTwitter({ apifyTokenEnv: e.target.value })} />
                    </Field>
                    <Field label="Apify Token">
                      <Input type="password" value={cfg.twitter.apifyToken} onChange={(e) => patchTwitter({ apifyToken: e.target.value })} placeholder="留 ******** 表示不修改" />
                    </Field>
                  </div>
                  <NumberField label="每账号抓取条数" value={cfg.twitter.fetchLimit} onChange={(fetchLimit) => patchTwitter({ fetchLimit })} />
                </Panel>
              </div>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}

function isDomain(tab: Tab): tab is NewsDomainId {
  return (NEWS_DOMAIN_IDS as string[]).includes(tab);
}

function TabButton({ active, onClick, label, count }: { active: boolean; onClick: () => void; label: string; count?: number }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex items-center justify-between gap-2 rounded-md px-3 py-2 text-left text-sm transition-colors',
        active ? 'bg-accent/12 font-medium text-accent' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
      )}
    >
      <span className="truncate">{label}</span>
      {count !== undefined && count > 0 && (
        <span className={cn('rounded-full px-1.5 text-[10px] leading-5', active ? 'bg-accent/20 text-accent' : 'bg-muted text-muted-foreground')}>{count}</span>
      )}
    </button>
  );
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3 rounded-md border border-border bg-card/70 p-4">
      <h3 className="font-medium text-foreground">{title}</h3>
      {children}
    </section>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-xs text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

function NumberField({ label, value, onChange, step = 1 }: { label: string; value: number; onChange: (value: number) => void; step?: number }) {
  return (
    <Field label={label}>
      <Input type="number" step={step} value={String(value)} onChange={(e) => onChange(Number(e.target.value))} />
    </Field>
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

function CheckGroup<T extends string>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T[]; onChange: (v: T[]) => void }) {
  return (
    <div className="flex flex-wrap gap-3">
      {options.map((option) => {
        const checked = value.includes(option.value);
        return (
          <label key={option.value} className="flex items-center gap-2 text-sm text-foreground">
            <Checkbox
              checked={checked}
              onChange={() => {
                const next = checked ? value.filter((v) => v !== option.value) : [...value, option.value];
                onChange(next.length > 0 ? next : [option.value]);
              }}
            />
            {option.label}
          </label>
        );
      })}
    </div>
  );
}
