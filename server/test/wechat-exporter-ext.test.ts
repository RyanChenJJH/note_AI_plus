import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, basename } from 'node:path';
import { writeExport } from '../src/exporter.ts';

test('writeExport：默认仍写 .md（回归）', () => {
  const dir = mkdtempSync(join(tmpdir(), 'wx-exp-'));
  try {
    const p = writeExport('x', dir, '202606220930_推文原版稿');
    assert.equal(basename(p), '202606220930_推文原版稿.md');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('writeExport：ext=.html 写 .html 且同名去重', () => {
  const dir = mkdtempSync(join(tmpdir(), 'wx-exp-'));
  try {
    const a = writeExport('x', dir, '202606220930_推文排版稿', '.html');
    const b = writeExport('y', dir, '202606220930_推文排版稿', '.html');
    assert.equal(basename(a), '202606220930_推文排版稿.html');
    assert.equal(basename(b), '202606220930_推文排版稿 (2).html');
    assert.equal(readdirSync(dir).length, 2);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
