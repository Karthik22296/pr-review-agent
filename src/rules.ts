import { existsSync, readFileSync } from "node:fs";

export interface RepositoryRules {
  enabled: boolean;
  categories: string[];
  customRules: string[];
}

const categoryNames = [
  "correctness",
  "security",
  "performance",
  "architecture",
  "testing",
  "maintainability",
  "accessibility",
  "dependencies"
] as const;
const categories = new Set<string>(categoryNames);

function parseScalar(value: string): string {
  const trimmed = value.trim();
  if ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'"))) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

export function loadRepositoryRules(path = process.env.REPOSITORY_RULES_FILE ?? ".github/pr-review.yml"): RepositoryRules {
  const defaults: RepositoryRules = {
    enabled: true,
    categories: [...categoryNames],
    customRules: []
  };
  if (!existsSync(path)) return defaults;

  const lines = readFileSync(path, "utf8").split(/\r?\n/);
  let enabled = defaults.enabled;
  const categoryOverrides = new Map<string, boolean>();
  const customRules: string[] = [];
  let inCustomRules = false;
  let customRulesSeen = false;

  for (let index = 0; index < lines.length; index++) {
    const line = lines[index].trim();
    if (!line || line.startsWith("#")) continue;

    if (inCustomRules) {
      if (/^-\s+/.test(line)) {
        const value = parseScalar(line.replace(/^-\s+/, ""));
        if (!value || value.length > 500) {
          throw new Error(`Invalid custom_rules entry at ${path}:${index + 1}; entries must contain 1-500 characters.`);
        }
        customRules.push(value);
        continue;
      }
      inCustomRules = false;
    }

    const customRulesMatch = line.match(/^(custom_rules|customRules)\s*:(.*)$/);
    if (customRulesMatch) {
      if (customRulesSeen) throw new Error(`Duplicate custom_rules/customRules key in ${path}.`);
      customRulesSeen = true;
      if (customRulesMatch[1] === "customRules") {
        console.warn(`Deprecated configuration key "customRules" in ${path}; use "custom_rules" instead.`);
      }

      const listValue = customRulesMatch[2].trim();
      if (listValue === "") {
        inCustomRules = true;
      } else if (listValue === "[]") {
        inCustomRules = false;
      } else {
        throw new Error(`Invalid custom rules value at ${path}:${index + 1}; use a YAML list or [].`);
      }
      continue;
    }

    const separator = line.indexOf(":");
    if (separator < 1) throw new Error(`Invalid configuration at ${path}:${index + 1}; expected key: value.`);
    const key = line.slice(0, separator).trim();
    const value = line.slice(separator + 1).trim();

    if (key === "enabled") {
      if (value !== "true" && value !== "false") {
        throw new Error(`Invalid enabled value at ${path}:${index + 1}; expected true or false.`);
      }
      enabled = value === "true";
      continue;
    }

    if (!categories.has(key)) {
      console.warn(`Unknown repository review setting "${key}" at ${path}:${index + 1}; ignoring it for backward compatibility.`);
      continue;
    }
    if (value !== "true" && value !== "false") {
      throw new Error(`Invalid value for "${key}" at ${path}:${index + 1}; expected true or false.`);
    }
    categoryOverrides.set(key, value === "true");
  }

  return {
    enabled,
    categories: categoryNames.filter(category => categoryOverrides.get(category) ?? true),
    customRules
  };
}

const promptNewline = String.fromCharCode(10);

export function formatRepositoryRules(rules: RepositoryRules): string {
  if (!rules.enabled) return "";

  const sections = [
    "Repository-specific review categories: " + rules.categories.join(", ")
  ];
  if (rules.customRules.length > 0) {
    sections.push([
      "Repository-specific rules:",
      ...rules.customRules.map(rule => "- " + rule)
    ].join(promptNewline));
  }
  return sections.join(promptNewline);
}
