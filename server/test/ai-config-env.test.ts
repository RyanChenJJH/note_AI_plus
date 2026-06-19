import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultConfig, resolveApiKey } from '../src/config.ts';

test('defaultConfig: ai.apiKeyEnv defaults to DEEPSEEK_API_KEY (no plaintext key)', () => {
  const cfg = defaultConfig();
  assert.equal(cfg.ai.apiKeyEnv, 'DEEPSEEK_API_KEY');
  assert.equal(cfg.ai.apiKey, '');
});

test('resolveApiKey: prefers the value from the named environment variable', () => {
  const VAR = 'AIDA_TEST_KEY_ENV_PREFER';
  process.env[VAR] = 'sk-from-env';
  try {
    const ai = { ...defaultConfig().ai, apiKeyEnv: VAR, apiKey: 'sk-plaintext-legacy' };
    assert.equal(resolveApiKey(ai), 'sk-from-env');
  } finally {
    delete process.env[VAR];
  }
});

test('resolveApiKey: falls back to legacy plaintext apiKey when env var is unset', () => {
  const VAR = 'AIDA_TEST_KEY_ENV_ABSENT';
  delete process.env[VAR];
  const ai = { ...defaultConfig().ai, apiKeyEnv: VAR, apiKey: 'sk-plaintext-legacy' };
  assert.equal(resolveApiKey(ai), 'sk-plaintext-legacy');
});

test('resolveApiKey: returns empty string when neither env nor plaintext is present', () => {
  const ai = { ...defaultConfig().ai, apiKeyEnv: 'AIDA_TEST_KEY_NONE', apiKey: '' };
  assert.equal(resolveApiKey(ai), '');
});
