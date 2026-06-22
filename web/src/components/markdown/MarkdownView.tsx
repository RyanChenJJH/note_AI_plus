import Markdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeRaw from 'rehype-raw';
import rehypeSanitize from 'rehype-sanitize';
import { newsMarkdownSchema } from '@/lib/markdown/newsMarkdownSchema';
import { remarkCallout } from '@/lib/markdown/remarkCallout';

function omitNode<T extends { node?: unknown }>(props: T): Omit<T, 'node'> {
  const { node, ...rest } = props;
  void node;
  return rest;
}

export const markdownComponents: Components = {
  h1: (p) => <h1 {...omitNode(p)} className="scroll-mt-16 font-serif text-2xl font-semibold leading-tight text-foreground" />,
  h2: (p) => <h2 {...omitNode(p)} className="scroll-mt-16 pt-2 font-serif text-xl font-semibold leading-tight text-foreground" />,
  h3: (p) => <h3 {...omitNode(p)} className="scroll-mt-16 pt-1 text-base font-semibold text-foreground" />,
  h4: (p) => <h4 {...omitNode(p)} className="scroll-mt-16 pt-1 text-sm font-semibold text-foreground" />,
  p: (p) => <p {...omitNode(p)} className="text-sm leading-7 text-foreground" />,
  a: (p) => <a {...omitNode(p)} target="_blank" rel="noopener noreferrer" className="font-medium text-accent underline-offset-4 hover:underline" />,
  strong: (p) => <strong {...omitNode(p)} className="font-semibold text-foreground" />,
  ul: (p) => <ul {...omitNode(p)} className="list-disc space-y-1 pl-5 text-sm leading-7 text-foreground" />,
  ol: (p) => <ol {...omitNode(p)} className="list-decimal space-y-1 pl-5 text-sm leading-7 text-foreground" />,
  li: (p) => <li {...omitNode(p)} className="marker:text-muted-foreground" />,
  blockquote: (p) => <blockquote {...omitNode(p)} className="border-l-2 border-accent/40 bg-muted/40 px-3 py-2 text-sm text-muted-foreground" />,
  code: (p) => <code {...omitNode(p)} className="rounded bg-muted px-1 py-0.5 font-mono text-xs" />,
  pre: (p) => <pre {...omitNode(p)} className="overflow-x-auto rounded-md bg-muted px-3 py-3 font-mono text-xs leading-6 text-foreground" />,
  hr: (p) => <hr {...omitNode(p)} className="border-border" />,
  details: (p) => <details {...omitNode(p)} className="my-2 rounded-md border border-border bg-muted/20 px-3 py-2 text-sm leading-7 text-foreground" />,
  summary: (p) => <summary {...omitNode(p)} className="cursor-pointer select-none font-semibold text-foreground" />,
};

/** 共享 Markdown 渲染（callout 折叠 + sanitize），供资讯/原稿/排版稿预览复用。 */
export function MarkdownView({ markdown, className }: { markdown: string; className?: string }) {
  return (
    <div className={className ?? 'space-y-3 break-words'}>
      <Markdown
        remarkPlugins={[remarkGfm, remarkCallout]}
        rehypePlugins={[rehypeRaw, [rehypeSanitize, newsMarkdownSchema]]}
        components={markdownComponents}
      >
        {markdown}
      </Markdown>
    </div>
  );
}
