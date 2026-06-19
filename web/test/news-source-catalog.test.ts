import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildNewsSourceGroups } from '../src/features/news/newsSourceCatalogGroups.ts';
import type { NewsCatalogSource } from '../src/features/news/newsTypes.ts';

const catalog: NewsCatalogSource[] = [
  {
    kind: 'rss',
    id: 'R1',
    name: 'Official Direct',
    description: 'official direct feed',
    domains: ['ai'],
    via: 'direct',
    sourceNature: 'official',
    url: 'https://example.com/official.xml',
  },
  {
    kind: 'rss',
    id: 'R2',
    name: 'Third Direct',
    description: 'third-party direct feed',
    domains: ['ai'],
    via: 'direct',
    sourceNature: 'third_party',
    url: 'https://example.com/third.xml',
  },
  {
    kind: 'rss',
    id: 'R3',
    name: 'Official Hub',
    description: 'official hub feed',
    domains: ['ai'],
    via: 'rsshub',
    sourceNature: 'official',
    rsshubPath: '/official',
  },
  {
    kind: 'rss',
    id: 'R4',
    name: 'Third Hub',
    description: 'third-party hub feed',
    domains: ['ai'],
    via: 'rsshub',
    sourceNature: 'third_party',
    rsshubPath: '/third',
  },
  {
    kind: 'twitter',
    id: 'T1',
    name: 'OpenAI',
    description: 'official account',
    domains: ['ai'],
    username: 'OpenAI',
  },
  {
    kind: 'telegram',
    id: 'TG1',
    name: 'Channel',
    description: 'telegram channel',
    domains: ['ai'],
    channel: 'ainews',
    fetchLimit: 20,
  },
];

test('buildNewsSourceGroups: splits only direct RSS and RSSHub into official/third-party subgroups', () => {
  const groups = buildNewsSourceGroups(catalog, 'ai', ['R1', 'R3', 'T1']);

  const direct = groups.find((group) => group.key === 'rss-direct');
  assert.ok(direct);
  assert.equal(direct.checkedCount, 1);
  assert.equal(direct.totalCount, 2);
  assert.deepEqual(
    direct.subgroups?.map((group) => [group.key, group.label, group.checkedCount, group.totalCount, group.items.map((source) => source.id)]),
    [
      ['official', '官方资讯来源', 1, 1, ['R1']],
      ['third_party', '第三方资讯来源', 0, 1, ['R2']],
    ],
  );

  const rsshub = groups.find((group) => group.key === 'rss-hub');
  assert.ok(rsshub);
  assert.deepEqual(
    rsshub.subgroups?.map((group) => [group.key, group.label, group.checkedCount, group.totalCount, group.items.map((source) => source.id)]),
    [
      ['official', '官方资讯来源', 1, 1, ['R3']],
      ['third_party', '第三方资讯来源', 0, 1, ['R4']],
    ],
  );

  const twitter = groups.find((group) => group.key === 'twitter');
  assert.ok(twitter);
  assert.equal(twitter.subgroups, undefined);
  assert.deepEqual(twitter.items.map((source) => source.id), ['T1']);

  const telegram = groups.find((group) => group.key === 'telegram');
  assert.ok(telegram);
  assert.equal(telegram.subgroups, undefined);
  assert.deepEqual(telegram.items.map((source) => source.id), ['TG1']);
});
