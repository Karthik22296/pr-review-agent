export type ReplyStatus = "resolved" | "unresolved";
export interface StatusReply {
  body?: string | null;
  created_at?: string | null;
}

/**
 * Only treat short, explicit status confirmations as resolutions.
 * Incidental words, questions, future intentions, and negated confirmations
 * must not close an active review thread.
 */
export function classifyResolutionReply(body: string): ReplyStatus | undefined {
  const normalized = body
    .replace(/^\s*(?:✅|👍|☑️)\s*/u, "")
    .replace(/[\`*_>#]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

  if (!normalized || normalized.includes("?")) return undefined;

  const unresolvedPatterns = [
    /\b(?:not|never|isn't|aren't|wasn't|weren't|haven't|hasn't|hadn't|didn't|doesn't)\b.{0,50}\b(?:fixed|resolved|addressed|implemented|duplicate|fix)\b/,
    /\b(?:will|would|should|could|can)\s+(?:be\s+)?(?:fixed|resolved|addressed|implemented)\b/,
    /\b(?:still|yet)\s+(?:open|unresolved|not fixed|not resolved|not addressed)\b/,
    /^not a duplicate\b/
  ];
  if (unresolvedPatterns.some(pattern => pattern.test(normalized))) return "unresolved";

  const resolvedPatterns = [
    /^(?:(?:thanks[, ]+)?(?:fixed|resolved|addressed))(?:\s+(?:this|it|the issue|the finding))?(?:\s+(?:in|by)\s+(?:commit\s+)?[a-f0-9]{7,40})?[.! ]*$/,
    /^(?:i|we)\s+(?:have\s+)?(?:fixed|resolved|addressed)(?:\s+(?:this|it|the issue|the finding))?(?:\s+(?:in|by)\s+(?:commit\s+)?[a-f0-9]{7,40})?[.! ]*$/,
    /^(?:this|it|the issue|the finding)\s+(?:is|has been|was)\s+(?:fixed|resolved|addressed)[.! ]*$/,
    /^implemented\s+(?:the\s+)?(?:fix|change|suggestion)(?: successfully)?[.! ]*$/,
    /^(?:no longer applies|not reproducible)[.! ]*$/,
    /^(?:won't fix|wont fix|will not fix)(?:\s+because\b.*)?[.! ]*$/,
    /^duplicate of\s+#?\d+[.! ]*$/
  ];
  return resolvedPatterns.some(pattern => pattern.test(normalized)) ? "resolved" : undefined;
}

/** Return the latest explicit status-changing reply, ignoring generic chatter. */
export function latestResolutionReplyStatus(replies: StatusReply[]): ReplyStatus | undefined {
  const ordered = replies
    .map((reply, index) => ({ reply, index, timestamp: Date.parse(reply.created_at ?? "") }))
    .sort((a, b) => {
      const aTime = Number.isFinite(a.timestamp) ? a.timestamp : 0;
      const bTime = Number.isFinite(b.timestamp) ? b.timestamp : 0;
      return aTime - bTime || a.index - b.index;
    });

  let latest: ReplyStatus | undefined;
  for (const item of ordered) {
    const status = classifyResolutionReply(item.reply.body ?? "");
    if (status) latest = status;
  }
  return latest;
}
