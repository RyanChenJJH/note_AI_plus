// server/test/wechat-generate.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defaultWechatConfig } from '../src/wechat/config.ts';
import { planTopics, composeDraft } from '../src/wechat/generate.ts';
import type { ChatProvider } from '../src/ai/provider.ts';

function skillIn(base: string): string {
  const root = join(base, 'wechat-news-digest');
  mkdirSync(join(root, 'references'), { recursive: true });
  writeFileSync(join(root, 'SKILL.md'), '# skill\nBODY', 'utf8');
  writeFileSync(join(root, 'references', 'workflow.md'), 'WF', 'utf8');
  return base;
}

function cfgWith(base: string) {
  const c = defaultWechatConfig();
  c.skillPath = base;
  c.ai.apiKeyEnv = 'WX_TEST_KEY';
  c.ai.apiKey = 'k'; // 明文回退，保证有 key
  return c;
}

const echo = (out: string): ChatProvider => ({ async chat() { return out; } });
const boom = (): ChatProvider => ({ async chat() { throw new Error('网络炸了'); } });

test('planTopics：把 skill 作 system、资讯作 user，返回模型文本', async () => {
  const base = skillIn(mkdtempSync(join(tmpdir(), 'wx-gen-')));
  try {
    let captured: { role: string; content: string }[] = [];
    const spy: ChatProvider = { async chat(msgs) { captured = msgs; return '选题方案文本'; } };
    const r = await planTopics({ source: '资讯卡片MD' }, cfgWith(base), spy);
    assert.deepEqual(r, { topics: '选题方案文本' });
    assert.equal(captured[0].role, 'system');
    assert.match(captured[0].content, /BODY/);     // skill 正文在 system
    assert.match(captured[1].content, /资讯卡片MD/); // 资讯在 user
    assert.match(captured[1].content, /选题/);       // 任务指示
  } finally { rmSync(base, { recursive: true, force: true }); }
});

test('composeDraft：user 含 L1 契约 + 已确认选题 + 资讯，返回 draft', async () => {
  const base = skillIn(mkdtempSync(join(tmpdir(), 'wx-gen-')));
  try {
    let userMsg = '';
    const spy: ChatProvider = { async chat(msgs) { userMsg = msgs[1].content; return '<<<L1>>>正文<<<END L1>>>\n其余'; } };
    const r = await composeDraft({ source: 'SRC', topics: 'PICK' }, cfgWith(base), spy);
    assert.equal('draft' in r && r.draft.includes('正文'), true);
    assert.match(userMsg, /<<<L1>>>/);
    assert.match(userMsg, /<<<END L1>>>/);
    assert.match(userMsg, /PICK/);
    assert.match(userMsg, /SRC/);
  } finally { rmSync(base, { recursive: true, force: true }); }
});

test('无 key（需要 key 的 provider）→ 明确 error，不调用模型', async () => {
  const base = skillIn(mkdtempSync(join(tmpdir(), 'wx-gen-')));
  try {
    const c = cfgWith(base);
    c.ai.apiKey = ''; // 同时无环境变量 WX_TEST_KEY
    const r = await planTopics({ source: 'x' }, c, echo('不该被调用'));
    assert.equal('error' in r, true);
    assert.match((r as { error: string }).error, /API Key/);
  } finally { rmSync(base, { recursive: true, force: true }); }
});

test('provider 抛错 → error 文案', async () => {
  const base = skillIn(mkdtempSync(join(tmpdir(), 'wx-gen-')));
  try {
    const r = await composeDraft({ source: 'x', topics: 'y' }, cfgWith(base), boom());
    assert.equal('error' in r, true);
    assert.match((r as { error: string }).error, /网络炸了/);
  } finally { rmSync(base, { recursive: true, force: true }); }
});

test('模型返回为空 → error', async () => {
  const base = skillIn(mkdtempSync(join(tmpdir(), 'wx-gen-')));
  try {
    const r = await planTopics({ source: '一些资讯' }, cfgWith(base), echo(''));
    assert.equal('error' in r, true);
    assert.match((r as { error: string }).error, /模型返回为空/);
  } finally { rmSync(base, { recursive: true, force: true }); }
});

test('资讯内容为空 → error', async () => {
  const base = skillIn(mkdtempSync(join(tmpdir(), 'wx-gen-')));
  try {
    let called = false;
    const spy: ChatProvider = { async chat() { called = true; return 'x'; } };
    const r = await planTopics({ source: '   ' }, cfgWith(base), spy);
    assert.equal('error' in r, true);
    assert.match((r as { error: string }).error, /资讯内容为空/);
    assert.equal(called, false, 'provider 不应被调用');
  } finally { rmSync(base, { recursive: true, force: true }); }
});

test('skill 路径无 SKILL.md → error', async () => {
  const empty = mkdtempSync(join(tmpdir(), 'wx-gen-empty-'));
  try {
    const c = cfgWith(empty);
    const r = await planTopics({ source: 'x' }, c, echo('na'));
    assert.equal('error' in r, true);
    assert.match((r as { error: string }).error, /SKILL\.md/);
  } finally { rmSync(empty, { recursive: true, force: true }); }
});
