import { posix } from "node:path";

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

  // Dotted module specifiers (e.g. ./auth.service) are often extensionless
  // TypeScript imports, so try the source extensions and index files as well.
  return [
    base,
    ...sourceExtensions.map(item => base + item),
    ...indexExtensions.map(item => posix.join(base, "index" + item))
  ];
}

/**
 * Resolve bounded repository-local imports from the changed-file source blocks.
 * Parsing begins after the workflow's stack marker so diff text cannot spoof
 * source block delimiters before the actual source section.
 */
export function findReferencedFiles(context: string, repositoryPaths: string[], maxFiles = 20): string[] {
  if (!Number.isFinite(maxFiles) || maxFiles <= 0) return [];

  const sourceSectionStart = context.lastIndexOf("Repository stack detected:");
  if (sourceSectionStart < 0) return [];

  const sourceSection = context.slice(sourceSectionStart);
  const available = new Set(repositoryPaths.map(path => path.trim()).filter(Boolean));
  const discovered: string[] = [];
  const blockPattern = /--- Source: ([^\r\n]+) ---\r?\n([\s\S]*?)(?=\r?\n--- (?:Source|Referenced source): |$)/g;
  const blocks = [...sourceSection.matchAll(blockPattern)];
  const alreadyIncluded = new Set(blocks.map(block => block[1].trim()));
  const importPattern = /\b(?:from\s*|(?:import|require)\s*\(?\s*)["'](\.{1,2}\/[^"']+)["']/g;
  const limit = Math.floor(maxFiles);

  for (const block of blocks) {
    const sourcePath = block[1].trim();
    const source = block[2];

    for (const match of source.matchAll(importPattern)) {
      const base = posix.normalize(posix.join(posix.dirname(sourcePath), match[1]));
      if (base === ".." || base.startsWith("../") || base.startsWith("/")) continue;

      for (const candidate of candidatePaths(base)) {
        if (!available.has(candidate) || alreadyIncluded.has(candidate) || discovered.includes(candidate)) continue;
        const extension = posix.extname(candidate).toLowerCase();
        if (!allowedExtensions.has(extension)) continue;
        discovered.push(candidate);
        break;
      }
      if (discovered.length >= limit) return discovered;
    }
  }

  return discovered;
}
