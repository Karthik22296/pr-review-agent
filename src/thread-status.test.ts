import assert from "node:assert/strict";
import test from "node:test";
import { classifyResolutionReply, latestResolutionReplyStatus } from "./thread-status.js";

test("accepts explicit resolution confirmations and dispositions", () => {
  for (const reply of [
    "Fixed",
    "Fixed in abc1234",
    "I fixed this",
    "Resolved",
    "This is addressed",
    "Implemented the fix",
    "No longer applies",
    "Not reproducible",
    "Won't fix",
    "Will not fix",
    "Duplicate of #12"
  ]) {
    assert.equal(classifyResolutionReply(reply), "resolved", reply);
  }
});

test("does not resolve negated, future, question, or incidental wording", () => {
  for (const reply of [
    "I haven't fixed this yet",
    "This wasn't resolved",
    "Will be fixed in a follow-up",
    "Should be addressed before merge",
    "Is this fixed?",
    "Not a duplicate",
    "This is not\nfixed",
    "This creates a duplicate entry",
    "That's how it's currently implemented",
    "The issue might be resolved later"
  ]) {
    assert.notEqual(classifyResolutionReply(reply), "resolved", reply);
  }
});

test("later unresolved replies override earlier resolution replies", () => {
  assert.equal(latestResolutionReplyStatus([
    { body: "Fixed in abc1234", created_at: "2026-01-01T10:00:00Z" },
    { body: "Not fixed after rebase", created_at: "2026-01-01T11:00:00Z" }
  ]), "unresolved");
});

test("latest status-changing reply wins while generic replies are ignored", () => {
  assert.equal(latestResolutionReplyStatus([
    { body: "Still open", created_at: "2026-01-01T10:00:00Z" },
    { body: "Thanks for checking", created_at: "2026-01-01T10:30:00Z" },
    { body: "Fixed in abc1234", created_at: "2026-01-01T11:00:00Z" }
  ]), "resolved");
});

test("does not classify descriptive prose or questions as resolution", () => {
  assert.equal(classifyResolutionReply("That's how it's currently implemented."), undefined);
  assert.equal(classifyResolutionReply("Is this addressed now?"), undefined);
});
