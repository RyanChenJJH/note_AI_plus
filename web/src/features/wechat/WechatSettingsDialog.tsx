import { useEffect, useState, type ReactNode } from 'react';
import { Modal } from '@/components/ui/modal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { getWechatConfig, putWechatConfig } from './wechatApi';
import type { WechatConfig, WechatProvider } from './wechatTypes';
import { getApiErrorMessage } from '@/lib/api';

const PROVIDERS: { value: WechatProvider; label: string }[] = [
  { value: 'openai-compatible', label: 'OpenAI 兼容(含DeepSeek)' },
  { value: 'anthropic', label: 'Anthropic' },
  { value: 'ollama', label: 'Ollama' },
];

export function WechatSettingsDialog({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved?: () => void }) {
  const [cfg, setCfg] = useState<WechatConfig | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setError(null);
    setLoading(true);
    getWechatConfig()
      .then((c) => alive && setCfg(c))
      .catch((e) => alive && setError(getApiErrorMessage(e)))
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, [open]);

  const patch = (p: Partial<WechatConfig>) => setCfg((c) => (c ? { ...c, ...p } : c));
  const patchAi = (p: Partial<WechatConfig['ai']>) => setCfg((c) => (c ? { ...c, ai: { ...c.ai, ...p } } : c));

  async function save() {
    if (!cfg) return;
    setSaving(true);
    setError(null);
    try {
      await putWechatConfig(cfg);
      onSaved?.();
      onClose();
    } catch (e) {
      setError(getApiErrorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="推文制作设置" className="max-w-3xl"
      footer={<>
        {error && <span className="mr-auto text-xs text-destructive">{error}</span>}
        <Button variant="ghost" onClick={onClose}>取消</Button>
        <Button variant="accent" onClick={save} disabled={!cfg || saving}>{saving ? '保存中…' : '保存'}</Button>
      </>}>
      {loading || !cfg ? (
        <p className="text-sm text-muted-foreground">加载中…</p>
      ) : (
        <div className="space-y-5">
          <Panel title="路径">
            <Field label="Skill 路径（含/向下含 SKILL.md）">
              <Input value={cfg.skillPath} onChange={(e) => patch({ skillPath: e.target.value })} />
            </Field>
            <Field label="保存目录">
              <Input value={cfg.saveDir} onChange={(e) => patch({ saveDir: e.target.value })} />
            </Field>
          </Panel>
          <Panel title="模型">
            <Field label="Provider">
              <Segmented options={PROVIDERS} value={cfg.ai.provider} onChange={(provider) => patchAi({ provider })} ariaLabel="推文模型 provider" className="flex-wrap" />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="模型"><Input value={cfg.ai.model} onChange={(e) => patchAi({ model: e.target.value })} /></Field>
              <Field label="API Key Env"><Input value={cfg.ai.apiKeyEnv} onChange={(e) => patchAi({ apiKeyEnv: e.target.value })} /></Field>
            </div>
            <Field label="Base URL"><Input value={cfg.ai.baseUrl} onChange={(e) => patchAi({ baseUrl: e.target.value })} placeholder="https://api.deepseek.com/v1" /></Field>
            <Field label="API Key"><Input type="password" value={cfg.ai.apiKey} onChange={(e) => patchAi({ apiKey: e.target.value })} placeholder="留 ******** 表示不修改；推荐改用环境变量" /></Field>
            <div className="grid gap-3 sm:grid-cols-3">
              <NumberField label="温度" step={0.1} value={cfg.ai.temperature} onChange={(temperature) => patchAi({ temperature })} />
              <NumberField label="timeoutMs" step={1000} value={cfg.ai.timeoutMs} onChange={(timeoutMs) => patchAi({ timeoutMs })} />
              <NumberField label="maxTokens" step={256} value={cfg.ai.maxTokens} onChange={(maxTokens) => patchAi({ maxTokens })} />
            </div>
          </Panel>
        </div>
      )}
    </Modal>
  );
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return <section className="space-y-3 rounded-md border border-border bg-card/70 p-4"><h3 className="font-medium text-foreground">{title}</h3>{children}</section>;
}
function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="flex flex-col gap-1"><span className="text-xs text-muted-foreground">{label}</span>{children}</label>;
}
function NumberField({ label, value, onChange, step = 1 }: { label: string; value: number; onChange: (v: number) => void; step?: number }) {
  return <Field label={label}><Input type="number" step={step} value={String(value)} onChange={(e) => onChange(Number(e.target.value))} /></Field>;
}
