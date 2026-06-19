import type { NewsDomainId, NewsRssCatalogSource, NewsRssSourceNature } from './newsTypes';

export interface CustomRssSourceInput {
  via: 'direct' | 'rsshub';
  sourceNature: NewsRssSourceNature;
  name: string;
  url: string;
  rsshubPath: string;
  description: string;
  domains: NewsDomainId[];
}

export function createCustomRssSource(input: CustomRssSourceInput, id: string): NewsRssCatalogSource {
  const base = {
    kind: 'rss' as const,
    id,
    name: input.name.trim(),
    description: input.description.trim() || '自定义源',
    domains: [...input.domains],
    custom: true,
    sourceNature: input.sourceNature,
  };
  return input.via === 'direct'
    ? { ...base, via: 'direct', url: input.url.trim() }
    : { ...base, via: 'rsshub', rsshubPath: normalizeRsshubPath(input.rsshubPath) };
}

export function normalizeRsshubPath(path: string): string {
  const trimmed = path.trim();
  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
}
