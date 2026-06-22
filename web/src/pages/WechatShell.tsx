import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, PenLine, Settings } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ThemeToggle } from '@/components/ThemeToggle';
import { WechatSettingsDialog } from '@/features/wechat/WechatSettingsDialog';
import { WechatWorkspace } from '@/features/wechat/WechatWorkspace';

export function WechatShell() {
  const [settingsOpen, setSettingsOpen] = useState(false);
  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex items-center gap-3 border-b border-border bg-card/60 px-4 py-3 backdrop-blur sm:px-6">
        <Button asChild variant="ghost" size="icon" className="rounded-md" title="返回封面">
          <Link to="/" aria-label="返回封面"><ArrowLeft className="size-4" /></Link>
        </Button>
        <div className="flex min-w-0 items-center gap-2">
          <PenLine className="size-5 shrink-0 text-accent" />
          <h1 className="truncate font-serif text-lg font-semibold text-foreground">AI推文制作</h1>
        </div>
        <div className="ml-auto flex items-center gap-1">
          <ThemeToggle />
          <Button type="button" variant="ghost" size="icon" className="rounded-md" title="设置" aria-label="设置" onClick={() => setSettingsOpen(true)}>
            <Settings className="size-4" />
          </Button>
        </div>
      </header>
      <WechatWorkspace />
      <WechatSettingsDialog open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
}
