import assert from "node:assert/strict";
import test from "node:test";
import { buildReviewMarkdown } from "./publish-review.js";

test("renders a concise summary and the risk badge", () => {
  const markdown = buildReviewMarkdown({
    summary: "Adds validation to the API.",
    riskLevel: "medium",
    riskReason: "Changes request validation."
  });
  assert.match(markdown, /Risk Level: Medium/);
  assert.match(markdown, /Adds validation to the API\./);
});

test("renders walkthrough rows and escapes Markdown table delimiters", () => {
  const markdown = buildReviewMarkdown({
    summary: "Summary",
    fileWalkthrough: [{ path: "src/a|b.ts", summary: "Adds\nvalidation" }]
  });
  assert.match(markdown, /src\/a\\\|b\.ts/);
  assert.match(markdown, /Adds<br>validation/);
});

test("renders severity labels and native GitHub suggestion blocks", () => {
  const markdown = buildReviewMarkdown({
    findings: [{
      severity: "high",
      category: "correctness",
      title: "Missing null guard",
      body: "This can fail when the value is null.",
      suggestion: "if (value == null) return;"
    }]
  });
  assert.match(markdown, /HIGH — Missing null guard/);
  assert.ok(markdown.includes("```suggestion"));
  assert.match(markdown, /if \(value == null\) return;/);
});

test("renders an empty-findings message and recommended tests", () => {
  const markdown = buildReviewMarkdown({
    findings: [],
    tests: ["Covers empty input", "Checks invalid identifiers"]
  });
  assert.match(markdown, /No high-confidence issues identified\./);
  assert.match(markdown, /- Covers empty input/);
  assert.match(markdown, /- Checks invalid identifiers/);
});

test("renders an optional merge recommendation when present", () => {
  const markdown = buildReviewMarkdown({ mergeRecommendation: "needs_human_review" });
  assert.match(markdown, /AI merge recommendation: Needs human review/);
});
