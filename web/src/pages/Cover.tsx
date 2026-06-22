// 封面页（docs/04 §4 + 阶段 8 T8-06）：雾白底居中、呼吸光晕、双入口。
// 点击入口：先淡出当前页（crossfade ≤300ms）再跳目标路径；reduced-motion 直接跳。
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Archive, ArrowRight, Newspaper, PenLine } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { GlowOrb } from '@/components/GlowOrb';
import { ThemeToggle } from '@/components/ThemeToggle';
import { useReducedMotion } from '@/hooks/useReducedMotion';

export function Cover() {
  const navigate = useNavigate();
  const reduced = useReducedMotion();
  const [leaving, setLeaving] = useState(false);

  function enter(path: '/app' | '/news' | '/wechat') {
    if (reduced) {
      navigate(path);
      return;
    }
    setLeaving(true);
    window.setTimeout(() => navigate(path), 280); // 与 crossfade 时长一致
  }

  return (
    <main
      className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden px-6 text-center transition-opacity duration-[280ms] ease-out"
      style={{ opacity: leaving ? 0 : 1 }}
    >
      <GlowOrb />

      <ThemeToggle className="absolute right-4 top-4 z-10" />

      <h1 className="font-serif text-[clamp(2rem,6vw,3rem)] font-semibold tracking-tight text-foreground">
        AI 本地工作台
      </h1>
      <p className="mt-4 max-w-md text-base text-muted-foreground sm:text-lg">
        对话沉淀 · 资讯获取 · 推文制作
      </p>

      <div className="mt-10 grid w-full max-w-xl gap-3 sm:grid-cols-3">
        <Button
          variant="accent"
          size="lg"
          onClick={() => enter('/app')}
          className="h-14 justify-between rounded-md px-5 shadow-sm"
        >
          <span className="flex min-w-0 items-center gap-2">
            <Archive className="size-4" />
            <span className="truncate">AI 对话档案</span>
          </span>
          <ArrowRight className="size-4" />
        </Button>
        <Button
          variant="outline"
          size="lg"
          onClick={() => enter('/news')}
          className="h-14 justify-between rounded-md px-5 shadow-sm"
        >
          <span className="flex min-w-0 items-center gap-2">
            <Newspaper className="size-4 text-accent" />
            <span className="truncate">AI资讯获取</span>
          </span>
          <ArrowRight className="size-4 text-muted-foreground" />
        </Button>
        <Button
          variant="outline"
          size="lg"
          onClick={() => enter('/wechat')}
          className="h-14 justify-between rounded-md px-5 shadow-sm"
        >
          <span className="flex min-w-0 items-center gap-2">
            <PenLine className="size-4 text-accent" />
            <span className="truncate">AI推文制作</span>
          </span>
          <ArrowRight className="size-4 text-muted-foreground" />
        </Button>
      </div>
    </main>
  );
}
