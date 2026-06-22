import { useRef, useState, type ChangeEvent } from 'react';
import { Upload, ListChecks, Sparkles, LoaderCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { MarkdownEditor } from '@/components/markdown/MarkdownEditor';
import { useWechatGenerate } from './useWechatGenerate';
import { WechatOutputPanels } from './WechatOutputPanels';

export function WechatWorkspace() {
  const gen = useWechatGenerate();
  const [editSource, setEditSource] = useState(true);
  const [editTopics, setEditTopics] = useState(true);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      gen.setSource(text);
      setEditSource(false); // 读入后默认进视图，可手动切回编辑
      setUploadError(null);
    } catch (err) {
      setUploadError('读取文件失败：' + (err instanceof Error ? err.message : String(err)));
    }
    e.target.value = '';
  }

  const busy = gen.status === 'planning' || gen.status === 'composing';

  return (
    <main className="grid min-h-0 flex-1 gap-4 p-4 sm:p-6 lg:grid-cols-2">
      {/* 资讯区 */}
      <section className="flex min-h-[24rem] flex-col rounded-md border border-border bg-card">
        <header className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
          <h2 className="text-sm font-semibold text-foreground">资讯</h2>
          <div className="flex items-center gap-2">
            <input ref={fileRef} type="file" accept=".md,.markdown,text/markdown" className="hidden" onChange={onFile} />
            <Button type="button" variant="outline" size="sm" onClick={() => fileRef.current?.click()}>
              <Upload className="size-4" />上传 .md
            </Button>
            <Button type="button" variant="accent" size="sm" disabled={!gen.source.trim() || busy} onClick={() => void gen.plan()}>
              {gen.status === 'planning' ? <LoaderCircle className="size-4 animate-spin" /> : <ListChecks className="size-4" />}
              ① 生成选题
            </Button>
          </div>
        </header>
        {uploadError && <div className="mx-4 mt-3 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{uploadError}</div>}
        <div className="min-h-0 flex-1">
          <MarkdownEditor value={gen.source} onChange={gen.setSource} editing={editSource} onEditingChange={setEditSource} placeholder="上传或粘贴资讯 md（卡片 + > [!quote]- 原文 折叠块）" />
        </div>
      </section>

      {/* 选题区 */}
      <section className="flex min-h-[24rem] flex-col rounded-md border border-border bg-card">
        <header className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
          <h2 className="text-sm font-semibold text-foreground">选题方案（确认后成稿）</h2>
          <Button type="button" variant="accent" size="sm" disabled={!gen.topics.trim() || busy} onClick={() => void gen.compose()}>
            {gen.status === 'composing' ? <LoaderCircle className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
            ② 确认并成稿
          </Button>
        </header>
        {gen.error && <div className="mx-4 mt-3 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{gen.error}</div>}
        <div className="min-h-0 flex-1">
          <MarkdownEditor value={gen.topics} onChange={gen.setTopics} editing={editTopics} onEditingChange={setEditTopics} placeholder="点「① 生成选题」后这里显示选题方案，可编辑确认" />
        </div>
      </section>

      {gen.status === 'composed' && (
        <WechatOutputPanels draft={gen.draft} onDraftChange={gen.setDraft} />
      )}
    </main>
  );
}
