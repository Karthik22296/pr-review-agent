import { existsSync, readFileSync } from "node:fs";

interface Finding { severity: "critical" | "high" | "medium" | "low" | "good"; title: string; }
interface ReviewResult { findings?: Finding[]; }
interface UnavailableResult { provider?: string; reason?: string; }

async function main(): Promise<void> {
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  const repository = process.env.GITHUB_REPOSITORY || process.env.REPOSITORY;
  const commitSha = process.env.HEAD_SHA || process.env.COMMIT_SHA;
  const prNumber = process.env.PR_NUMBER;
  if (!token || !repository || !commitSha) {
    console.warn("Notice: Incomplete environment for status check; skipping commit status publication.");
    return;
  }

  const reviewFile = process.env.REVIEW_FILE ?? "/tmp/review.json";
  const unavailableFile = process.env.REVIEW_UNAVAILABLE_FILE ?? "/tmp/review-unavailable.json";
  const targetUrl = prNumber
    ? "https://github.com/" + repository + "/pull/" + prNumber
    : "https://github.com/" + repository + "/commit/" + commitSha;

  let state: "pending" | "success" | "failure";
  let description: string;
  if (existsSync(unavailableFile)) {
    let unavailable: UnavailableResult = {};
    try { unavailable = JSON.parse(readFileSync(unavailableFile, "utf8")) as UnavailableResult; }
    catch { unavailable = {}; }
    const reason = (unavailable.reason || "AI provider unavailable").replace(/[\r\n]+/g, " ").slice(0, 75);
    state = "pending";
    description = "🟡 AI review unavailable (" + (unavailable.provider || "provider") + "). " + reason;
  } else {
    if (!existsSync(reviewFile)) {
      console.warn("Notice: No review.json found; skipping commit status publication.");
      return;
    }
    let review: ReviewResult;
    try {
      const raw = readFileSync(reviewFile, "utf8").trim();
      if (!raw) return;
      review = JSON.parse(raw) as ReviewResult;
    } catch (err) {
      console.warn("Notice: Failed to parse review.json for status check:", err);
      return;
    }
    const critical = (review.findings ?? []).filter(f => f.severity === "critical");
    state = critical.length > 0 ? "failure" : "success";
    description = critical.length > 0
      ? "🔴 " + critical.length + " critical issue(s) found - must fix before merge"
      : (review.findings ?? []).length === 0
        ? "✅ AI quality gate passed - no issues identified"
        : "✅ AI quality gate passed (" + review.findings!.length + " observations)";
  }

  const response = await fetch("https://api.github.com/repos/" + repository + "/statuses/" + commitSha, {
    method: "POST",
    headers: {
      Authorization: "Bearer " + token,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      state,
      target_url: targetUrl,
      description: description.slice(0, 140),
      context: "AI Review / Quality Gate"
    })
  });
  if (!response.ok) {
    console.warn("Failed to set commit status (" + response.status + "): " + await response.text());
  } else {
    console.log("Commit status successfully published: state=" + state + ", description=" + description);
  }
}

main().catch(error => console.error("Error setting commit status:", error));
