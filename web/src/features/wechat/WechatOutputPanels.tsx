import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Copy, Save, CheckCircle2, LoaderCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { MarkdownEditor } from '@/components/markdown/MarkdownEditor';
import { postWechatSave } from './wechatApi';
import { extractL1 } from './extractL1';
import { renderWechatHtml, wrapWechatDocument } from './wechatLayout';
import { getApiErrorMessage } from '@/lib/api';

export function WechatOutputPanels({ draft, onDraftChange }: { draft: string; onDraftChange: (v: string) => void }) {
  const [editDraft, setEditDraft] = useState(false);
  const [editLayout, setEditLayout] = useState(false);
  const [layoutMd, setLayoutMd] = useState<string | null>(null); // null = 跟随 draft 的 L1

  const effectiveLayoutMd = layoutMd ?? extractL1(draft);
  const layoutHtml = useMemo(() => renderWechatHtml(effectiveLayoutMd), [effectiveLayoutMd]);

  return (
    <>
      <OutputCard
        title="原稿（完整）"
        saveContent={draft}
        saveKind="draft"
        toolbar={null}
      >
        <MarkdownEditor value={draft} onChange={onDraftChange} editing={editDraft} onEditingChange={setEditDraft} placeholder="成稿后这里显示完整 markdown" />
      </OutputCard>

      <OutputCard
        title="L2 排版稿（可粘贴公众号）"
        saveContent={wrapWechatDocument(layoutHtml)}
        saveKind="layout"
        toolbar={<CopyButton html={layoutHtml} plain={effectiveLayoutMd} />}
      >
        {editLayout ? (
          <MarkdownEditor value={effectiveLayoutMd} onChange={setLayoutMd} editing onEditingChange={setEditLayout} placeholder="排版稿正文（默认取原稿 L1，可改）" />
        ) : (
          <div className="flex h-full min-h-0 flex-col">
            <div className="flex items-center justify-end border-b border-border px-3 py-1.5">
              <Button type="button" variant="ghost" size="sm" onClick={() => setEditLayout(true)}>编辑正文</Button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto bg-white p-4" dangerouslySetInnerHTML={{ __html: layoutHtml }} />
          </div>
        )}
      </OutputCard>
    </>
  );
}

function OutputCard({ title, saveContent, saveKind, toolbar, children }: {
  title: string; saveContent: string; saveKind: 'draft' | 'layout'; toolbar: ReactNode; children: ReactNode;
}) {
  const [saving, setSaving] = useState(false);
  const [savedPath, setSavedPath] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setSaving(true); setError(null);
    try {
      const r = await postWechatSave(saveContent, saveKind);
      setSavedPath(r.path);
    } catch (e) {
      setError(getApiErrorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="flex min-h-[24rem] flex-col rounded-md border border-border bg-card">
      <header className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
        <h2 className="text-sm font-semibold text-foreground">{title}</h2>
        <div className="flex items-center gap-2">
          {toolbar}
          <Button type="button" variant="accent" size="sm" disabled={!saveContent.trim() || saving} onClick={() => void save()}>
            {saving ? <LoaderCircle className="size-4 animate-spin" /> : savedPath ? <CheckCircle2 className="size-4" /> : <Save className="size-4" />}
            {saving ? '保存中…' : '保存'}
          </Button>
        </div>
      </header>
      {error && <div className="mx-4 mt-3 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</div>}
      {savedPath && <div className="mx-4 mt-3 break-all rounded-md border border-accent/30 bg-accent/5 px-3 py-2 text-xs text-muted-foreground">已保存：{savedPath}</div>}
      <div className="min-h-0 flex-1">{children}</div>
    </section>
  );
}

function CopyButton({ html, plain }: { html: string; plain: string }) {
  const [done, setDone] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timerRef.current) clearTimeout(timerRef.current); }, []);
  async function copy() {
    try {
      if (navigator.clipboard && 'write' in navigator.clipboard && typeof ClipboardItem !== 'undefined') {
        await navigator.clipboard.write([new ClipboardItem({
          'text/html': new Blob([html], { type: 'text/html' }),
          'text/plain': new Blob([plain], { type: 'text/plain' }),
        })]);
      } else {
        await navigator.clipboard.writeText(plain);
      }
      setDone(true);
      timerRef.current = setTimeout(() => setDone(false), 1500);
    } catch {
      /* 复制失败静默：用户可手动选中复制 */
    }
  }
  return (
    <Button type="button" variant="outline" size="sm" onClick={() => void copy()}>
      {done ? <CheckCircle2 className="size-4" /> : <Copy className="size-4" />}{done ? '已复制' : '复制'}
    </Button>
  );
}
