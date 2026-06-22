// web/src/features/wechat/wechatLayout.test.tsx
import { describe, it, expect } from 'vitest';
import { renderWechatHtml, wrapWechatDocument } from './wechatLayout';

describe('renderWechatHtml', () => {
  it('标题/段落/加粗渲染为带内联 style 的标签', () => {
    const html = renderWechatHtml('# 标题\n\n正文**重点**');
    expect(html).toMatch(/^<section style="/);
    expect(html).toMatch(/<h1 style="[^"]*">标题<\/h1>/);
    expect(html).toMatch(/<strong style="[^"]*">重点<\/strong>/);
  });
  it('原始 HTML 被转义为文本（不注入）', () => {
    const html = renderWechatHtml('<img src=x onerror=alert(1)>');
    expect(html).not.toMatch(/<img/);
    expect(html).toMatch(/&lt;img/);
  });
  it('wrapWechatDocument 产出完整 html 文档', () => {
    expect(wrapWechatDocument('<section>x</section>')).toMatch(/^<!doctype html>/i);
  });
});
