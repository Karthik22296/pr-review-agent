import assert from "node:assert/strict";
import test from "node:test";
import { validateReview } from "./validation.js";
import type { ReviewResult } from "./review.js";

function result(overrides: Partial<ReviewResult> = {}): ReviewResult {
  return { summary: "Summary", findings: [], tests: [], mergeRecommendation: "ready", ...overrides };
}
function finding(severity: "critical" | "high" | "medium" | "low" | "good") {
  return { severity, category: "correctness", title: "Finding", body: "Finding details", confidence: 0.95, path: "src/example.ts", line: 10, suggestion: null } as const;
}

test("defaults missing or invalid recommendations to needs_human_review", () => {
  assert.equal(validateReview(result({ mergeRecommendation: undefined }), 20, 0.75).mergeRecommendation, "needs_human_review");
  assert.equal(validateReview(result({ mergeRecommendation: "approve" as never }), 20, 0.75).mergeRecommendation, "needs_human_review");
});
test("forces not_ready when critical, high or medium findings exist", () => {
  for (const severity of ["critical", "high", "medium"] as const) {
    assert.equal(validateReview(result({ findings: [finding(severity)] }), 20, 0.75).mergeRecommendation, "not_ready");
  }
});
test("keeps ready only when no blocking finding exists", () => {
  assert.equal(validateReview(result({ findings: [finding("low")] }), 20, 0.75).mergeRecommendation, "ready");
});
