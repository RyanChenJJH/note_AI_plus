import { isObject } from '../util.ts';

/**
 * 判断一个会话的工作目录是否属于「AI 工具内部目录」。
 *
 * 这些目录里的 jsonl **不是**用户与 AI 的真实对话，而是工具自身产生的旁路会话，
 * 会被档案馆误当成对话展示（见 docs/AI对话档案馆/01-根因分析与修复方案.md）：
 *  - `…/.claude-mem/…`：claude-mem 的观察者 / 记忆 agent 会话（本机污染源，2300+ 个）
 *  - `…/.claude/<子目录>/…`：如 `.claude/worktrees/…` 的 agent 旁路
 *  - `…/.codex/…`：codex 内部
 *
 * 判定基于记录内部的 `cwd`（docs/03 §A.1/§D 早已确立「用 cwd，不反解目录名」）。
 * 分隔符归一、大小写不敏感，按「路径段」精确比较，避免 `.codex-experiments` 之类误伤：
 *  - 段等于 `.claude-mem` 或 `.codex` → 工具内部（出现在任意位置）
 *  - 段等于 `.claude` 且其后**还有**路径段 → 工具内部
 *    （`.claude` 作为末段时不算，避免误伤「项目根自带 .claude 配置目录」的边界）
 */
export function isToolInternalCwd(cwd: string): boolean {
  if (!cwd) return false;
  const segs = cwd.replace(/\\/g, '/').split('/').filter(Boolean).map((s) => s.toLowerCase());
  for (let i = 0; i < segs.length; i++) {
    const seg = segs[i];
    if (seg === '.claude-mem' || seg === '.codex') return true;
    if (seg === '.claude' && i < segs.length - 1) return true;
  }
  return false;
}

/** claude-mem 注入「被观察的主会话上下文」时使用的专有标签（只出现在观察者会话的 user 文本里）。 */
const OBSERVER_TAG = '<observed_from_primary_session>';

/**
 * 内容级兜底（防御纵深）：判断整段记录流是否为 claude-mem 观察者会话。
 *
 * 仅采用**观察者专有**信号：任一 user 文本含 `<observed_from_primary_session>` 标签。
 * 主闸仍是 {@link isToolInternalCwd}（按 cwd）；本函数用于 cwd 缺失时仍能剔除。
 *
 * ⚠️ 注意：`type === 'queue-operation'` 记录**不可**用作标记——实测它在「claude-mem 处于
 * 活跃状态」的**真实**会话里也会出现（2~12 条/会话），据此剔除会误杀大量真实对话。
 */
export function looksLikeClaudeMemTranscript(records: unknown[]): boolean {
  for (const rec of records) {
    if (!isObject(rec)) continue;
    if (rec.type === 'user' && userText(rec).includes(OBSERVER_TAG)) return true;
  }
  return false;
}

/** 从 user 记录取文本（字符串 content，或数组里的 text 块拼接）。 */
function userText(rec: Record<string, unknown>): string {
  const message = isObject(rec.message) ? rec.message : undefined;
  if (!message) return '';
  const content = message.content;
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .filter((b): b is Record<string, unknown> => isObject(b) && b.type === 'text' && typeof b.text === 'string')
      .map((b) => b.text as string)
      .join('\n');
  }
  return '';
}
