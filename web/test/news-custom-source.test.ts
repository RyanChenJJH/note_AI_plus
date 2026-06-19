import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCustomRssSource } from '../src/features/news/newsCustomSource.ts';

test('createCustomRssSource: preserves selected source nature for direct RSS', () => {
  const source = createCustomRssSource(
    {
      via: 'direct',
      sourceNature: 'official',
      name: 'Official Feed',
      url: 'https://example.com/feed.xml',
      rsshubPath: '',
      description: '',
      domains: ['ai'],
    },
    'custom-1',
  );

  assert.equal(source.id, 'custom-1');
  assert.equal(source.via, 'direct');
  assert.equal(source.sourceNature, 'official');
  assert.equal(source.url, 'https://example.com/feed.xml');
  assert.equal(source.description, '自定义源');
});

test('createCustomRssSource: preserves selected source nature and normalizes RSSHub path', () => {
  const source = createCustomRssSource(
    {
      via: 'rsshub',
      sourceNature: 'third_party',
      name: 'Third Hub',
      url: '',
      rsshubPath: 'wechat/ce/demo',
      description: '公众号桥接源',
      domains: ['ai', 'techdev'],
    },
    'custom-2',
  );

  assert.equal(source.via, 'rsshub');
  assert.equal(source.sourceNature, 'third_party');
  assert.equal(source.rsshubPath, '/wechat/ce/demo');
  assert.deepEqual(source.domains, ['ai', 'techdev']);
});
