import type { NewsCatalogSource, NewsDomainId, NewsRssSourceNature } from './newsTypes';

interface GroupDefinition {
  key: string;
  label: string;
  match: (source: NewsCatalogSource) => boolean;
}

export interface NewsSourceSubgroup {
  key: NewsRssSourceNature;
  label: string;
  items: NewsCatalogSource[];
  checkedCount: number;
  totalCount: number;
}

export interface NewsSourceGroup {
  key: string;
  label: string;
  items: NewsCatalogSource[];
  checkedCount: number;
  totalCount: number;
  subgroups?: NewsSourceSubgroup[];
}

const GROUPS: GroupDefinition[] = [
  { key: 'rss-direct', label: '直接 RSS', match: (source) => source.kind === 'rss' && source.via === 'direct' },
  { key: 'rss-hub', label: 'RSSHub', match: (source) => source.kind === 'rss' && source.via === 'rsshub' },
  { key: 'community', label: 'Reddit / Hacker News', match: (source) => source.kind === 'reddit_sub' || source.kind === 'reddit_user' || source.kind === 'hackernews' },
  { key: 'oss', label: 'GitHub 热门 · OSS Insight', match: (source) => source.kind === 'ossinsight' },
  { key: 'gh-user', label: 'GitHub 人物动态', match: (source) => source.kind === 'github_user' || source.kind === 'github_repo' },
  { key: 'twitter', label: 'Twitter / X 人物', match: (source) => source.kind === 'twitter' },
  { key: 'telegram', label: 'Telegram 频道', match: (source) => source.kind === 'telegram' },
];

const RSS_SUBGROUPS: { key: NewsRssSourceNature; label: string }[] = [
  { key: 'official', label: '官方资讯来源' },
  { key: 'third_party', label: '第三方资讯来源' },
];

export function buildNewsSourceGroups(catalog: NewsCatalogSource[], domain: NewsDomainId, selectedIds: string[]): NewsSourceGroup[] {
  const selected = new Set(selectedIds);
  const inDomain = catalog.filter((source) => source.domains.includes(domain));

  return GROUPS.flatMap((group) => {
    const items = inDomain.filter(group.match);
    if (items.length === 0) return [];
    const checkedCount = countChecked(items, selected);
    const base = {
      key: group.key,
      label: group.label,
      items,
      checkedCount,
      totalCount: items.length,
    };
    if (group.key !== 'rss-direct' && group.key !== 'rss-hub') return [base];

    return [
      {
        ...base,
        subgroups: RSS_SUBGROUPS.flatMap((subgroup) => {
          const subgroupItems = items.filter((source) => source.kind === 'rss' && source.sourceNature === subgroup.key);
          if (subgroupItems.length === 0) return [];
          return [
            {
              ...subgroup,
              items: subgroupItems,
              checkedCount: countChecked(subgroupItems, selected),
              totalCount: subgroupItems.length,
            },
          ];
        }),
      },
    ];
  });
}

function countChecked(items: NewsCatalogSource[], selected: Set<string>): number {
  return items.filter((source) => selected.has(source.id)).length;
}
