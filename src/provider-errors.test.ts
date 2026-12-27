import assert from "node:assert/strict";
import test from "node:test";
import { isProviderUnavailable } from "./provider-errors.js";

test("recognizes typed provider HTTP outage statuses", () => {
  for (const status of [408, 425, 429, 500, 502, 503, 504, 529]) {
    assert.equal(isProviderUnavailable(Object.assign(new Error("provider failed"), { status })), true);
  }
});

test("recognizes explicit HTTP status text", () => {
  assert.equal(isProviderUnavailable(new Error("Request failed with HTTP 503 Service Unavailable")), true);
  assert.equal(isProviderUnavailable(new Error("status: 429 Too Many Requests")), true);
});

test("does not treat unrelated numbers in parser errors as provider outages", () => {
  assert.equal(isProviderUnavailable(new SyntaxError("Unexpected token at character 503")), false);
  assert.equal(isProviderUnavailable(new Error("configuration failed on line 429")), false);
  assert.equal(isProviderUnavailable(new Error("HTTP 403 Forbidden")), false);
});

test("recognizes network errors and unavailable model responses", () => {
  assert.equal(isProviderUnavailable(new Error("fetch failed: ECONNRESET")), true);
  assert.equal(isProviderUnavailable(new Error("model is not supported by this endpoint")), true);
});

test("recognizes retired model IDs returned as HTTP 404", () => {
  const error = Object.assign(
    new Error("models/gemini-2.5-pro: [404 Not Found] This model models/gemini-2.5-pro is no longer available to new users."),
    { status: 404 }
  );
  assert.equal(isProviderUnavailable(error), true);
});
