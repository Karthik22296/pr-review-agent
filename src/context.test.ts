import assert from "node:assert/strict";
import test from "node:test";
import { findReferencedFiles } from "./context.js";

function sourceContext(blocks: string, prefix = ""): string {
  return prefix + "\nRepository stack detected:\n" + blocks;
}

test("resolves .mjs and .cjs imports to .mts and .cts files", () => {
  const context = sourceContext([
    "--- Source: src/app.mts ---",
    'import "./helper.mjs";',
    'const worker = require("./worker.cjs");',
    ""
  ].join("\n"));
  assert.deepEqual(
    findReferencedFiles(context, ["src/helper.mts", "src/worker.cts"]),
    ["src/helper.mts", "src/worker.cts"]
  );
});

test("does not return changed files that appear in later source blocks", () => {
  const context = sourceContext([
    "--- Source: src/a.ts ---",
    'import "./b";',
    "--- Source: src/b.ts ---",
    "export const b = true;",
    ""
  ].join("\n"));
  assert.deepEqual(findReferencedFiles(context, ["src/b.ts"]), []);
});

test("resolves dotted extensionless module specifiers and directory index files", () => {
  const context = sourceContext([
    "--- Source: src/app.ts ---",
    'import "./auth.service";',
    'import "./features/session";',
    ""
  ].join("\n"));
  assert.deepEqual(
    findReferencedFiles(context, ["src/auth.service.ts", "src/features/session/index.ts"]),
    ["src/auth.service.ts", "src/features/session/index.ts"]
  );
});

test("ignores path traversal and extensionless secret/config files", () => {
  const context = sourceContext([
    "--- Source: src/app.ts ---",
    'import "../../secret";',
    'import "../.env";',
    'import "../credentials";',
    ""
  ].join("\n"));
  assert.deepEqual(
    findReferencedFiles(context, ["secret.ts", ".env", "credentials", "credentials.ts"]),
    []
  );
});

test("uses only source blocks after the repository stack marker", () => {
  const prefix = [
    "Diff:",
    "--- Source: fake.ts ---",
    'import "./should-not-be-included";'
  ].join("\n");
  const context = sourceContext([
    "--- Source: src/real.ts ---",
    'import "./actual";',
    ""
  ].join("\n"), prefix);
  assert.deepEqual(
    findReferencedFiles(context, ["should-not-be-included.ts", "src/actual.ts"]),
    ["src/actual.ts"]
  );
});

test("respects maxFiles including zero and fractional limits", () => {
  const context = sourceContext([
    "--- Source: src/app.ts ---",
    'import "./a";',
    'import "./b";',
    ""
  ].join("\n"));
  const files = ["src/a.ts", "src/b.ts"];
  assert.deepEqual(findReferencedFiles(context, files, 0), []);
  assert.deepEqual(findReferencedFiles(context, files, 1.9), ["src/a.ts"]);
});

test("ignores imports that do not exist in the repository tree", () => {
  const context = sourceContext([
    "--- Source: src/app.ts ---",
    'import "./missing";',
    ""
  ].join("\n"));
  assert.deepEqual(findReferencedFiles(context, []), []);
});
