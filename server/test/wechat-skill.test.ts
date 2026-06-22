// server/test/wechat-skill.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadSkillGeneric } from '../src/ai/skill.ts';

/** 铺一份公众号风格 skill：SKILL.md(含 frontmatter) + references 扁平多文件 + 子目录。 */
function writeWechatSkill(base: string): void {
  const root = join(base, 'wechat-news-digest');
  const refs = join(root, 'references');
  const sub = join(refs, 'sub');
  mkdirSync(sub, { recursive: true });
  writeFileSync(join(root, 'SKILL.md'), ['---', 'name: wx', 'description: d', '---', '', '# 正文', 'MARKER_BODY'].join('\n'), 'utf8');
  writeFileSync(join(refs, 'workflow.md'), 'MARKER_WORKFLOW', 'utf8');
  writeFileSync(join(refs, 'digest-templates.md'), 'MARKER_TEMPLATES', 'utf8');
  writeFileSync(join(sub, 'extra.md'), 'MARKER_SUB', 'utf8');
}

test('loadSkillGeneric：内联 SKILL.md + references 下全部 md（含子目录），剥 frontmatter', () => {
  const base = mkdtempSync(join(tmpdir(), 'wx-skill-'));
  try {
    writeWechatSkill(base);
    const { systemPrompt, root } = loadSkillGeneric(base); // 传父目录，浅搜定位
    assert.equal(root, join(base, 'wechat-news-digest'));
    assert.match(systemPrompt, /MARKER_BODY/);
    assert.match(systemPrompt, /MARKER_WORKFLOW/);
    assert.match(systemPrompt, /MARKER_TEMPLATES/);
    assert.match(systemPrompt, /MARKER_SUB/);
    assert.match(systemPrompt, /===== references\/workflow\.md =====/);
    assert.match(systemPrompt, /===== references\/sub\/extra\.md =====/);
    assert.doesNotMatch(systemPrompt, /name: wx/);
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

test('loadSkillGeneric：找不到 SKILL.md 抛错', () => {
  const base = mkdtempSync(join(tmpdir(), 'wx-skill-'));
  try {
    assert.throws(() => loadSkillGeneric(base), /未找到 SKILL\.md/);
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});
