import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { scanClaude } from '../src/scanner.ts';
import { parseSessionFile } from '../src/parser/index.ts';

const ROOT = join(import.meta.dirname, 'fixtures', 'tool-internal');

test('scanClaude: drops only claude-mem observer sessions; keeps real + worktree conversations', () => {
  const sessions = scanClaude(ROOT);
  const ids = sessions.map((s) => s.id).sort();

  // Round2：仅 claude-mem 观察者会话被剔除；worktree（真实开发对话）与普通会话都保留。
  assert.equal(sessions.length, 2);
  assert.deepEqual(ids, ['claude:real-1', 'claude:wt-1']);
  assert.ok(!ids.includes('claude:obs-1'));
});

test('parseSessionFile: a claude-mem observer transcript yields zero rounds (content-marker)', () => {
  const { rounds } = parseSessionFile(join(ROOT, 'observer-proj', 'obs1.jsonl'), 'claude');
  assert.equal(rounds.length, 0);
});

test('parseSessionFile: a normal transcript still parses into rounds', () => {
  const { rounds } = parseSessionFile(join(ROOT, 'real-proj', 'real1.jsonl'), 'claude');
  assert.equal(rounds.length, 1);
  assert.equal(rounds[0].question.text, '给我提交 + 推送的步骤和命令，我手动提交');
});
