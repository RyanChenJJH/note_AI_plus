// server/test/wechat-routes.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import { createApiServer } from '../src/http/server.ts';

async function withServer(saveDir: string, fn: (base: string) => Promise<void>) {
  const tmp = mkdtempSync(join(tmpdir(), 'wx-routes-'));
  const cfgPath = join(tmp, 'wechat-config.json');
  // 放一个最小 skill（让 plan 跨过 skill 载入、落到无 key 校验）；配置无 key（apiKeyEnv 指向未设变量、apiKey 空）。
  writeFileSync(join(tmp, 'SKILL.md'), '# s\nBODY', 'utf8');
  const cfg = { skillPath: tmp, saveDir, ai: { provider: 'openai-compatible', baseUrl: '', apiKey: '', apiKeyEnv: 'WX_NOPE_KEY', model: 'm', temperature: 0.4, timeoutMs: 120000, maxTokens: 8192 } };
  writeFileSync(cfgPath, JSON.stringify(cfg), 'utf8');
  const server = createApiServer({ wechatConfigPath: cfgPath });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address() as AddressInfo;
  try {
    await fn(`http://127.0.0.1:${port}`);
  } finally {
    server.close();
    rmSync(tmp, { recursive: true, force: true });
  }
}

test('GET /api/wechat/config 返回脱敏配置', async () => {
  await withServer(mkdtempSync(join(tmpdir(), 'wx-out-')), async (base) => {
    const res = await fetch(`${base}/api/wechat/config`);
    assert.equal(res.status, 200);
    const cfg = (await res.json()) as { ai: { provider: string } };
    assert.equal(cfg.ai.provider, 'openai-compatible');
  });
});

test('POST /api/wechat/plan 空 source → 400', async () => {
  await withServer(mkdtempSync(join(tmpdir(), 'wx-out-')), async (base) => {
    const res = await fetch(`${base}/api/wechat/plan`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    assert.equal(res.status, 400);
  });
});

test('POST /api/wechat/plan 有 source 但无 key → 502 且文案含 API Key', async () => {
  await withServer(mkdtempSync(join(tmpdir(), 'wx-out-')), async (base) => {
    const res = await fetch(`${base}/api/wechat/plan`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ source: 'x' }) });
    assert.equal(res.status, 502);
    assert.match(((await res.json()) as { error: string }).error, /API Key/);
  });
});

test('PUT /api/wechat/config round-trips', async () => {
  await withServer(mkdtempSync(join(tmpdir(), 'wx-out-')), async (base) => {
    const putRes = await fetch(`${base}/api/wechat/config`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ saveDir: '/tmp/new-dir', ai: { model: 'test-model-v2' } }),
    });
    assert.equal(putRes.status, 200);
    const putBody = (await putRes.json()) as { ok: boolean };
    assert.equal(putBody.ok, true);

    const getRes = await fetch(`${base}/api/wechat/config`);
    assert.equal(getRes.status, 200);
    const getCfg = (await getRes.json()) as { saveDir: string; ai: { model: string } };
    assert.equal(getCfg.saveDir, '/tmp/new-dir');
    assert.equal(getCfg.ai.model, 'test-model-v2');
  });
});

test('POST /api/wechat/plan oversize → 413', async () => {
  await withServer(mkdtempSync(join(tmpdir(), 'wx-out-')), async (base) => {
    const res = await fetch(`${base}/api/wechat/plan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ source: 'x'.repeat(500001) }),
    });
    assert.equal(res.status, 413);
  });
});

test('POST /api/wechat/save 落盘并返回路径；非法 kind → 400', async () => {
  const out = mkdtempSync(join(tmpdir(), 'wx-out-'));
  await withServer(out, async (base) => {
    const ok = await fetch(`${base}/api/wechat/save`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content: '# hi', kind: 'draft' }) });
    assert.equal(ok.status, 200);
    const { path } = (await ok.json()) as { path: string };
    assert.match(path, /_推文原版稿\.md$/);
    assert.equal(readFileSync(path, 'utf8'), '# hi');
    const bad = await fetch(`${base}/api/wechat/save`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content: 'x', kind: 'nope' }) });
    assert.equal(bad.status, 400);
  });
  rmSync(out, { recursive: true, force: true });
});
