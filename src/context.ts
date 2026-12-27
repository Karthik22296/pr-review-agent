import { posix } from "node:path";

const sourceExtensions = [".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".vue", ".svelte", ".py", ".go", ".java", ".cs"];
const indexExtensions = [".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs"];

function candidatePaths(base: string): string[] {
  const extension = posix.extname(base).toLowerCase();
  if (extension) {
    const withoutExtension = base.slice(0, -extension.length);
    const equivalents: Record<string, string[]> = {
      ".js": [".js", ".ts", ".tsx"],
      ".jsx": [".jsx", ".tsx"],
      ".mjs": [".mjs", ".mts"],
      ".cjs": [".cjs", ".cts"]
    };
    return equivalents[extension]
      ? equivalents[extension].map(item => withoutExtension + item)
      : [base];
  }

  return [
    base,
    ...sourceExtensions.map(item => base + item),
    ...indexExtensions.map(item => posix.join(base, "index" + item))
  ];
}

/** Resolve bounded repository-local imports from the source blocks in the review context. */
export function findReferencedFiles(context: string, repositoryPaths: string[], maxFiles = 20): string[] {
  const available = new Set(repositoryPaths.map(path => path.trim()).filter(Boolean));
  const alreadyIncluded = new Set<string>();
  const discovered: string[] = [];
  const blocks = context.matchAll(/--- Source: ([^\r\n]+) ---\r?\n([\s\S]*?)(?=\r?\n--- (?:Source|Referenced source): |$)/g);
  const importPattern = /\b(?:from\s*|(?:import|require)\s*\(?\s*)["'](\.{1,2}\/[^"']+)["']/g;

  for (const block of blocks) {
    const sourcePath = block[1].trim();
    const source = block[2];
    alreadyIncluded.add(sourcePath);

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
