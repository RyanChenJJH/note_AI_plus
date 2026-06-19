import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defaultNewsConfig } from '../src/news/config.ts';
import { ensureRsshubUp, runNeedsRsshub } from '../src/news/rsshub.ts';

function tmp(): string {
  return mkdtempSync(join(tmpdir(), 'aida-rsshub-'));
}

test('ensureRsshubUp: returns ok without starting when already healthy', async () => {
  const cfg = defaultNewsConfig();
  let startCalls = 0;
  const result = await ensureRsshubUp(cfg, {
    healthCheck: async () => true,
    startContainer: async () => ((startCalls += 1), { ok: true, message: 'x' }),
  });
  assert.equal(result.ok, true);
  assert.equal(result.started, false);
  assert.equal(startCalls, 0);
});

test('ensureRsshubUp: does not start container when autoStart is off', async () => {
  const cfg = defaultNewsConfig();
  cfg.rsshub.autoStart = false;
  let startCalls = 0;
  const result = await ensureRsshubUp(cfg, {
    healthCheck: async () => false,
    startContainer: async () => ((startCalls += 1), { ok: true, message: 'x' }),
  });
  assert.equal(result.ok, false);
  assert.equal(startCalls, 0);
  assert.match(result.message, /未开启自动启动/);
});

test('ensureRsshubUp: starts container then becomes ready', async () => {
  const work = tmp();
  try {
    const cfg = defaultNewsConfig();
    cfg.rsshub.projectPath = work; // 必须存在
    let health = false;
    let startCalls = 0;
    const result = await ensureRsshubUp(cfg, {
      healthCheck: async () => health,
      startContainer: async () => {
        startCalls += 1;
        health = true; // 启动后健康
        return { ok: true, message: 'started' };
      },
      readyTimeoutMs: 500,
      pollIntervalMs: 10,
    });
    assert.equal(startCalls, 1);
    assert.equal(result.ok, true);
    assert.equal(result.started, true);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});

test('ensureRsshubUp: reports failure when container start fails', async () => {
  const work = tmp();
  try {
    const cfg = defaultNewsConfig();
    cfg.rsshub.projectPath = work;
    const result = await ensureRsshubUp(cfg, {
      healthCheck: async () => false,
      startContainer: async () => ({ ok: false, message: 'docker missing' }),
    });
    assert.equal(result.ok, false);
    assert.match(result.message, /docker missing/);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});

test('ensureRsshubUp: invalid project path fails fast', async () => {
  const cfg = defaultNewsConfig();
  cfg.rsshub.projectPath = join(tmpdir(), 'definitely-not-here-xyz');
  const result = await ensureRsshubUp(cfg, { healthCheck: async () => false, startContainer: async () => ({ ok: true, message: 'x' }) });
  assert.equal(result.ok, false);
  assert.match(result.message, /项目路径无效/);
});

test('runNeedsRsshub: true only when a selected domain has an rsshub source', () => {
  const cfg = defaultNewsConfig();
  cfg.selection.ai = ['R01']; // direct
  assert.equal(runNeedsRsshub(cfg, ['ai']), false);
  cfg.selection.ai = ['R01', 'R08']; // R08 rsshub
  assert.equal(runNeedsRsshub(cfg, ['ai']), true);
});
