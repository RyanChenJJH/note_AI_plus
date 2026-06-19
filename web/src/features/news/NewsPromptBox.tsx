import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { postNewsPlan, type ApiError } from '@/lib/api';
import type { NewsRunRequest } from './newsTypes';

export function NewsPromptBox({
  disabled = false,
  onPlan,
}: {
  disabled?: boolean;
  onPlan: (request: NewsRunRequest) => void;
}) {
  const [prompt, setPrompt] = useState('');
  const [planning, setPlanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [applied, setApplied] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = prompt.trim();
    if (!text || planning || disabled) return;

    setPlanning(true);
    setError(null);
    setApplied(false);
    try {
      const request = await postNewsPlan(text);
      onPlan(request);
      setApplied(true);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setPlanning(false);
    }
  }

  return (
    <form className="space-y-2 rounded-md border border-border bg-card/70 p-3" onSubmit={handleSubmit}>
      <div className="flex items-center justify-between gap-3">
        <label htmlFor="news-plan-prompt" className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
          <Sparkles className="size-3.5" />
          自然语言筛选
        </label>
        {applied && <span className="text-xs text-accent">已回填</span>}
      </div>
      <textarea
        id="news-plan-prompt"
        className="min-h-24 w-full resize-y rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
        value={prompt}
        placeholder="近 48 小时 AI 和政策，中文，只看重要"
        disabled={disabled || planning}
        onChange={(event) => {
          setPrompt(event.target.value);
          setApplied(false);
        }}
      />
      <Button type="submit" variant="outline" size="sm" className="w-full" disabled={!prompt.trim() || planning || disabled}>
        <Sparkles className="size-4" />
        {planning ? '解析中' : '解析'}
      </Button>
      {error && <p className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">{error}</p>}
    </form>
  );
}

function apiErrorMessage(err: unknown): string {
  const maybe = err as Partial<ApiError>;
  return typeof maybe.message === 'string' && maybe.message ? maybe.message : '解析失败，请稍后重试';
}
