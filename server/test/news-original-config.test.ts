import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultNewsConfig, mergeNewsConfig } from '../src/news/config.ts';

test('defaultNewsConfig: originalText has documented阶段12 defaults', () => {
  const cfg = defaultNewsConfig();
  assert.deepEqual(cfg.originalText, {
    enabled: true,
    concurrency: 3,
    timeoutMs: 12000,
    maxChars: 0,
    minChars: 200,
  });
});

test('mergeNewsConfig: backfills originalText defaults when incoming config lacks it (old config)', () => {
  const base = defaultNewsConfig();
  const merged = mergeNewsConfig(base, { version: 3 });
  assert.deepEqual(merged.originalText, base.originalText);
});

test('mergeNewsConfig: applies partial originalText override (enabled only)', () => {
  const base = defaultNewsConfig();
  const merged = mergeNewsConfig(base, { originalText: { enabled: false } });
  assert.equal(merged.originalText.enabled, false);
  assert.equal(merged.originalText.concurrency, 3);
  assert.equal(merged.originalText.maxChars, 0);
});

test('mergeNewsConfig: coerces invalid originalText values to safe bounds', () => {
  const base = defaultNewsConfig();
  const merged = mergeNewsConfig(base, {
    originalText: { concurrency: 0, timeoutMs: 10, maxChars: -5, minChars: -1 },
  });
  assert.equal(merged.originalText.concurrency, 1); // >= 1
  assert.equal(merged.originalText.timeoutMs, 1000); // clamped to >= 1000ms
  assert.equal(merged.originalText.maxChars, 0); // >= 0 (0 = 不截断)
  assert.equal(merged.originalText.minChars, 0); // >= 0
});

test('mergeNewsConfig: maxChars accepts positive truncation value', () => {
  const base = defaultNewsConfig();
  const merged = mergeNewsConfig(base, { originalText: { maxChars: 8000 } });
  assert.equal(merged.originalText.maxChars, 8000);
});
