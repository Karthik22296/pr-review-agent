import assert from "node:assert/strict";
import test from "node:test";
import { OpenAICompatibleProvider } from "./openai-compatible.js";

test("uses OpenAI default endpoint when base URL is blank", async () => {
  const originalFetch = globalThis.fetch;
  let requestedUrl = "";
  try {
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      requestedUrl = String(input);
      return new Response(JSON.stringify({ choices: [{ message: { content: "review result" } }] }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }) as typeof fetch;

    const provider = new OpenAICompatibleProvider("test-key", "test-model", "  ");
    assert.equal(await provider.review({ system: "system", context: "context" }), "review result");
    assert.equal(requestedUrl, "https://api.openai.com/v1/chat/completions");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("rejects remote HTTP endpoints to protect the API key", () => {
  assert.throws(
    () => new OpenAICompatibleProvider("test-key", "test-model", "http://api.example.com/v1"),
    /must use HTTPS/
  );
});

test("allows HTTP only for loopback development endpoints", () => {
  assert.doesNotThrow(
    () => new OpenAICompatibleProvider("test-key", "test-model", "http://localhost:1234/v1")
  );
});

test("preserves HTTP status when error response JSON is null", async () => {
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = (async () => new Response("null", { status: 503 })) as typeof fetch;
    const provider = new OpenAICompatibleProvider("test-key", "test-model");
    await assert.rejects(
      provider.review({ system: "system", context: "context" }),
      error => (error as Error & { status?: number }).status === 503
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});
