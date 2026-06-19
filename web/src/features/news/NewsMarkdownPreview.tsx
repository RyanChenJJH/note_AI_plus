import { useMemo } from 'react';
import { CheckCircle2, FileText, LoaderCircle, ListTree, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Segmented } from '@/components/ui/segmented';
import { cn } from '@/lib/utils';
import { parseNewsMarkdown, tokenizeMarkdownInline, type NewsMarkdownBlock } from './newsMarkdown';
import {
  NEWS_DOMAIN_NAMES,
  type NewsDomainId,
  type NewsLanguage,
  type NewsMarkdownTocItem,
  type NewsPreviewResult,
  type NewsRunState,
  type NewsSaveResult,
} from './newsTypes';

export function NewsMarkdownPreview({
  run,
  preview,
  loading,
  error,
  saveResult,
  saving,
  saveError,
  selectedDomain,
  selectedLanguage,
  onDomainChange,
  onLanguageChange,
  onSave,
}: {
  run: NewsRunState | null;
  preview: NewsPreviewResult | null;
  loading: boolean;
  error: string | null;
  saveResult: NewsSaveResult | null;
  saving: boolean;
  saveError: string | null;
  selectedDomain: NewsDomainId | null;
  selectedLanguage: NewsLanguage | null;
  onDomainChange: (domain: NewsDomainId) => void;
  onLanguageChange: (language: NewsLanguage) => void;
  onSave: () => void;
}) {
  const domains = previewDomains(run);
  const languages = previewLanguages(run, selectedDomain);
  const blocks = useMemo(() => (preview ? parseNewsMarkdown(preview.markdown) : []), [preview]);
  const tocByLine = useMemo(() => new Map(preview?.toc.map((item) => [item.line, item]) ?? []), [preview]);

  return (
    <section className="flex h-full min-h-[24rem] flex-col rounded-md border border-border bg-card">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <FileText className="size-4 text-accent" />
            <h2 className="text-sm font-semibold text-foreground">Markdown 预览</h2>
          </div>
          {preview?.summaryPath && (
            <p className="mt-1 truncate text-xs text-muted-foreground" title={preview.summaryPath}>
              {preview.summaryPath}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {domains.length > 1 && selectedDomain && (
            <Segmented
              options={domains.map((domain) => ({ value: domain, label: NEWS_DOMAIN_NAMES[domain] }))}
              value={selectedDomain}
              onChange={onDomainChange}
              ariaLabel="Markdown 预览领域"
            />
          )}
          {languages.length > 1 && selectedLanguage && (
            <Segmented
              options={languages.map((language) => ({ value: language, label: languageLabel(language) }))}
              value={selectedLanguage}
              onChange={onLanguageChange}
              ariaLabel="Markdown 预览语言"
            />
          )}
          <Button
            type="button"
            variant={saveResult ? 'outline' : 'accent'}
            size="sm"
            disabled={!preview || saving || Boolean(saveResult)}
            onClick={onSave}
          >
            {saveResult ? <CheckCircle2 className="size-4" /> : <Save className="size-4" />}
            {saveResult ? '已保存' : saving ? '保存中…' : '保存'}
          </Button>
        </div>
      </header>

      {preview && preview.toc.length > 0 && (
        <nav className="flex shrink-0 gap-2 overflow-x-auto border-b border-border bg-muted/30 px-4 py-2">
          <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-muted-foreground">
            <ListTree className="size-3.5" />
            目录
          </span>
          {preview.toc.map((item) => (
            <button
              key={`${item.id}-${item.line}`}
              type="button"
              className={cn(
                'shrink-0 rounded-md px-2 py-1 text-left text-xs text-muted-foreground hover:bg-card hover:text-foreground',
                item.level === 1 && 'font-semibold',
                item.level === 3 && 'opacity-80',
              )}
              onClick={() => scrollToTocItem(item)}
            >
              {item.title}
            </button>
          ))}
        </nav>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6">
        {loading ? (
          <div className="flex h-full min-h-[18rem] items-center justify-center gap-2 text-sm text-muted-foreground">
            <LoaderCircle className="size-4 animate-spin text-accent" />
            正在读取 Markdown 预览…
          </div>
        ) : error ? (
          <div className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</div>
        ) : !run ? (
          <EmptyPreview text="创建资讯获取任务后，这里会显示整篇 Markdown。" />
        ) : run.status === 'failed' ? (
          <EmptyPreview text="任务失败，暂无 Markdown 可预览。" />
        ) : run.status !== 'succeeded' ? (
          <EmptyPreview text="任务运行完成后会自动读取 Markdown 预览。" />
        ) : !preview ? (
          <EmptyPreview text="暂无可预览的 Markdown summary。" />
        ) : (
          <div className="mx-auto max-w-4xl space-y-4">
            {saveError && <div className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{saveError}</div>}
            {saveResult && <SavedFiles result={saveResult} />}
            <article className="space-y-4">
              {blocks.map((block, index) => (
                <MarkdownBlock key={`${block.type}-${block.line}-${index}`} block={block} tocItem={tocByLine.get(block.line)} />
              ))}
            </article>
          </div>
        )}
      </div>
    </section>
  );
}

function MarkdownBlock({ block, tocItem }: { block: NewsMarkdownBlock; tocItem?: NewsMarkdownTocItem }) {
  if (block.type === 'heading') {
    const id = tocItem ? domId(tocItem.id) : block.anchor ? domId(block.anchor) : undefined;
    const className = headingClassName(block.level);
    if (block.level === 1) return <h1 id={id} className={className}>{block.text}</h1>;
    if (block.level === 2) return <h2 id={id} className={className}>{block.text}</h2>;
    if (block.level === 3) return <h3 id={id} className={className}>{block.text}</h3>;
    return <h4 id={id} className={className}>{block.text}</h4>;
  }

  if (block.type === 'paragraph') {
    return <p className="text-sm leading-7 text-foreground"><InlineText text={block.text} /></p>;
  }

  if (block.type === 'quote') {
    return (
      <blockquote className="border-l-2 border-accent/40 bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
        <InlineText text={block.text} />
      </blockquote>
    );
  }

  if (block.type === 'list') {
    const ListTag = block.ordered ? 'ol' : 'ul';
    return (
      <ListTag className={cn('space-y-1 pl-5 text-sm leading-7 text-foreground', block.ordered ? 'list-decimal' : 'list-disc')}>
        {block.items.map((item, index) => (
          <li key={`${index}-${item}`}><InlineText text={item} /></li>
        ))}
      </ListTag>
    );
  }

  if (block.type === 'code') {
    return (
      <pre className="overflow-x-auto rounded-md bg-muted px-3 py-3 font-mono text-xs leading-6 text-foreground">
        {block.language && <span className="mb-2 block text-muted-foreground">{block.language}</span>}
        <code>{block.code}</code>
      </pre>
    );
  }

  return <hr className="border-border" />;
}

function InlineText({ text }: { text: string }) {
  return (
    <>
      {tokenizeMarkdownInline(text).map((token, index) => {
        if (token.type === 'code') {
          return <code key={index} className="rounded bg-muted px-1 py-0.5 font-mono text-xs">{token.text}</code>;
        }
        if (token.type === 'link') {
          return (
            <a key={index} href={token.href} target="_blank" rel="noreferrer" className="text-accent underline-offset-4 hover:underline">
              {token.text}
            </a>
          );
        }
        return <span key={index}>{token.text}</span>;
      })}
    </>
  );
}

function EmptyPreview({ text }: { text: string }) {
  return (
    <div className="flex h-full min-h-[18rem] items-center justify-center text-center text-sm text-muted-foreground">
      {text}
    </div>
  );
}

function SavedFiles({ result }: { result: NewsSaveResult }) {
  return (
    <div className="rounded-md border border-accent/30 bg-accent/5 px-3 py-3">
      <div className="flex items-center gap-2 text-sm font-medium text-accent">
        <CheckCircle2 className="size-4" />
        已保存 {result.files.length || result.paths.length} 个文件
      </div>
      <div className="mt-2 space-y-1">
        {result.files.length > 0
          ? result.files.map((file, index) => (
              <p key={`${file.path}-${index}`} className="break-all text-xs leading-relaxed text-muted-foreground">
                <span className="font-medium text-foreground">{NEWS_DOMAIN_NAMES[file.domain]}</span>
                <span className="mx-1">·</span>
                {file.path}
              </p>
            ))
          : result.paths.map((path, index) => (
              <p key={`${path}-${index}`} className="break-all text-xs leading-relaxed text-muted-foreground">
                {path}
              </p>
            ))}
      </div>
    </div>
  );
}

function previewDomains(run: NewsRunState | null): NewsDomainId[] {
  if (!run) return [];
  const fromSummaries = [...new Set(run.summaries.map((s) => s.domain))];
  return fromSummaries.length > 0 ? fromSummaries : run.request.domains;
}

function previewLanguages(run: NewsRunState | null, domain: NewsDomainId | null): NewsLanguage[] {
  if (!run) return [];
  if (domain) {
    const inDomain = [...new Set(run.summaries.filter((s) => s.domain === domain).map((s) => s.language))];
    if (inDomain.length > 0) return inDomain;
  }
  return run.summaryLanguages.length > 0 ? run.summaryLanguages : run.request.languages;
}

function languageLabel(language: NewsLanguage): string {
  return language === 'zh' ? '中文' : 'English';
}

function headingClassName(level: number): string {
  if (level === 1) return 'scroll-mt-4 font-serif text-2xl font-semibold leading-tight text-foreground';
  if (level === 2) return 'scroll-mt-4 pt-2 font-serif text-xl font-semibold leading-tight text-foreground';
  if (level === 3) return 'scroll-mt-4 pt-1 text-base font-semibold text-foreground';
  return 'scroll-mt-4 pt-1 text-sm font-semibold text-foreground';
}

function scrollToTocItem(item: NewsMarkdownTocItem) {
  document.getElementById(domId(item.id))?.scrollIntoView({ block: 'start', behavior: 'smooth' });
}

function domId(id: string): string {
  return `news-md-${id}`;
}
