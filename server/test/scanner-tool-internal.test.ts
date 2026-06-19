import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { scanClaude } from '../src/scanner.ts';
import { parseSessionFile } from '../src/parser/index.ts';

const ROOT = join(import.meta.dirname, 'fixtures', 'tool-internal');

test('scanClaude: drops claude-mem observer & .claude worktree sessions, keeps real ones', () => {
  const sessions = scanClaude(ROOT);

  assert.equal(sessions.length, 1); // observer-proj + worktree-proj 都被剔除
  assert.equal(sessions[0].id, 'claude:real-1');
  assert.equal(sessions[0].title, '给我提交 + 推送的步骤和命令，我手动提交');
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
