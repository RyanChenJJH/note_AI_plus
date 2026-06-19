import { NewsMarkdownPreview } from './NewsMarkdownPreview';
import { NewsRunProgress } from './NewsRunProgress';
import { NewsToolbar } from './NewsToolbar';
import type {
  NewsConfig,
  NewsDomainId,
  NewsLanguage,
  NewsPreviewResult,
  NewsRunRequest,
  NewsRunState,
  NewsSaveResult,
} from './newsTypes';

export function NewsWorkspace({
  config,
  configLoading,
  configError,
  run,
  creating,
  polling,
  runError,
  preview,
  previewLoading,
  previewError,
  saveResult,
  saving,
  saveError,
  selectedDomain,
  selectedLanguage,
  onCreateRun,
  onCancelRun,
  onPreviewDomainChange,
  onPreviewLanguageChange,
  onSavePreview,
}: {
  config: NewsConfig | null;
  configLoading: boolean;
  configError: string | null;
  run: NewsRunState | null;
  creating: boolean;
  polling: boolean;
  runError: string | null;
  preview: NewsPreviewResult | null;
  previewLoading: boolean;
  previewError: string | null;
  saveResult: NewsSaveResult | null;
  saving: boolean;
  saveError: string | null;
  selectedDomain: NewsDomainId | null;
  selectedLanguage: NewsLanguage | null;
  onCreateRun: (request: NewsRunRequest) => void;
  onCancelRun: () => void;
  onPreviewDomainChange: (domain: NewsDomainId) => void;
  onPreviewLanguageChange: (language: NewsLanguage) => void;
  onSavePreview: () => void;
}) {
  return (
    <main className="grid min-h-0 flex-1 gap-0 lg:grid-cols-[20rem_minmax(0,1fr)]">
      <aside className="border-b border-border bg-card/40 p-4 lg:border-r lg:border-b-0">
        <NewsToolbar
          config={config}
          loading={configLoading}
          error={configError}
          creating={creating}
          currentRun={run}
          onCreate={onCreateRun}
          onCancel={onCancelRun}
        />
        {runError && <p className="mt-4 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{runError}</p>}
      </aside>

      <section className="grid min-h-0 flex-1 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-h-0 p-4 sm:p-6">
          <NewsMarkdownPreview
            run={run}
            preview={preview}
            loading={previewLoading}
            error={previewError}
            saveResult={saveResult}
            saving={saving}
            saveError={saveError}
            selectedDomain={selectedDomain}
            selectedLanguage={selectedLanguage}
            onDomainChange={onPreviewDomainChange}
            onLanguageChange={onPreviewLanguageChange}
            onSave={onSavePreview}
          />
        </div>

        <aside className="min-h-0 border-t border-border bg-card/30 p-4 lg:border-t-0 lg:border-l">
          <NewsRunProgress run={run} polling={polling} />
        </aside>
      </section>
    </main>
  );
}
