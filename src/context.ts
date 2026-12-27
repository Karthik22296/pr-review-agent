import { posix } from "node:path";
import { isIgnoredFile } from "./filter.js";

export interface SourceFileContext {
  path: string;
  content: string;
}

const sourceExtensions = [
  ".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs",
  ".vue", ".svelte", ".py", ".go", ".java", ".cs"
];
const indexExtensions = [".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs"];
const allowedExtensions = new Set([...sourceExtensions, ".json"]);

function candidatePaths(base: string): string[] {
  const extension = posix.extname(base).toLowerCase();
  const extensionAliases: Record<string, string[]> = {
    ".js": [".js", ".ts", ".tsx"],
    ".jsx": [".jsx", ".tsx"],
    ".mjs": [".mjs", ".mts"],
    ".cjs": [".cjs", ".cts"]
  };

  if (extensionAliases[extension]) {
    const withoutExtension = base.slice(0, -extension.length);
    return extensionAliases[extension].map(item => withoutExtension + item);
  }

  if (allowedExtensions.has(extension)) return [base];

  // Dotted module specifiers such as "./auth.service" are still extensionless.
  return [
    base,
    ...sourceExtensions.map(item => base + item),
    ...indexExtensions.map(item => posix.join(base, "index" + item))
  ];
}

/**
 * Resolve bounded repository-local imports from structured changed-file source.
 * File contents are never parsed for synthetic section delimiters.
 */
export function findReferencedFiles(
  sourceFiles: SourceFileContext[],
  repositoryPaths: string[],
  maxFiles = 20
): string[] {
  const limit = Math.floor(maxFiles);
  if (!Number.isFinite(maxFiles) || limit <= 0) return [];

  const validSourceFiles = Array.isArray(sourceFiles)
    ? sourceFiles.filter((file): file is SourceFileContext =>
        Boolean(file) &&
        typeof file === "object" &&
        typeof file.path === "string" &&
        typeof file.content === "string")
    : [];
  const validRepositoryPaths = Array.isArray(repositoryPaths)
    ? repositoryPaths.filter((path): path is string => typeof path === "string")
      .map(path => path.trim())
      .filter(Boolean)
    : [];

  const available = new Set(validRepositoryPaths);
  const alreadyIncluded = new Set(validSourceFiles.map(file => file.path));
  const discovered: string[] = [];
  const importPattern = /\b(?:from\s*|(?:import|require)\s*\(?\s*)["'](\.{1,2}\/[^"']+)["']/g;

  for (const file of validSourceFiles) {
    for (const match of file.content.matchAll(importPattern)) {
      // Bundlers permit query/hash suffixes in module specifiers (e.g. ?raw).
      // Resolve the underlying repository path while still applying the
      // explicit source-extension and generated/vendor path allowlists.
      const specifier = match[1].split(/[?#]/, 1)[0];
      if (!specifier) continue;
      const base = posix.normalize(posix.join(posix.dirname(file.path), specifier));
      if (base === ".." || base.startsWith("../") || base.startsWith("/")) continue;

      for (const candidate of candidatePaths(base)) {
        if (!available.has(candidate) || alreadyIncluded.has(candidate) || discovered.includes(candidate)) continue;
        if (!allowedExtensions.has(posix.extname(candidate).toLowerCase())) continue;
        if (isIgnoredFile(candidate)) continue;
        discovered.push(candidate);
        break;
      }
      if (discovered.length >= limit) return discovered;
    }
  }

  return discovered;
}
