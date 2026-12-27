import { existsSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { loadConfig, loadRules } from "./config.js";
import { createProvider } from "./providers/registry.js";
import { runReview } from "./review.js";
import { resolveGeminiModelCandidates } from "./models.js";

interface ProviderFailure extends Error {
  status?: number;
  code?: string;
  cause?: unknown;
}

function isProviderUnavailable(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const failure = error as ProviderFailure;
  const cause = failure.cause && typeof failure.cause === "object"
    ? failure.cause as { message?: string; code?: string; name?: string }
    : undefined;
  const status = Number(failure.status);
  if ([408, 425, 429, 500, 502, 503, 504, 529].includes(status)) return true;
  if (failure.name === "AbortError" || failure.name === "TimeoutError" ||
      cause?.name === "AbortError" || cause?.name === "TimeoutError") return true;

  const detail = [failure.message ?? "", failure.code ?? "", cause?.message ?? "", cause?.code ?? ""].join(" ");
  if (/\b(?:429|500|502|503|504|529)\b/.test(detail)) return true;
  if (/model (?:not found|unavailable|deprecated|has been removed|is not supported)/i.test(detail)) return true;
  return /timed?\s*out|timeout|fetch failed|network error|temporarily unavailable|ECONNRESET|ECONNREFUSED|EHOSTUNREACH|ENETUNREACH|EAI_AGAIN|ETIMEDOUT|socket hang up/i.test(detail);
}

function writeUnavailableMarker(provider: string, reason: string, error?: unknown): void {
  const unavailableFile = process.env.REVIEW_UNAVAILABLE_FILE ?? "/tmp/review-unavailable.json";
  const failure = error && typeof error === "object" ? error as ProviderFailure : undefined;
  writeFileSync(unavailableFile, JSON.stringify({
    provider,
    reason,
    status: failure?.status,
    error: failure?.message
  }, null, 2), "utf8");
}

async function main(): Promise<void> {
  const config = loadConfig();
  const providerName = process.env.AI_PROVIDER ?? "gemini";
  if (providerName !== "gemini" && providerName !== "openai-compatible") {
    throw new Error("Unsupported AI_PROVIDER: " + providerName);
  }

  const outputFile = process.env.REVIEW_OUTPUT_FILE;
  const unavailableFile = process.env.REVIEW_UNAVAILABLE_FILE ?? "/tmp/review-unavailable.json";
  if (outputFile && existsSync(outputFile)) unlinkSync(outputFile);
  if (existsSync(unavailableFile)) unlinkSync(unavailableFile);

  const apiKey = providerName === "gemini" ? process.env.GEMINI_API_KEY : process.env.OPENAI_API_KEY;
  if (!apiKey) {
    const keyName = providerName === "gemini" ? "GEMINI_API_KEY" : "OPENAI_API_KEY";
    const reason = keyName + " is not configured. Add the secret and rerun the review.";
    writeUnavailableMarker(providerName, reason);
    console.warn("::warning::AI review unavailable: " + reason);
    return;
  }

  if (providerName === "openai-compatible" && (!config.model || config.model === "auto")) {
    throw new Error("Set a concrete ai-model when AI_PROVIDER=openai-compatible; dynamic model discovery is currently Gemini-only.");
  }

  let context = process.env.REVIEW_CONTEXT_FILE
    ? readFileSync(process.env.REVIEW_CONTEXT_FILE, "utf8")
    : process.env.REVIEW_CONTEXT;
  if (!context) throw new Error("REVIEW_CONTEXT or REVIEW_CONTEXT_FILE is required");

  const isDeep = process.env.DEEP_REVIEW_MODE === "true";
  if (isDeep) {
    console.warn("Notice: DEEP_REVIEW_MODE is enabled. Proceeding with deep analysis.");
    config.maxFindings = 15;
    config.minimumConfidence = 0.6;
    if (process.env.TRIAGE_REASON) {
      context += "\n\n=== DEEP REVIEW DIRECTIVE ===\nThis PR was flagged as HIGH RISK because: " +
        process.env.TRIAGE_REASON + "\nPerform a deep, thorough security and logic review.\n";
    }
  }

  try {
    const modelCandidates = providerName === "gemini"
      ? await resolveGeminiModelCandidates(apiKey, { deep: isDeep, explicitModel: config.model })
      : config.model;
    const provider = createProvider(providerName, {
      apiKey,
      model: modelCandidates,
      baseUrl: process.env.OPENAI_BASE_URL
    });
    const result = await runReview(provider, loadRules(), context, config);
    const output = JSON.stringify(result, null, 2);
    if (outputFile) writeFileSync(outputFile, output, "utf8");
    else process.stdout.write(output);
  } catch (error: unknown) {
    if (isProviderUnavailable(error)) {
      const message = error instanceof Error ? error.message : "The AI provider could not be reached.";
      writeUnavailableMarker(providerName, "The AI provider is temporarily unavailable: " + message, error);
      console.warn("::warning::AI review unavailable. The workflow will continue without publishing a review.");
      return;
    }
    throw error;
  }
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
