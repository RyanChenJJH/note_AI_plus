import { isObject } from '../util.ts';

/**
 * 判断一个会话的工作目录是否属于「AI 工具内部目录」（应整段排除，非真实对话）。
 *
 * Round2 收窄（docs/AI对话档案馆/04）：唯一确认的真噪音是 **claude-mem 的观察者 / 记忆
 * agent 会话**（写在 `…/.claude-mem/observer-sessions/…`，本机 2300+ 个且实时增长）。
 *
 * **不再**排除（属真实对话，用户要保留）：
 *  - `.claude/worktrees/…`：git worktree 里的真实开发对话（第一轮误杀了它，导致
 *    「给我提交 + 推送的步骤和命令」读不出，见 docs/04 Problem 2）；
 *  - `.codex/…`：真实 Codex 会话的 cwd 是项目目录，本机不存在 `.codex` cwd 的真实会话。
 *
 * 判定基于记录内部 `cwd`（docs/03 §A.1/§D「用 cwd，不反解目录名」）；分隔符归一、
 * 大小写不敏感、按「路径段」精确比较（`.claude-memo` 之类不会误伤）。
 */
export function isToolInternalCwd(cwd: string): boolean {
  if (!cwd) return false;
  const segs = cwd.replace(/\\/g, '/').split('/').filter(Boolean).map((s) => s.toLowerCase());
  return segs.includes('.claude-mem');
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
