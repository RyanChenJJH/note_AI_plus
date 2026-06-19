import { isObject } from '../util.ts';

/**
 * 是否为「注入型」user 记录（非真人提问）。
 *
 * Claude Code 把 skill 正文、系统提醒等注入内容以 `type:user` + `isMeta:true` 写入会话
 * （实测 skill 正文「Base directory for this skill: …」即如此）。真人提问 `isMeta` 不为真。
 */
export function isInjectedUserRecord(rec: Record<string, unknown>): boolean {
  return rec.isMeta === true;
}

/** 脚本 I/O / 命令输出类标签：以此开头的 user 文本是脚本输出，非真人提问。 */
const SCRIPT_IO_PREFIX = /^<(local-command-stdout|local-command-stderr|bash-input|bash-stdout|bash-stderr)>/;

/**
 * 把一段 user 文本归一为「真人提问」或判为非提问（返回 `null`）。
 *
 * 规则（docs/04 Problem 1）：
 *  - slash 命令脚手架（以 `<command-message>`/`<command-name>` 开头）→ 提取 `<command-args>`
 *    里的真实请求作为提问；args 为空 → `null`。
 *  - 脚本输出 / 命令 I/O（`<local-command-stdout>` 等）→ `null`。
 *  - 否则 → 去首尾空白后的原文（空 → `null`）。
 */
export function extractHumanQuestion(text: string): string | null {
  if (typeof text !== 'string') return null;
  const trimmed = text.trim();
  if (!trimmed) return null;

  // slash 命令脚手架 → 取 command-args 里的真实请求
  if (/^<command-(message|name)>/.test(trimmed)) {
    const m = /<command-args>([\s\S]*?)<\/command-args>/.exec(trimmed);
    const args = m ? m[1].trim() : '';
    return args || null;
  }

  // 脚本输出 / 命令 I/O
  if (SCRIPT_IO_PREFIX.test(trimmed)) return null;

  return trimmed;
}

/** 从 user 记录的 message.content 取「拟提问」原文：字符串直取；数组取 text 块拼接；含 tool_result → null。 */
export function userContentText(content: unknown): string | null {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    if (content.some((b) => isObject(b) && b.type === 'tool_result')) return null; // 工具结果回流
    return content
      .filter((b): b is Record<string, unknown> => isObject(b) && b.type === 'text' && typeof b.text === 'string')
      .map((b) => b.text as string)
      .join('\n');
  }
  return null;
}
