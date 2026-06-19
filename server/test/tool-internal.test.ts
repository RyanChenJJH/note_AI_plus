import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { isToolInternalCwd, looksLikeClaudeMemTranscript } from '../src/sources/toolInternal.ts';
import { readJsonl } from '../src/jsonl.ts';

// ---- isToolInternalCwd ----

test('isToolInternalCwd: true for claude-mem observer-sessions cwd', () => {
  assert.equal(isToolInternalCwd('C:\\Users\\RyanC\\.claude-mem\\observer-sessions'), true);
});

test('isToolInternalCwd: false for a .claude worktree cwd (real dev conversation, keep it)', () => {
  // worktree 会话是真实开发对话，不应被当成工具内部排除（Round2 收窄）。
  assert.equal(isToolInternalCwd('E:\\Work2\\proj\\.claude\\worktrees\\upbeat-buck-397c4e'), false);
});

test('isToolInternalCwd: false for a .codex cwd (real Codex sessions use a project cwd)', () => {
  assert.equal(isToolInternalCwd('C:\\Users\\RyanC\\.codex\\sessions'), false);
});

test('isToolInternalCwd: handles forward slashes', () => {
  assert.equal(isToolInternalCwd('/home/u/.claude-mem/observer-sessions'), true);
});

test('isToolInternalCwd: false for a normal project cwd', () => {
  assert.equal(isToolInternalCwd('E:\\Work2\\AI_Work\\caude_code_project\\04_note_ai_plus'), false);
});

test('isToolInternalCwd: false when .claude is the final segment (project-root config dir)', () => {
  assert.equal(isToolInternalCwd('E:\\Work2\\proj\\.claude'), false);
});

test('isToolInternalCwd: false for empty cwd', () => {
  assert.equal(isToolInternalCwd(''), false);
});

// ---- looksLikeClaudeMemTranscript (content-marker defense-in-depth) ----

test('looksLikeClaudeMemTranscript: true when an observed_from_primary_session tag exists', () => {
  const records = readJsonl(join(import.meta.dirname, 'fixtures', 'tool-internal', 'observer-proj', 'obs1.jsonl'));
  assert.equal(looksLikeClaudeMemTranscript(records), true);
});

test('looksLikeClaudeMemTranscript: false for a normal transcript', () => {
  const records = readJsonl(join(import.meta.dirname, 'fixtures', 'tool-internal', 'real-proj', 'real1.jsonl'));
  assert.equal(looksLikeClaudeMemTranscript(records), false);
});

// queue-operation 记录在「claude-mem 处于活跃状态」的真实会话里也会出现（实测 2~12 条/会话），
// 因此它**不是**可靠的观察者标记，绝不能据此剔除真实会话。
test('looksLikeClaudeMemTranscript: false when only queue-operation records exist (real session w/ claude-mem active)', () => {
  const records: unknown[] = [
    { type: 'user', message: { role: 'user', content: '帮我修个 bug' }, cwd: 'E:\\proj', timestamp: '2026-06-19T03:00:00.000Z' },
    { type: 'queue-operation', operation: 'enqueue', timestamp: '2026-06-19T03:00:01.000Z' },
    { type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: '好的' }] }, timestamp: '2026-06-19T03:00:02.000Z' },
  ];
  assert.equal(looksLikeClaudeMemTranscript(records), false);
});
