import assert from "node:assert/strict";
import test from "node:test";
import { buildDeepReviewDirective } from "./deep-review-context.js";

test("deep review directive uses actual line breaks", () => {
  const directive = buildDeepReviewDirective("auth and token files changed");
  const newline = String.fromCharCode(10);
  const literalBackslashN = String.fromCharCode(92) + "n";

  assert.ok(directive.includes(newline + newline + "=== DEEP REVIEW DIRECTIVE ===" + newline));
  assert.ok(directive.endsWith(newline));
  assert.equal(directive.includes(literalBackslashN), false);
});

test("empty triage reason does not add a deep review directive", () => {
  assert.equal(buildDeepReviewDirective("  "), "");
});
