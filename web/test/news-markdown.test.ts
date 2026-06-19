import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseNewsMarkdown, tokenizeMarkdownInline } from '../src/features/news/newsMarkdown.ts';

test('parseNewsMarkdown: headings use pending Horizon anchors', () => {
  const blocks = parseNewsMarkdown('<a id="item-1"></a>\n## **Alpha** [link](https://example.com)\n\nbody');

  assert.deepEqual(blocks.slice(0, 2), [
    { type: 'heading', level: 2, text: 'Alpha link', line: 2, anchor: 'item-1' },
    { type: 'paragraph', text: 'body', line: 4 },
  ]);
});

test('parseNewsMarkdown: groups lists and fenced code blocks', () => {
  const blocks = parseNewsMarkdown('- one\n- `two`\n\n```ts\nconst x = 1;\n```');

  assert.deepEqual(blocks, [
    { type: 'list', ordered: false, items: ['one', 'two'], line: 1 },
    { type: 'code', language: 'ts', code: 'const x = 1;', line: 4 },
  ]);
});

test('tokenizeMarkdownInline: supports links and code spans without HTML', () => {
  assert.deepEqual(tokenizeMarkdownInline('Read [docs](https://example.com) and `run`.'), [
    { type: 'text', text: 'Read ' },
    { type: 'link', text: 'docs', href: 'https://example.com' },
    { type: 'text', text: ' and ' },
    { type: 'code', text: 'run' },
    { type: 'text', text: '.' },
  ]);
});
