import { Eye, Pencil } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { MarkdownView } from './MarkdownView';

export function MarkdownEditor({
  value, onChange, editing, onEditingChange, placeholder, minRows = 12,
}: {
  value: string;
  onChange: (v: string) => void;
  editing: boolean;
  onEditingChange: (v: boolean) => void;
  placeholder?: string;
  minRows?: number;
}) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center justify-end gap-2 border-b border-border px-3 py-1.5">
        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
          {editing ? <Pencil className="size-3.5" /> : <Eye className="size-3.5" />}
          {editing ? '编辑' : '视图'}
        </span>
        <Switch checked={editing} onCheckedChange={onEditingChange} aria-label="编辑开关" />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {editing ? (
          <textarea
            value={value}
            placeholder={placeholder}
            onChange={(e) => onChange(e.target.value)}
            rows={minRows}
            className="h-full min-h-[16rem] w-full resize-none rounded-md border border-border bg-background p-3 font-mono text-xs leading-6 text-foreground outline-none focus:ring-1 focus:ring-accent"
          />
        ) : value.trim() ? (
          <MarkdownView markdown={value} />
        ) : (
          <p className="text-sm text-muted-foreground">{placeholder ?? '暂无内容'}</p>
        )}
      </div>
    </div>
  );
}
