import { readFileSync, writeFileSync } from "node:fs";
import { loadConfig, loadRules } from "./config.js";
import { createProvider } from "./providers/registry.js";
import { runReview } from "./review.js";
import { resolveGeminiModelCandidates } from "./models.js";

async function main() {
  const config = loadConfig();
  const providerName = process.env.AI_PROVIDER ?? "gemini";
  if (providerName !== "gemini" && providerName !== "openai-compatible") {
    throw new Error(`Unsupported AI_PROVIDER: ${providerName}`);
  }

  const apiKey = providerName === "gemini"
    ? process.env.GEMINI_API_KEY
    : process.env.OPENAI_API_KEY;

  if (!apiKey) {
    const keyName = providerName === "gemini" ? "GEMINI_API_KEY" : "OPENAI_API_KEY";
    console.warn(`Notice: ${keyName} is not configured for AI_PROVIDER=${providerName}. Skipping review execution.`);
    return;
  }

  if (providerName === "openai-compatible" && (!config.model || config.model === "auto")) {
    throw new Error("Set a concrete ai-model when AI_PROVIDER=openai-compatible; dynamic model discovery is currently Gemini-only.");
  }

  const isDeep = process.env.DEEP_REVIEW_MODE === "true";
  const modelCandidates = providerName === "gemini"
    ? await resolveGeminiModelCandidates(apiKey, { deep: isDeep, explicitModel: config.model })
    : config.model;

  const provider = createProvider(providerName, {
    apiKey,
    model: modelCandidates,
    baseUrl: process.env.OPENAI_BASE_URL
  });

  let context = process.env.REVIEW_CONTEXT_FILE
    ? readFileSync(process.env.REVIEW_CONTEXT_FILE, "utf8")
    : process.env.REVIEW_CONTEXT;
  if (!context) throw new Error("REVIEW_CONTEXT or REVIEW_CONTEXT_FILE is required");

  if (isDeep) {
    console.warn("Notice: DEEP_REVIEW_MODE is enabled. Proceeding with deep analysis.");
    config.maxFindings = 15;
    config.minimumConfidence = 0.6;

    if (process.env.TRIAGE_REASON) {
      context += `\n\n=== DEEP REVIEW DIRECTIVE ===\nThis PR was flagged as HIGH RISK because: ${process.env.TRIAGE_REASON}\nPerform a deep, thorough security and logic review.\n`;
    }
  }

  try {
    const result = await runReview(provider, loadRules(), context, config);
    const output = JSON.stringify(result, null, 2);
    const outputFile = process.env.REVIEW_OUTPUT_FILE;

    if (outputFile) {
      writeFileSync(outputFile, output, "utf8");
    } else {
      process.stdout.write(output);
    }
  } catch (error: unknown) {
    const status = (error as { status?: number })?.status;
    if (status === 503 || status === 429) {
      console.warn(`Notice: AI review provider temporarily unavailable (${status}). Skipping review for this run.`);
      return;
    }
    throw error;
  }
}

main().catch(error => { console.error(error); process.exit(1); });
