// server/test/wechat-config.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  defaultWechatConfig, loadWechatConfig, saveWechatConfig,
  mergeWechatConfig, redactWechatConfig, WECHAT_REDACTED,
} from '../src/wechat/config.ts';

test('default：默认 provider/key 环境变量名/保存目录正确', () => {
  const c = defaultWechatConfig();
  assert.equal(c.ai.provider, 'openai-compatible');
  assert.equal(c.ai.apiKeyEnv, 'DEEPSEEK_API_KEY');
  assert.match(c.saveDir, /08_公众号推文/);
  assert.match(c.skillPath, /chenao_WeChat post/);
});

test('redact：有 key 脱敏为占位、空 key 留空', () => {
  const c = defaultWechatConfig();
  c.ai.apiKey = 'sk-xxx';
  assert.equal(redactWechatConfig(c).ai.apiKey, WECHAT_REDACTED);
  c.ai.apiKey = '';
  assert.equal(redactWechatConfig(c).ai.apiKey, '');
});

test('merge：占位符不改 key、真实值覆盖；其余字段按出现合并', () => {
  const old = defaultWechatConfig();
  old.ai.apiKey = 'real';
  const a = mergeWechatConfig(old, { ai: { apiKey: WECHAT_REDACTED, model: 'deepseek-reasoner' } });
  assert.equal(a.ai.apiKey, 'real');
  assert.equal(a.ai.model, 'deepseek-reasoner');
  const b = mergeWechatConfig(old, { ai: { apiKey: 'new' }, saveDir: 'D:\\x' });
  assert.equal(b.ai.apiKey, 'new');
  assert.equal(b.saveDir, 'D:\\x');
});

test('load/save：往返一致；不存在返回默认', () => {
  const dir = mkdtempSync(join(tmpdir(), 'wx-cfg-'));
  try {
    const p = join(dir, 'wechat-config.json');
    assert.equal(loadWechatConfig(p).ai.provider, 'openai-compatible');
    const c = defaultWechatConfig();
    c.skillPath = 'E:\\skill';
    saveWechatConfig(p, c);
    assert.equal(loadWechatConfig(p).skillPath, 'E:\\skill');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
