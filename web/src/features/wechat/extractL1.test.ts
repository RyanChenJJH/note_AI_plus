import { describe, it, expect } from 'vitest';
import { extractL1 } from './extractL1';

describe('extractL1', () => {
  it('取出 <<<L1>>>…<<<END L1>>> 之间内容并 trim', () => {
    const draft = ['## 选题', '<<<L1>>>', '正文第一段', '正文第二段', '<<<END L1>>>', '## 合规检查'].join('\n');
    expect(extractL1(draft)).toBe('正文第一段\n正文第二段');
  });
  it('缺标记时退回整篇（trim）', () => {
    expect(extractL1('  整篇内容  ')).toBe('整篇内容');
  });
  it('标记顺序异常时退回整篇', () => {
    const d = '<<<END L1>>>x<<<L1>>>';
    expect(extractL1(d)).toBe(d.trim());
  });
});
