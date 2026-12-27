import type { FileWalkthrough, Finding, ReviewResult } from "./review.js";

const severities = new Set(["critical", "high", "medium", "low", "good"]);
const blockingSeverities = new Set(["critical", "high", "medium"]);
const categories = new Set(["correctness", "security", "performance", "architecture", "testing", "maintainability", "accessibility", "dependencies"]);
const validRiskLevels = new Set(["low", "medium", "high"]);

type MergeRecommendation = NonNullable<ReviewResult["mergeRecommendation"]>;
const validMergeRecommendations = new Set<MergeRecommendation>(["ready", "not_ready", "needs_human_review"]);

export function validateReview(result: ReviewResult, maxFindings: number, minimumConfidence: number): ReviewResult {
  const seenLocations = new Set<string>();
  const seenDescriptions = new Set<string>();
  const findings: Finding[] = [];
  const findingsAreArray = Array.isArray(result.findings);
  const rawFindings: unknown[] = findingsAreArray ? result.findings : [];
  const findingsLimit = Number.isFinite(maxFindings) ? Math.max(0, Math.floor(maxFindings)) : 15;
  let hasBlockingFinding = false;

  // Validate every candidate before deciding merge readiness. The display limit
  // must not hide a valid blocking finding that appears later in the model output.
  for (const candidate of rawFindings) {
    if (!candidate || typeof candidate !== "object") continue;
    const raw = candidate as Finding;
    if (typeof raw.title !== "string" || typeof raw.body !== "string") continue;
    if (!severities.has(raw.severity) || !categories.has(raw.category)) continue;

    const confidence = Number(raw.confidence);
    if (!Number.isFinite(confidence) || confidence < minimumConfidence || confidence > 1) continue;
    if (raw.path !== null && raw.path !== undefined && typeof raw.path !== "string") continue;
    if (raw.line !== null && raw.line !== undefined && (!Number.isInteger(raw.line) || raw.line < 1)) continue;

    if (blockingSeverities.has(raw.severity)) hasBlockingFinding = true;

    let suggestion = typeof raw.suggestion === "string" && raw.suggestion.trim() ? raw.suggestion.trim() : null;
    if (suggestion) {
      suggestion = suggestion.replace(/^\s*```(?:suggestion|[a-z0-9_-]+)?\s*/i, "").replace(/\s*```\s*$/i, "").trim();
      if (!suggestion) suggestion = null;
    }

    const normalize = (value: string) => value.toLowerCase().replace(/\s+/g, " ").replace(/[`*_#]/g, "").trim();
    const locationKey = [raw.path ?? "", raw.line ?? "", normalize(raw.title)].join("|");
    const descriptionKey = [normalize(raw.title), normalize(raw.body)].join("|");

    if (seenLocations.has(locationKey) || seenDescriptions.has(descriptionKey)) continue;
    seenLocations.add(locationKey);
    seenDescriptions.add(descriptionKey);

    if (findings.length < findingsLimit) {
      findings.push({ ...raw, confidence, suggestion });
    }
  }

  const rawRisk = typeof result.riskLevel === "string" ? result.riskLevel.toLowerCase() : "low";
  const riskLevel = (validRiskLevels.has(rawRisk) ? rawRisk : "low") as "low" | "medium" | "high";
  const riskReason = typeof result.riskReason === "string" ? result.riskReason.trim() : "";
  const rawMergeRecommendation = typeof result.mergeRecommendation === "string"
    ? result.mergeRecommendation.toLowerCase()
    : "needs_human_review";
  const mergeRecommendation: MergeRecommendation =
    !findingsAreArray
      ? "needs_human_review"
      : hasBlockingFinding
        ? "not_ready"
        : validMergeRecommendations.has(rawMergeRecommendation as MergeRecommendation)
          ? rawMergeRecommendation as MergeRecommendation
          : "needs_human_review";

  const fileWalkthrough: FileWalkthrough[] = [];
  if (Array.isArray(result.fileWalkthrough)) {
    for (const item of result.fileWalkthrough) {
      if (item && typeof item.path === "string" && typeof item.summary === "string" && item.path.trim()) {
        fileWalkthrough.push({
          path: item.path.trim(),
          summary: item.summary.trim()
        });
        if (fileWalkthrough.length >= 30) break;
      }
    }
  }

  return {
    summary: typeof result.summary === "string" ? result.summary.trim() : "No summary provided.",
    riskLevel,
    riskReason: riskReason || undefined,
    mergeRecommendation,
    fileWalkthrough: fileWalkthrough.length > 0 ? fileWalkthrough : undefined,
    findings,
    tests: Array.isArray(result.tests) ? result.tests.filter(t => typeof t === "string").slice(0, 20) : []
  };
}
