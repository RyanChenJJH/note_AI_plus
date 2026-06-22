import { useState } from 'react';
import { postWechatGenerate, postWechatPlan } from './wechatApi';
import { getApiErrorMessage } from '@/lib/api';

type Status = 'idle' | 'planning' | 'planned' | 'composing' | 'composed';

export function useWechatGenerate() {
  const [source, setSource] = useState('');
  const [topics, setTopics] = useState('');
  const [draft, setDraft] = useState('');
  const [status, setStatus] = useState<Status>('idle');
  const [error, setError] = useState<string | null>(null);

  async function plan() {
    if (!source.trim() || status === 'planning' || status === 'composing') return;
    setError(null);
    setStatus('planning');
    try {
      const r = await postWechatPlan(source);
      setTopics(r.topics);
      setStatus('planned');
    } catch (e) {
      setError(getApiErrorMessage(e));
      setStatus('idle');
    }
  }

  async function compose() {
    if (!source.trim() || !topics.trim() || status === 'composing') return;
    setError(null);
    setStatus('composing');
    try {
      const r = await postWechatGenerate(source, topics);
      setDraft(r.draft);
      setStatus('composed');
    } catch (e) {
      setError(getApiErrorMessage(e));
      setStatus('planned');
    }
  }

  function reset() {
    setTopics(''); setDraft(''); setStatus('idle'); setError(null);
  }

  return { source, setSource, topics, setTopics, draft, setDraft, status, error, plan, compose, reset };
}
