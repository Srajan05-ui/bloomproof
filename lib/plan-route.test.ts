import assert from "node:assert/strict";
import { test } from "node:test";
import { POST } from "../app/api/plan/route";
import { draftSchema } from "./plan";

test("invalid Workhorse responses use a disclosed fallback and continue to live review", async context => {
  context.mock.method(console, "warn", () => {});
  const keys = { OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY, GROQ_API_KEY: process.env.GROQ_API_KEY };
  process.env.OPENROUTER_API_KEY = "test-openrouter";
  process.env.GROQ_API_KEY = "test-groq";
  context.after(() => {
    for (const [name, key] of Object.entries(keys)) {
      if (key === undefined) delete process.env[name];
      else process.env[name] = key;
    }
  });

  const attempts: string[] = [];
  context.mock.method(globalThis, "fetch", async (url: string, options: RequestInit) => {
    const instruction: string = JSON.parse(String(options.body)).messages[0].content;
    const stage = instruction.includes("Mastermind:") ? "Mastermind"
      : instruction.includes("Devil’s Advocate:") ? "Advocate" : "Workhorse";
    attempts.push(stage + " " + new URL(url).hostname);
    const content = stage === "Mastermind" ? { workstreams: ["Arrange catering."] }
      : stage === "Advocate" ? { findings: ["Confirm covered access."] }
      : { schedule: [] };
    return Response.json({ choices: [{ message: { content: JSON.stringify(content) } }] });
  });

  const response = await POST(new Request("http://localhost/api/plan", {
    method: "POST",
    body: JSON.stringify({
      name: "Garden wedding", type: "Wedding", date: "2027-05-15", time: "18:00",
      guests: 80, budget: 160000, venue: "Garden", notes: "",
      setting: "Mixed", capacity: 89, currency: "INR",
    }),
  }));
  const updates = (await response.text()).trim().split("\n").map(line => JSON.parse(line));
  assert.deepEqual(attempts, ["Mastermind openrouter.ai", "Workhorse openrouter.ai", "Workhorse api.groq.com", "Advocate openrouter.ai"]);
  assert.deepEqual(updates.filter(update => update.finding).map(update => update.finding.agent),
    ["Mastermind", "Workhorse fallback", "Devil’s Advocate"]);
  assert.ok(draftSchema.safeParse(updates.at(-1).draft).success);
  assert.ok(updates.every(update => !update.error));

  attempts.length = 0;
  const savedDraft = draftSchema.parse(updates.at(-1).draft);
  const retry = await POST(new Request("http://localhost/api/plan", {
    method: "POST",
    body: JSON.stringify({ brief: {
      name: "Garden wedding", type: "Wedding", date: "2027-05-15", time: "18:00",
      guests: 80, budget: 160000, venue: "Garden", notes: "",
      setting: "Mixed", capacity: 89, currency: "INR",
    }, draft: savedDraft }),
  }));
  const retries = (await retry.text()).trim().split("\n").map(line => JSON.parse(line));
  assert.deepEqual(attempts, ["Advocate openrouter.ai"]);
  assert.deepEqual(retries.at(-1).draft, savedDraft);
  assert.equal(retries.at(-1).warning, undefined);
});
