import assert from "node:assert/strict";
import test from "node:test";
import { findReferencedFiles, type SourceFileContext } from "./context.js";

function source(path: string, content: string): SourceFileContext {
  return { path, content };
}

test("resolves .mjs and .cjs imports to .mts and .cts files", () => {
  assert.deepEqual(
    findReferencedFiles([
      source("src/app.mts", 'import "./helper.mjs"; const worker = require("./worker.cjs");')
    ], ["src/helper.mts", "src/worker.cts"]),
    ["src/helper.mts", "src/worker.cts"]
  );
});

test("does not return changed files that are already in the structured source list", () => {
  assert.deepEqual(
    findReferencedFiles([
      source("src/a.ts", 'import "./b";'),
      source("src/b.ts", "export const b = true;")
    ], ["src/b.ts"]),
    []
  );
});

test("resolves dotted extensionless module specifiers and directory index files", () => {
  assert.deepEqual(
    findReferencedFiles([
      source("src/app.ts", 'import "./auth.service"; import "./features/session";')
    ], ["src/auth.service.ts", "src/features/session/index.ts"]),
    ["src/auth.service.ts", "src/features/session/index.ts"]
  );
});

test("ignores path traversal and non-source extensionless secret/config files", () => {
  assert.deepEqual(
    findReferencedFiles([
      source("src/app.ts", 'import "../../secret"; import "./.env"; import "./credentials";')
    ], ["secret.ts", "src/.env", "src/credentials"]),
    []
  );
});

test("does not parse marker-like source text as a file delimiter", () => {
  assert.deepEqual(
    findReferencedFiles([
      source("src/app.ts", [
        'const documentation = "Repository stack detected:";',
        '// --- Source: ../../spoofed.ts ---',
        'import "./real-dependency";'
      ].join("\n"))
    ], ["src/real-dependency.ts", "spoofed.ts"]),
    ["src/real-dependency.ts"]
  );
});

test("respects maxFiles including zero and fractional limits below one", () => {
  const files = [source("src/app.ts", 'import "./a"; import "./b";')];
  const paths = ["src/a.ts", "src/b.ts"];
  assert.deepEqual(findReferencedFiles(files, paths, 0), []);
  assert.deepEqual(findReferencedFiles(files, paths, 0.5), []);
  assert.deepEqual(findReferencedFiles(files, paths, 1.9), ["src/a.ts"]);
});

test("ignores imports that do not exist in the repository tree", () => {
  assert.deepEqual(
    findReferencedFiles([source("src/app.ts", 'import "./missing";')], []),
    []
  );
});

test("discovers static re-exports and literal dynamic imports", () => {
  assert.deepEqual(
    findReferencedFiles([
      source("src/app.ts", 'export { helper } from "./helper"; const lazy = import("./lazy-module");')
    ], ["src/helper.ts", "src/lazy-module/index.ts"]),
    ["src/helper.ts", "src/lazy-module/index.ts"]
  );
});

test("handles wildcard re-exports and import query/hash suffixes", () => {
  assert.deepEqual(
    findReferencedFiles([
      source("src/app.ts", 'export * from "./wildcard"; import "./helper.ts?raw"; import "./helper.ts#fragment"; import "./styles.css?inline";')
    ], ["src/wildcard.ts", "src/helper.ts", "src/styles.css"]),
    ["src/wildcard.ts", "src/helper.ts"]
  );
});

test("excludes ignored generated and vendor paths from referenced sources", () => {
  assert.deepEqual(
    findReferencedFiles([
      source("src/app.ts", 'import "../dist/generated"; import "../node_modules/pkg"; import "./bundle.min.js"; import "./real";')
    ], [
      "dist/generated.ts",
      "node_modules/pkg/index.ts",
      "src/bundle.min.js",
      "src/real.ts"
    ]),
    ["src/real.ts"]
  );
});

test("skips null and malformed source records and repository paths", () => {
  const malformedSources = [
    null,
    { path: 42, content: "import './ignored';" },
    source("src/app.ts", 'import "./valid";')
  ] as unknown as SourceFileContext[];
  const malformedPaths = [null, 17, "src/valid.ts"] as unknown as string[];

  assert.deepEqual(
    findReferencedFiles(malformedSources, malformedPaths),
    ["src/valid.ts"]
  );
  assert.deepEqual(
    findReferencedFiles(null as unknown as SourceFileContext[], ["src/valid.ts"]),
    []
  );
});
