import type { ReviewProvider } from "./provider.js";

interface ChatCompletionResponse {
  choices?: Array<{ message?: { content?: string | Array<{ type?: string; text?: string }> } }>;
  error?: { message?: string };
}

export class OpenAICompatibleProvider implements ReviewProvider {
  private readonly endpoint: string;

  constructor(
    private readonly apiKey: string,
    private readonly model: string,
    baseUrl = "https://api.openai.com/v1"
  ) {
    if (!apiKey) throw new Error("OPENAI_API_KEY is required for the openai-compatible provider");
    if (!model) throw new Error("AI_MODEL is required for the openai-compatible provider");

    const normalizedBaseUrl = baseUrl.trim() || "https://api.openai.com/v1";
    let parsedBaseUrl: URL;
    try {
      parsedBaseUrl = new URL(normalizedBaseUrl);
    } catch {
      throw new Error("OPENAI_BASE_URL must be a valid absolute URL.");
    }

    if (parsedBaseUrl.username || parsedBaseUrl.password) {
      throw new Error("OPENAI_BASE_URL must not contain embedded credentials.");
    }
    const isLoopbackHost = ["localhost", "127.0.0.1", "[::1]"].includes(parsedBaseUrl.hostname);
    if (parsedBaseUrl.protocol !== "https:" && !(parsedBaseUrl.protocol === "http:" && isLoopbackHost)) {
      throw new Error("OPENAI_BASE_URL must use HTTPS; HTTP is allowed only for localhost or loopback testing.");
    }

    let basePath = parsedBaseUrl.pathname;
    while (basePath.endsWith("/")) basePath = basePath.slice(0, -1);
    this.endpoint = parsedBaseUrl.origin + basePath + "/chat/completions";
  }

  async review(input: { system: string; context: string }): Promise<string> {
    const response = await fetch(this.endpoint, {
      method: "POST",
      signal: AbortSignal.timeout(120_000),
      headers: {
        Authorization: "Bearer " + this.apiKey,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: this.model,
        temperature: 0.1,
        messages: [
          { role: "system", content: input.system },
          { role: "user", content: "Repository/PR context:\n" + input.context }
        ]
      })
    });

    const raw = await response.text();
    let payload: ChatCompletionResponse | null;
    try {
      payload = JSON.parse(raw) as ChatCompletionResponse | null;
    } catch {
      const error = new Error("OpenAI-compatible provider returned non-JSON response (HTTP " + response.status + ").") as Error & { status?: number };
      error.status = response.status;
      throw error;
    }

    if (!response.ok) {
      const message = payload && typeof payload === "object" ? payload.error?.message : undefined;
      const error = new Error(message || "OpenAI-compatible provider request failed (HTTP " + response.status + ").") as Error & { status?: number };
      error.status = response.status;
      throw error;
    }
    if (!payload || typeof payload !== "object") {
      throw new Error("OpenAI-compatible provider returned an empty or invalid JSON response.");
    }

    const content = payload.choices?.[0]?.message?.content;
    if (typeof content === "string" && content.trim()) return content;
    if (Array.isArray(content)) {
      const text = content.filter(part => Boolean(part) && part.type === "text" && typeof part.text === "string").map(part => part.text).join("");
      if (text.trim()) return text;
    }
    throw new Error("OpenAI-compatible provider returned an empty assistant response.");
  }
}
