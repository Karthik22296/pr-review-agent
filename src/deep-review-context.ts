const newline = String.fromCharCode(10);

export function buildDeepReviewDirective(reason: string): string {
  if (!reason.trim()) return "";
  return [
    "",
    "",
    "=== DEEP REVIEW DIRECTIVE ===",
    "This PR was flagged as HIGH RISK because: " + reason.trim(),
    "Perform a deep, thorough security and logic review.",
    ""
  ].join(newline);
}
