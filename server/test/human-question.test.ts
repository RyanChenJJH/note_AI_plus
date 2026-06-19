import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isInjectedUserRecord, extractHumanQuestion } from '../src/parser/humanQuestion.ts';
import { parseClaude } from '../src/parser/claude.ts';

// ---- isInjectedUserRecord (isMeta) ----

test('isInjectedUserRecord: true when isMeta is true (skill body / system reminder injection)', () => {
  assert.equal(isInjectedUserRecord({ type: 'user', isMeta: true, message: {} }), true);
});

test('isInjectedUserRecord: false for a normal user record', () => {
  assert.equal(isInjectedUserRecord({ type: 'user', message: {} }), false);
  assert.equal(isInjectedUserRecord({ type: 'user', isMeta: false, message: {} }), false);
});

// ---- extractHumanQuestion ----

test('extractHumanQuestion: returns plain human text trimmed', () => {
  assert.equal(extractHumanQuestion('  给我提交 + 推送的步骤和命令  '), '给我提交 + 推送的步骤和命令');
});

test('extractHumanQuestion: empty / whitespace → null', () => {
  assert.equal(extractHumanQuestion(''), null);
  assert.equal(extractHumanQuestion('   \n  '), null);
});

test('extractHumanQuestion: slash-command scaffold → extracts the real request from <command-args>', () => {
  const text = '<command-message>loop</command-message>\n<command-name>/loop</command-name>\n<command-args>方案计划完成后，按照计划推进完成任务</command-args>';
  assert.equal(extractHumanQuestion(text), '方案计划完成后，按照计划推进完成任务');
});

test('extractHumanQuestion: slash-command with empty args → null', () => {
  const text = '<command-message>clear</command-message>\n<command-name>/clear</command-name>\n<command-args></command-args>';
  assert.equal(extractHumanQuestion(text), null);
});

test('extractHumanQuestion: script output <local-command-stdout> → null', () => {
  assert.equal(extractHumanQuestion('<local-command-stdout>total 12\nfile.txt</local-command-stdout>'), null);
});

test('extractHumanQuestion: bash input scaffold → null', () => {
  assert.equal(extractHumanQuestion('<bash-input>npm test</bash-input>'), null);
});

// ---- parseClaude integration: only real human turns become questions ----

test('parseClaude: skips isMeta skill body, extracts command-args, keeps plain question', () => {
  const records: unknown[] = [
    { type: 'user', isMeta: true, message: { role: 'user', content: [{ type: 'text', text: 'Base directory for this skill: C:\\skills\\x' }] }, timestamp: '2026-06-19T03:00:00.000Z', cwd: 'E:\\proj' },
    { type: 'user', message: { role: 'user', content: '<command-message>loop</command-message>\n<command-name>/loop</command-name>\n<command-args>请推进任务</command-args>' }, timestamp: '2026-06-19T03:00:01.000Z' },
    { type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: '好的，开始' }] }, timestamp: '2026-06-19T03:00:02.000Z' },
    { type: 'user', message: { role: 'user', content: '普通问题' }, timestamp: '2026-06-19T03:00:03.000Z' },
    { type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: '回答' }] }, timestamp: '2026-06-19T03:00:04.000Z' },
  ];
  const { messages } = parseClaude(records);
  const questions = messages.filter((m) => m.type === 'question').map((m) => m.text);
  assert.deepEqual(questions, ['请推进任务', '普通问题']);
});
