import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, basename } from 'node:path';
import { defaultWechatConfig } from '../src/wechat/config.ts';
import { saveWechat } from '../src/wechat/save.ts';

function cfgIn(dir: string) {
  const c = defaultWechatConfig();
  c.saveDir = dir;
  return c;
}

test('saveWechat：原稿 .md / 排版稿 .html，文件名带分钟时间戳', () => {
  const dir = mkdtempSync(join(tmpdir(), 'wx-save-'));
  try {
    const now = new Date(2026, 5, 22, 9, 30); // 2026-06-22 09:30 本地
    const a = saveWechat('# 原稿', 'draft', cfgIn(dir), now);
    const b = saveWechat('<section>排版</section>', 'layout', cfgIn(dir), now);
    assert.equal(basename(a), '202606220930_推文原版稿.md');
    assert.equal(basename(b), '202606220930_推文排版稿.html');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
