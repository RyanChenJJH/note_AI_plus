const L1_START = '<<<L1>>>';
const L1_END = '<<<END L1>>>';

/** 取成稿里可发布正文(L1)：标记之间内容；缺/乱序则退回整篇。 */
export function extractL1(draft: string): string {
  const start = draft.indexOf(L1_START);
  const end = draft.indexOf(L1_END);
  if (start === -1 || end === -1 || end <= start) return draft.trim();
  return draft.slice(start + L1_START.length, end).trim();
}
