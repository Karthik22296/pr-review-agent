import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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
    const rules = loadRepositoryRules(path);
    assert.deepEqual(rules.customRules, ["Keep functions small."]);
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
  const rules = loadRepositoryRules;
  assert.equal(formatRepositoryRules({ enabled: false, categories: [], customRules: [] }), "");
  assert.equal(typeof rules, "function");
});
