// 阶段 9：自定义源（#13）——手动添加 直连 RSS / RSSHub 源，选归属领域，删除。
import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Segmented } from '@/components/ui/segmented';
import { cn } from '@/lib/utils';
import { createCustomRssSource } from './newsCustomSource';
import { NEWS_DOMAIN_IDS, NEWS_DOMAIN_NAMES, type NewsCatalogSource, type NewsDomainId, type NewsRssCatalogSource, type NewsRssSourceNature } from './newsTypes';

const RSSHUB_TEMPLATES: { label: string; path: string }[] = [
  { label: '小红书用户', path: '/xiaohongshu/user/:user_id/notes' },
  { label: '微博用户', path: '/weibo/user/:uid' },
  { label: '微信公众号（需第三方源）', path: '/wechat/ce/:id' },
  { label: '自定义路径', path: '' },
];

export function NewsCustomSourcePanel({
  catalog,
  onAdd,
  onDelete,
}: {
  catalog: NewsCatalogSource[];
  onAdd: (source: NewsRssCatalogSource) => void;
  onDelete: (id: string) => void;
}) {
  const [via, setVia] = useState<'direct' | 'rsshub'>('direct');
  const [sourceNature, setSourceNature] = useState<NewsRssSourceNature>('third_party');
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [rsshubPath, setRsshubPath] = useState('');
  const [description, setDescription] = useState('');
  const [domains, setDomains] = useState<NewsDomainId[]>([]);
  const [error, setError] = useState<string | null>(null);

  const customSources = catalog.filter((s) => s.custom);

  function reset() {
    setName('');
    setUrl('');
    setRsshubPath('');
    setDescription('');
    setDomains([]);
    setSourceNature('third_party');
    setError(null);
  }

  function add() {
    if (!name.trim()) return setError('请填写名称');
    if (via === 'direct' && !url.trim()) return setError('请填写 RSS 地址');
    if (via === 'rsshub' && !rsshubPath.trim()) return setError('请填写 RSSHub 路径');
    if (domains.length === 0) return setError('请至少选择一个归属领域');
    const id = `custom-${(crypto.randomUUID?.() ?? String(Date.now())).slice(0, 8)}`;
    onAdd(createCustomRssSource({ via, sourceNature, name, url, rsshubPath, description, domains }, id));
    reset();
  }

  return (
    <div className="space-y-5">
      <section className="space-y-3 rounded-md border border-border bg-card/60 p-4">
        <h3 className="text-sm font-medium text-foreground">新增自定义源</h3>
        <p className="text-xs text-muted-foreground">
          直连 = 网站自带 RSS；RSSHub = 通过本地 RSSHub 桥接（如小红书、微博、公众号）。RSSHub 源在抓取时会自动确保容器就绪。
        </p>

        <Segmented
          options={[
            { value: 'direct', label: '直连 RSS' },
            { value: 'rsshub', label: 'RSSHub' },
          ]}
          value={via}
          onChange={(v) => setVia(v as 'direct' | 'rsshub')}
          ariaLabel="自定义源类型"
        />

        <Field label="来源性质">
          <Segmented
            options={[
              { value: 'official', label: '官方资讯来源' },
              { value: 'third_party', label: '第三方资讯来源' },
            ]}
            value={sourceNature}
            onChange={(v) => setSourceNature(v as NewsRssSourceNature)}
            ariaLabel="自定义源来源性质"
            className="flex-wrap"
          />
        </Field>

        <Field label="名称">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="如：某公众号 / 某博主" />
        </Field>

        {via === 'direct' ? (
          <Field label="RSS 地址">
            <Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://example.com/feed.xml" />
          </Field>
        ) : (
          <>
            <Field label="RSSHub 模板">
              <div className="flex flex-wrap gap-1.5">
                {RSSHUB_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.label}
                    type="button"
                    onClick={() => setRsshubPath(tpl.path)}
                    className="rounded border border-border px-2 py-1 text-xs text-muted-foreground transition-colors hover:border-accent hover:text-accent"
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>
            </Field>
            <Field label="RSSHub 路径（以 / 开头，替换 :占位符）">
              <Input value={rsshubPath} onChange={(e) => setRsshubPath(e.target.value)} placeholder="/xiaohongshu/user/你的用户ID/notes" />
            </Field>
          </>
        )}

        <Field label="说明（可选）">
          <Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="一句话说明这个源" />
        </Field>

        <Field label="归属领域（可多选）">
          <div className="flex flex-wrap gap-3">
            {NEWS_DOMAIN_IDS.map((id) => {
              const checked = domains.includes(id);
              return (
                <label key={id} className="flex items-center gap-2 text-sm text-foreground">
                  <Checkbox
                    checked={checked}
                    onChange={() => setDomains((prev) => (checked ? prev.filter((d) => d !== id) : [...prev, id]))}
                  />
                  {NEWS_DOMAIN_NAMES[id]}
                </label>
              );
            })}
          </div>
        </Field>

        {error && <p className="text-xs text-destructive">{error}</p>}
        <Button type="button" variant="accent" size="sm" onClick={add}>
          <Plus className="size-3.5" />
          添加
        </Button>
      </section>

      <section className="space-y-2">
        <h3 className="text-sm font-medium text-foreground">已添加（{customSources.length}）</h3>
        {customSources.length === 0 ? (
          <p className="text-xs text-muted-foreground">还没有自定义源。添加后，需到对应领域 Tab 勾选才会生效；删除前一直保留。</p>
        ) : (
          <div className="space-y-1.5">
            {customSources.map((s) => (
              <div key={s.id} className="flex items-start gap-2 rounded-md border border-border bg-card p-2.5">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-foreground">{s.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {s.kind === 'rss' && (s.via === 'rsshub' ? `RSSHub ${s.rsshubPath}` : s.url)} · {s.kind === 'rss' && (s.sourceNature === 'official' ? '官方' : '第三方')} · {s.domains.map((d) => NEWS_DOMAIN_NAMES[d]).join('、')}
                  </span>
                </span>
                <button type="button" onClick={() => onDelete(s.id)} aria-label="删除" className="shrink-0 rounded p-1 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive">
                  <Trash2 className="size-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className={cn('flex flex-col gap-1')}>
      <span className="text-xs text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}
