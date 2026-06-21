import { CheckCircle2, FileText, LoaderCircle, ListTree, Save } from 'lucide-react';
import Markdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeRaw from 'rehype-raw';
import rehypeSanitize from 'rehype-sanitize';
import { Button } from '@/components/ui/button';
import { Segmented } from '@/components/ui/segmented';
import { cn } from '@/lib/utils';
import { newsMarkdownSchema } from './newsMarkdownSchema';
import { remarkCallout } from './remarkCallout';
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
            <div className="space-y-3 break-words">
              <Markdown
                remarkPlugins={[remarkGfm, remarkCallout]}
                rehypePlugins={[rehypeRaw, [rehypeSanitize, newsMarkdownSchema]]}
                components={markdownComponents}
              >
                {preview.markdown}
              </Markdown>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

/** react-markdown 给每个组件注入 hast `node`，DOM 元素不需要它 → 统一剥离。 */
function omitNode<T extends { node?: unknown }>(props: T): Omit<T, 'node'> {
  const { node, ...rest } = props;
  void node;
  return rest;
}

const markdownComponents: Components = {
  h1: (props) => <h1 {...omitNode(props)} className="scroll-mt-16 font-serif text-2xl font-semibold leading-tight text-foreground" />,
  h2: (props) => <h2 {...omitNode(props)} className="scroll-mt-16 pt-2 font-serif text-xl font-semibold leading-tight text-foreground" />,
  h3: (props) => <h3 {...omitNode(props)} className="scroll-mt-16 pt-1 text-base font-semibold text-foreground" />,
  h4: (props) => <h4 {...omitNode(props)} className="scroll-mt-16 pt-1 text-sm font-semibold text-foreground" />,
  p: (props) => <p {...omitNode(props)} className="text-sm leading-7 text-foreground" />,
  a: (props) => (
    <a {...omitNode(props)} target="_blank" rel="noopener noreferrer" className="font-medium text-accent underline-offset-4 hover:underline" />
  ),
  strong: (props) => <strong {...omitNode(props)} className="font-semibold text-foreground" />,
  ul: (props) => <ul {...omitNode(props)} className="list-disc space-y-1 pl-5 text-sm leading-7 text-foreground" />,
  ol: (props) => <ol {...omitNode(props)} className="list-decimal space-y-1 pl-5 text-sm leading-7 text-foreground" />,
  li: (props) => <li {...omitNode(props)} className="marker:text-muted-foreground" />,
  blockquote: (props) => (
    <blockquote {...omitNode(props)} className="border-l-2 border-accent/40 bg-muted/40 px-3 py-2 text-sm text-muted-foreground" />
  ),
  code: (props) => <code {...omitNode(props)} className="rounded bg-muted px-1 py-0.5 font-mono text-xs" />,
  pre: (props) => <pre {...omitNode(props)} className="overflow-x-auto rounded-md bg-muted px-3 py-3 font-mono text-xs leading-6 text-foreground" />,
  hr: (props) => <hr {...omitNode(props)} className="border-border" />,
  details: (props) => (
    <details {...omitNode(props)} className="my-2 rounded-md border border-border bg-muted/20 px-3 py-2 text-sm leading-7 text-foreground" />
  ),
  summary: (props) => <summary {...omitNode(props)} className="cursor-pointer select-none font-semibold text-foreground" />,
};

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

/** 目录跳转：定位 rehype-raw 渲染出的 <a id="item-N"> 锚点（id 未加前缀，见 newsMarkdownSchema）。 */
function scrollToTocItem(item: NewsMarkdownTocItem) {
  document.getElementById(item.id)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
}
