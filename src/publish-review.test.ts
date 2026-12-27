import assert from "node:assert/strict";
import test from "node:test";
import { buildReviewMarkdown, isAiMergeReady } from "./publish-review.js";

test("renders the commit marker, risk badge and summary", () => {
  const markdown = buildReviewMarkdown({
    summary: "Adds validation to the API.",
    riskLevel: "medium",
    riskReason: "Changes request validation."
  }, { headSha: "abc1234", ciReady: false });

  assert.match(markdown, /pr-review-agent-reviewed-commit:abc1234/);
  assert.match(markdown, /Risk Level: Medium/);
  assert.match(markdown, /Adds validation to the API\./);
});

test("renders walkthrough rows and escapes Markdown table delimiters", () => {
  const markdown = buildReviewMarkdown({
    summary: "Summary",
    fileWalkthrough: [{ path: "src/a|b.ts", summary: "Adds\nvalidation" }]
  }, { headSha: "abc1234", ciReady: false });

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
  }, { headSha: "abc1234", ciReady: false });

  assert.match(markdown, /HIGH — Missing null guard/);
  assert.ok(markdown.includes("```suggestion"));
  assert.match(markdown, /if \(value == null\) return;/);
});

test("shows the positive AI note only when AI and CI both permit it", () => {
  const ready = { mergeRecommendation: "ready", findings: [{ severity: "low" }] };
  const blocked = { mergeRecommendation: "ready", findings: [{ severity: "medium" }] };

  assert.equal(isAiMergeReady(ready, true), true);
  assert.equal(isAiMergeReady(ready, false), false);
  assert.equal(isAiMergeReady(blocked, true), false);

  assert.match(
    buildReviewMarkdown(ready, { headSha: "abc1234", ciReady: true }),
    /Looks good to me \(AI review\)/
  );
  assert.doesNotMatch(
    buildReviewMarkdown(blocked, { headSha: "abc1234", ciReady: true }),
    /Looks good to me \(AI review\)/
  );
});

test("renders empty findings and recommended tests", () => {
  const markdown = buildReviewMarkdown({
    findings: [],
    tests: ["Covers empty input", "Checks invalid identifiers"]
  }, { headSha: "abc1234", ciReady: false });

  assert.match(markdown, /No high-confidence issues identified\./);
  assert.match(markdown, /- Covers empty input/);
  assert.match(markdown, /- Checks invalid identifiers/);
});
