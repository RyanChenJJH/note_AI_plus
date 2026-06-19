// 阶段 9：某领域下的源目录（按来源类型分组 → 勾选 + 说明 + 人物中文名/身份）。#3/#4/#19
import { Trash2 } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { cn } from '@/lib/utils';
import type { NewsCatalogSource, NewsDomainId } from './newsTypes';
import { buildNewsSourceGroups } from './newsSourceCatalogGroups';

export function NewsSourceCatalog({
  catalog,
  domain,
  selectedIds,
  onToggle,
  onToggleMany,
  onDeleteCustom,
}: {
  catalog: NewsCatalogSource[];
  domain: NewsDomainId;
  selectedIds: string[];
  onToggle: (id: string) => void;
  onToggleMany: (ids: string[], next: boolean) => void;
  onDeleteCustom?: (id: string) => void;
}) {
  const selected = new Set(selectedIds);
  const inDomain = catalog.filter((s) => s.domains.includes(domain));
  const groups = buildNewsSourceGroups(catalog, domain, selectedIds);

  if (inDomain.length === 0) {
    return <p className="rounded-md border border-dashed border-border px-3 py-6 text-center text-sm text-muted-foreground">该领域暂无来源，可到「自定义源」添加。</p>;
  }

  return (
    <div className="space-y-3">
      {groups.map((group) => {
        const ids = group.items.map((s) => s.id);
        const allChecked = group.checkedCount === group.totalCount;
        return (
          <details key={group.key} open className="group rounded-md border border-border bg-card/60">
            <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2 text-sm font-medium text-foreground">
              <span className="flex-1">{group.label}</span>
              <span className="text-xs text-muted-foreground">
                {group.checkedCount}/{group.totalCount}
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  onToggleMany(ids, !allChecked);
                }}
                className="rounded border border-border px-2 py-0.5 text-xs text-muted-foreground transition-colors hover:border-accent hover:text-accent"
              >
                {allChecked ? '清空本组' : '全选本组'}
              </button>
            </summary>
            <div className="space-y-2 border-t border-border p-2">
              {group.subgroups ? (
                group.subgroups.map((subgroup) => {
                  const subgroupIds = subgroup.items.map((source) => source.id);
                  const subgroupAllChecked = subgroup.checkedCount === subgroup.totalCount;
                  return (
                    <section key={subgroup.key} className="rounded-md bg-muted/35 p-2">
                      <div className="mb-1.5 flex items-center gap-2 text-xs font-medium text-muted-foreground">
                        <span className="flex-1">{subgroup.label}</span>
                        <span>
                          {subgroup.checkedCount}/{subgroup.totalCount}
                        </span>
                        <button
                          type="button"
                          onClick={() => onToggleMany(subgroupIds, !subgroupAllChecked)}
                          className="rounded border border-border bg-card px-2 py-0.5 text-[11px] text-muted-foreground transition-colors hover:border-accent hover:text-accent"
                        >
                          {subgroupAllChecked ? '清空' : '全选'}
                        </button>
                      </div>
                      <SourceRows items={subgroup.items} selected={selected} onToggle={onToggle} onDeleteCustom={onDeleteCustom} />
                    </section>
                  );
                })
              ) : (
                <SourceRows items={group.items} selected={selected} onToggle={onToggle} onDeleteCustom={onDeleteCustom} />
              )}
            </div>
          </details>
        );
      })}
    </div>
  );
}

function SourceRows({
  items,
  selected,
  onToggle,
  onDeleteCustom,
}: {
  items: NewsCatalogSource[];
  selected: Set<string>;
  onToggle: (id: string) => void;
  onDeleteCustom?: (id: string) => void;
}) {
  return (
    <div className="space-y-1">
      {items.map((source) => (
        <SourceRow
          key={source.id}
          source={source}
          checked={selected.has(source.id)}
          onToggle={() => onToggle(source.id)}
          onDelete={source.custom && onDeleteCustom ? () => onDeleteCustom(source.id) : undefined}
        />
      ))}
    </div>
  );
}

function SourceRow({
  source,
  checked,
  onToggle,
  onDelete,
}: {
  source: NewsCatalogSource;
  checked: boolean;
  onToggle: () => void;
  onDelete?: () => void;
}) {
  return (
    <div className={cn('flex items-start gap-2.5 rounded-md px-2 py-1.5 transition-colors', checked ? 'bg-accent/8' : 'hover:bg-muted/60')}>
      <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-2.5">
        <Checkbox checked={checked} onChange={onToggle} className="mt-0.5 shrink-0" />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-foreground">
            <span className="font-medium">{title(source)}</span>
            <SourceTag source={source} />
          </span>
          <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">{source.description}</span>
        </span>
      </label>
      {onDelete && (
        <button type="button" onClick={onDelete} aria-label="删除自定义源" title="删除自定义源" className="mt-0.5 shrink-0 rounded p-1 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive">
          <Trash2 className="size-3.5" />
        </button>
      )}
    </div>
  );
}

function title(source: NewsCatalogSource): string {
  if (source.kind === 'github_user' || source.kind === 'twitter') {
    const cn = source.cnName && source.cnName !== '暂无通用中文名' && source.cnName !== '机构号' ? ` · ${source.cnName}` : '';
    return `@${source.username}${cn}`;
  }
  if (source.kind === 'github_repo') return `${source.owner}/${source.repo}`;
  if (source.kind === 'reddit_sub') return `r/${source.subreddit}`;
  if (source.kind === 'reddit_user') return `u/${source.username}`;
  if (source.kind === 'telegram') return `@${source.channel}`;
  return source.name;
}

function SourceTag({ source }: { source: NewsCatalogSource }) {
  const tags: string[] = [];
  if (source.kind === 'rss') tags.push(source.via === 'rsshub' ? 'RSSHub' : '直连');
  if (source.kind === 'rss') tags.push(source.sourceNature === 'official' ? '官方' : '第三方');
  if (source.kind === 'ossinsight') tags.push(source.period === 'past_28_days' ? '近28天' : '近24时');
  if (source.kind === 'hackernews') tags.push('Top Stories');
  if (source.kind === 'twitter') tags.push('X');
  if (source.kind === 'github_user') tags.push('GitHub');
  if (source.custom) tags.push('自定义');
  if (tags.length === 0) return null;
  return (
    <>
      {tags.map((tag) => (
        <span key={tag} className="rounded-full border border-border px-1.5 py-0 text-[10px] leading-4 text-muted-foreground">
          {tag}
        </span>
      ))}
    </>
  );
}
