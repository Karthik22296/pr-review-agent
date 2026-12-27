import assert from "node:assert/strict";
import test from "node:test";
import { validateReview } from "./validation.js";
import type { ReviewResult } from "./review.js";

function result(overrides: Partial<ReviewResult> = {}): ReviewResult {
  return { summary: "Summary", findings: [], tests: [], mergeRecommendation: "ready", ...overrides };
}
function finding(severity: "critical" | "high" | "medium" | "low" | "good", overrides: Record<string, unknown> = {}) {
  return {
    severity, category: "correctness", title: "Finding " + severity,
    body: "Finding details", confidence: 0.95, path: "src/example.ts",
    line: 10, suggestion: null, ...overrides
  } as const;
}

test("defaults missing or invalid recommendations to needs_human_review", () => {
  assert.equal(validateReview(result({ mergeRecommendation: undefined }), 20, 0.75).mergeRecommendation, "needs_human_review");
  assert.equal(validateReview(result({ mergeRecommendation: "approve" as never }), 20, 0.75).mergeRecommendation, "needs_human_review");
});
test("forces not_ready when a validated critical, high or medium finding exists", () => {
  for (const severity of ["critical", "high", "medium"] as const) {
    assert.equal(validateReview(result({ findings: [finding(severity)] }), 20, 0.75).mergeRecommendation, "not_ready");
  }
});
test("checks all valid findings for blockers even when the display limit is reached", () => {
  const findings = Array.from({ length: 3 }, (_, index) => finding("low", { title: "Low " + index }));
  findings.push(finding("high", { title: "Blocking finding after display limit" }));
  const reviewed = validateReview(result({ findings }), 2, 0.75);
  assert.equal(reviewed.findings.length, 2);
  assert.equal(reviewed.mergeRecommendation, "not_ready");
});
test("does not block on a high severity finding rejected by confidence validation", () => {
  const reviewed = validateReview(result({ findings: [finding("high", { confidence: 0.2 })] }), 20, 0.75);
  assert.equal(reviewed.findings.length, 0);
  assert.equal(reviewed.mergeRecommendation, "ready");
});
test("fails closed when findings is not an array", () => {
  const malformed = result({ findings: { severity: "high" } as never });
  const reviewed = validateReview(malformed, 20, 0.75);
  assert.equal(reviewed.findings.length, 0);
  assert.equal(reviewed.mergeRecommendation, "needs_human_review");
});
test("keeps ready only when no validated blocking finding exists", () => {
  assert.equal(validateReview(result({ findings: [finding("low")] }), 20, 0.75).mergeRecommendation, "ready");
});
