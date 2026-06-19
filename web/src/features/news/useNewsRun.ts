import { useEffect, useState } from 'react';
import { getNewsPreview, getNewsRun, getNewsRuns, postNewsCancel, postNewsRun, postNewsSave, type ApiError } from '@/lib/api';
import type { NewsDomainId, NewsLanguage, NewsPreviewResult, NewsRunRequest, NewsRunState, NewsSaveResult } from './newsTypes';

const ACTIVE_RUN_KEY = 'aida.news.activeRunId';

export function useNewsRun() {
  const [activeRunId, setActiveRunId] = useState<string | null>(null);
  const [current, setCurrent] = useState<NewsRunState | null>(null);
  const [preview, setPreview] = useState<NewsPreviewResult | null>(null);
  const [saveResult, setSaveResult] = useState<NewsSaveResult | null>(null);
  const [selectedDomain, setSelectedDomain] = useState<NewsDomainId | null>(null);
  const [selectedLanguage, setSelectedLanguage] = useState<NewsLanguage | null>(null);
  const [creating, setCreating] = useState(false);
  const [polling, setPolling] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    const remembered = window.localStorage.getItem(ACTIVE_RUN_KEY);
    getNewsRuns()
      .then((result) => {
        if (!alive) return;
        if (result.activeRun) {
          setCurrent(result.activeRun);
          setActiveRunId(result.activeRun.runId);
          return;
        }
        if (remembered) {
          const run = result.runs.find((item) => item.runId === remembered);
          if (run) {
            setCurrent(run);
            if (!isTerminal(run.status)) setActiveRunId(run.runId);
            return;
          }
        }
        setCurrent(result.runs[0] ?? null);
      })
      .catch(() => {
        if (remembered) setActiveRunId(remembered);
      });
    return () => {
      alive = false;
    };
  }, []);

  async function createRun(request: NewsRunRequest) {
    setCreating(true);
    setError(null);
    setPreviewError(null);
    setSaveError(null);
    setCurrent(null);
    setPreview(null);
    setSaveResult(null);
    setSelectedDomain(null);
    setSelectedLanguage(null);
    try {
      const created = await postNewsRun(request);
      setActiveRunId(created.runId);
      window.localStorage.setItem(ACTIVE_RUN_KEY, created.runId);
      return created;
    } catch (e) {
      const apiError = e as ApiError;
      const activeRun = activeRunFromError(apiError);
      if (activeRun) {
        setCurrent(activeRun);
        setActiveRunId(activeRun.runId);
        window.localStorage.setItem(ACTIVE_RUN_KEY, activeRun.runId);
      }
      setError(apiError.message);
      return null;
    } finally {
      setCreating(false);
    }
  }

  useEffect(() => {
    if (!activeRunId) return;
    let alive = true;
    let timer: number | undefined;

    const poll = async () => {
      if (!alive) return;
      setPolling(true);
      try {
        const run = await getNewsRun(activeRunId);
        if (!alive) return;
        setCurrent(run);
        setError(null);
        if (!isTerminal(run.status)) timer = window.setTimeout(poll, 1400);
        else window.localStorage.removeItem(ACTIVE_RUN_KEY);
      } catch (e) {
        if (!alive) return;
        setError((e as ApiError).message);
        timer = window.setTimeout(poll, 3000);
      } finally {
        if (alive) setPolling(false);
      }
    };

    timer = window.setTimeout(poll, 0);
    return () => {
      alive = false;
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [activeRunId]);

  const previewDomain = selectedDomain ?? firstPreviewDomain(current);
  const previewLanguage = selectedLanguage ?? firstPreviewLanguage(current, previewDomain);

  useEffect(() => {
    if (!current || current.status !== 'succeeded' || !previewDomain || !previewLanguage) return;
    let alive = true;
    const timer = window.setTimeout(async () => {
      setPreviewLoading(true);
      setPreviewError(null);
      try {
        const nextPreview = await getNewsPreview(current.runId, previewDomain, previewLanguage);
        if (alive) setPreview(nextPreview);
      } catch (e) {
        if (alive) {
          setPreview(null);
          setPreviewError((e as ApiError).message);
        }
      } finally {
        if (alive) setPreviewLoading(false);
      }
    }, 0);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [current, previewDomain, previewLanguage]);

  const selectPreviewDomain = (domain: NewsDomainId) => {
    setSelectedDomain(domain);
    setSelectedLanguage(null); // 切领域后语言回到该领域第一项
    setPreview(null);
    setSaveResult(null);
    setPreviewError(null);
    setSaveError(null);
  };

  const selectPreviewLanguage = (language: NewsLanguage) => {
    setSelectedLanguage(language);
    setPreview(null);
    setSaveResult(null);
    setPreviewError(null);
    setSaveError(null);
  };

  async function saveCurrentPreview() {
    if (!current || !preview) return null;
    setSaving(true);
    setSaveError(null);
    try {
      const saved = await postNewsSave(current.runId, preview.domain, preview.language);
      setSaveResult(saved);
      return saved;
    } catch (e) {
      setSaveError((e as ApiError).message);
      return null;
    } finally {
      setSaving(false);
    }
  }

  async function cancelCurrentRun() {
    if (!current || isTerminal(current.status)) return null;
    setError(null);
    try {
      const cancelled = await postNewsCancel(current.runId);
      setCurrent(cancelled);
      window.localStorage.removeItem(ACTIVE_RUN_KEY);
      return cancelled;
    } catch (e) {
      setError((e as ApiError).message);
      return null;
    }
  }

  return {
    activeRunId,
    current,
    preview,
    saveResult,
    selectedDomain: previewDomain,
    selectedLanguage: previewLanguage,
    creating,
    polling,
    previewLoading,
    saving,
    error,
    previewError,
    saveError,
    createRun,
    cancelCurrentRun,
    selectPreviewDomain,
    selectPreviewLanguage,
    saveCurrentPreview,
  };
}

function isTerminal(status: NewsRunState['status']): boolean {
  return status === 'succeeded' || status === 'failed' || status === 'cancelled';
}

function firstPreviewDomain(run: NewsRunState | null): NewsDomainId | null {
  return run?.summaries[0]?.domain ?? run?.request.domains[0] ?? null;
}

function firstPreviewLanguage(run: NewsRunState | null, domain: NewsDomainId | null): NewsLanguage | null {
  if (!run || !domain) return run?.request.languages[0] ?? null;
  const inDomain = run.summaries.filter((s) => s.domain === domain);
  return inDomain[0]?.language ?? run.request.languages[0] ?? null;
}

function activeRunFromError(error: ApiError): NewsRunState | null {
  const body = error.body;
  if (!body || typeof body !== 'object' || !('activeRun' in body)) return null;
  const activeRun = (body as { activeRun?: unknown }).activeRun;
  if (!activeRun || typeof activeRun !== 'object' || !('runId' in activeRun)) return null;
  return activeRun as NewsRunState;
}
