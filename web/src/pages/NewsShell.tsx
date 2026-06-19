// 阶段 8：AI资讯获取页面壳。T8-08 接入筛选与创建 run。
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Newspaper, Settings } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ThemeToggle } from '@/components/ThemeToggle';
import { getNewsConfig, type ApiError } from '@/lib/api';
import { NewsWorkspace } from '@/features/news/NewsWorkspace';
import { NewsSettingsDialog } from '@/features/news/NewsSettingsDialog';
import { useNewsRun } from '@/features/news/useNewsRun';
import type { NewsConfig } from '@/features/news/newsTypes';

export function NewsShell() {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [config, setConfig] = useState<NewsConfig | null>(null);
  const [configLoading, setConfigLoading] = useState(true);
  const [configError, setConfigError] = useState<string | null>(null);
  const newsRun = useNewsRun();

  useEffect(() => {
    let alive = true;
    getNewsConfig()
      .then((cfg) => alive && setConfig(cfg))
      .catch((e) => alive && setConfigError((e as ApiError).message))
      .finally(() => alive && setConfigLoading(false));
    return () => {
      alive = false;
    };
  }, []);

  async function refreshConfig() {
    setConfigLoading(true);
    setConfigError(null);
    try {
      setConfig(await getNewsConfig());
    } catch (e) {
      setConfigError((e as ApiError).message);
    } finally {
      setConfigLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex items-center gap-3 border-b border-border bg-card/60 px-4 py-3 backdrop-blur sm:px-6">
        <Button asChild variant="ghost" size="icon" className="rounded-md" title="返回封面">
          <Link to="/" aria-label="返回封面">
            <ArrowLeft className="size-4" />
          </Link>
        </Button>

        <div className="flex min-w-0 items-center gap-2">
          <Newspaper className="size-5 shrink-0 text-accent" />
          <h1 className="truncate font-serif text-lg font-semibold text-foreground">AI资讯获取</h1>
        </div>

        <div className="ml-auto flex items-center gap-1">
          <ThemeToggle />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="rounded-md"
            title="设置"
            aria-label="设置"
            onClick={() => setSettingsOpen(true)}
          >
            <Settings className="size-4" />
          </Button>
        </div>
      </header>

      <NewsWorkspace
        config={config}
        configLoading={configLoading}
        configError={configError}
        run={newsRun.current}
        creating={newsRun.creating}
        polling={newsRun.polling}
        runError={newsRun.error}
        preview={newsRun.preview}
        previewLoading={newsRun.previewLoading}
        previewError={newsRun.previewError}
        saveResult={newsRun.saveResult}
        saving={newsRun.saving}
        saveError={newsRun.saveError}
        selectedDomain={newsRun.selectedDomain}
        selectedLanguage={newsRun.selectedLanguage}
        onCreateRun={(request) => void newsRun.createRun(request)}
        onCancelRun={() => void newsRun.cancelCurrentRun()}
        onPreviewDomainChange={newsRun.selectPreviewDomain}
        onPreviewLanguageChange={newsRun.selectPreviewLanguage}
        onSavePreview={() => void newsRun.saveCurrentPreview()}
      />
      <NewsSettingsDialog open={settingsOpen} onClose={() => setSettingsOpen(false)} onSaved={() => void refreshConfig()} />
    </div>
  );
}
