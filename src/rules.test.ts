import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { formatRepositoryRules, loadRepositoryRules } from "./rules.js";

function withConfig(contents: string, run: (path: string) => void): void {
  const directory = mkdtempSync(join(tmpdir(), "pr-review-rules-"));
  const path = join(directory, "pr-review.yml");
  try {
    writeFileSync(path, contents, "utf8");
    run(path);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

test("custom_rules: [] is accepted as an empty list", () => {
  withConfig("enabled: true\ncustom_rules: []\n", path => {
    const rules = loadRepositoryRules(path);
    assert.deepEqual(rules.customRules, []);
    assert.equal(rules.enabled, true);
  });
});

test("legacy customRules block remains supported", () => {
  withConfig("customRules:\n  - \"Keep functions small.\"\n", path => {
    assert.deepEqual(loadRepositoryRules(path).customRules, ["Keep functions small."]);
  });
});

test("legacy customRules key allows whitespace before colon and parses block values", () => {
  withConfig("customRules :\n  - \"Keep helpers typed.\"\n", path => {
    assert.deepEqual(loadRepositoryRules(path).customRules, ["Keep helpers typed."]);
  });
});

test("unknown legacy keys are ignored and reported without breaking reviews", () => {
  withConfig("enabled: true\nmaxFiles: 80\ncorrectness: false\n", path => {
    const rules = loadRepositoryRules(path);
    assert.equal(rules.categories.includes("correctness"), false);
    assert.equal(rules.categories.includes("security"), true);
  });
});

test("explicitly disabled categories are preserved even when every category is disabled", () => {
  withConfig("correctness: false\nsecurity: false\nperformance: false\narchitecture: false\ntesting: false\nmaintainability: false\naccessibility: false\ndependencies: false\n", path => {
    assert.deepEqual(loadRepositoryRules(path).categories, []);
  });
});

test("formatRepositoryRules honours enabled=false", () => {
  assert.equal(formatRepositoryRules({ enabled: false, categories: [], customRules: [] }), "");
});

test("formatRepositoryRules joins custom rules with actual line breaks", () => {
  const newline = String.fromCharCode(10);
  const literalBackslashN = String.fromCharCode(92) + "n";
  const output = formatRepositoryRules({
    enabled: true,
    categories: ["security"],
    customRules: ["Use transactions.", "Avoid raw exception details."]
  });

  assert.ok(output.includes(
    "Repository-specific rules:" + newline +
    "- Use transactions." + newline +
    "- Avoid raw exception details."
  ));
  assert.equal(output.includes(literalBackslashN), false);
});
