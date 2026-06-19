// 深/浅主题（#新增-2）：全站组件用语义 token，切换只需在 <html> 上加/去 .dark，CSS 变量自动换肤。
import { useSyncExternalStore } from 'react';

export type Theme = 'light' | 'dark';

const STORAGE_KEY = 'aida.theme';
const listeners = new Set<() => void>();
let current: Theme = 'light';

function systemTheme(): Theme {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function storedTheme(): Theme {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    if (value === 'light' || value === 'dark') return value;
  } catch {
    // ignore storage failures
  }
  return systemTheme(); // 首次跟随系统，不强制默认深色
}

function applyTheme(theme: Theme): void {
  const root = document.documentElement;
  root.classList.toggle('dark', theme === 'dark');
  root.style.colorScheme = theme;
}

/** 在 main.tsx 渲染前调用，避免首屏闪烁（FOUC）。 */
export function initTheme(): void {
  current = storedTheme();
  applyTheme(current);
}

export function setTheme(theme: Theme): void {
  current = theme;
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // ignore storage failures; in-memory state still updates the UI
  }
  applyTheme(theme);
  listeners.forEach((listener) => listener());
}

export function toggleTheme(): void {
  setTheme(current === 'dark' ? 'light' : 'dark');
}

export function useTheme(): { theme: Theme; toggle: () => void } {
  const theme = useSyncExternalStore<Theme>(
    (callback) => {
      listeners.add(callback);
      return () => listeners.delete(callback);
    },
    () => current,
    () => 'light',
  );
  return { theme, toggle: toggleTheme };
}
