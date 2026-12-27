import { GeminiProvider } from "./gemini.js";
import { OpenAICompatibleProvider } from "./openai-compatible.js";
import type { ReviewProvider } from "./provider.js";

export function createProvider(
  name: string,
  options: { apiKey?: string; model: string | string[]; baseUrl?: string }
): ReviewProvider {
  const model = Array.isArray(options.model) ? options.model[0] : options.model;
  switch (name) {
    case "gemini":
      return new GeminiProvider(options.apiKey ?? "", options.model);
    case "openai-compatible":
      return new OpenAICompatibleProvider(options.apiKey ?? "", model, options.baseUrl);
    default:
      throw new Error(`Unsupported AI_PROVIDER: ${name}`);
  }
}
