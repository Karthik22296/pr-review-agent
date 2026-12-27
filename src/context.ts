import { posix } from "node:path";

const sourceExtensions = [".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".vue", ".svelte", ".py", ".go", ".java", ".cs"];
const indexExtensions = [".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs"];

function candidatePaths(base: string): string[] {
  const candidates = [base];
  if (!/\.[a-z0-9]+$/i.test(base)) {
    for (const extension of sourceExtensions) candidates.push(base + extension);
    for (const extension of indexExtensions) candidates.push(posix.join(base, "index" + extension));
  }
  return candidates;
}

/** Resolve bounded repository-local imports from the source blocks in the review context. */
export function findReferencedFiles(context: string, repositoryPaths: string[], maxFiles = 20): string[] {
  const available = new Set(repositoryPaths.map(path => path.trim()).filter(Boolean));
  const alreadyIncluded = new Set<string>();
  const discovered: string[] = [];
  const blocks = context.matchAll(/--- Source: ([^\r\n]+) ---\r?\n([\s\S]*?)(?=\r?\n--- (?:Source|Referenced source): |$)/g);

  for (const block of blocks) {
    const sourcePath = block[1].trim();
    const source = block[2];
    alreadyIncluded.add(sourcePath);
    const importPattern = /\b(?:from\s*|import\s*|require\s*\()\s*["'](\.{1,2}\/[^"']+)["']/g;

    for (const match of source.matchAll(importPattern)) {
      const base = posix.normalize(posix.join(posix.dirname(sourcePath), match[1]));
      if (base === ".." || base.startsWith("../") || base.startsWith("/")) continue;

      for (const candidate of candidatePaths(base)) {
        if (!available.has(candidate) || alreadyIncluded.has(candidate) || discovered.includes(candidate)) continue;
        const extension = posix.extname(candidate).toLowerCase();
        if (extension && !sourceExtensions.includes(extension) && extension !== ".json") continue;
        discovered.push(candidate);
        break;
      }
      if (discovered.length >= maxFiles) return discovered;
    }
  }
  return discovered;
}
