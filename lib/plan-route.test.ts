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

test("tiers are summarized in one call and the selected tier runs the agent loop with one ruling", async context => {
  const previous = process.env.OPENROUTER_API_KEY;
  process.env.OPENROUTER_API_KEY = "test-openrouter";
  context.after(() => {
    if (previous === undefined) delete process.env.OPENROUTER_API_KEY;
    else process.env.OPENROUTER_API_KEY = previous;
  });

  const brief = {
    name: "Garden dinner", type: "Dinner", date: "2027-05-15", time: "18:00",
    guests: 80, budget: 100000, venue: "Garden", notes: "",
    setting: "Mixed", capacity: 89, currency: "INR",
  };
  const draft = {
    schedule: [{ title: "Dinner", offset: 0, duration: 90 }],
    budget: [{ title: "Venue", cents: 12000000 }],
    tasks: [{ title: "Confirm catering", daysBefore: 7 }],
    assumptions: ["Confirm the venue price."],
  };
  const tiers = {
    minimum: { estimatedBudget: 80000, tradeoffs: ["Remove the lounge."] },
    balanced: { estimatedBudget: 100000, tradeoffs: ["Use house decor."] },
    stretch: { estimatedBudget: 115000, tradeoffs: ["Retain a live musician."] },
  };
  const responses = [
    tiers,
    { workstreams: ["Confirm house decor."] },
    { ...draft, budget: [{ title: "Venue", amount: 95000 }] },
    { findings: ["The venue allocation could be reduced."], revision: "Cut the venue allocation." },
    { dispute: { reason: "Covered access is included in that allocation." } },
    { upholdRevision: false, reason: "Keep the covered access." },
  ];
  const messages: { role: string; content: string }[][] = [];
  context.mock.method(globalThis, "fetch", async (_url: string, options: RequestInit) => {
    messages.push(JSON.parse(String(options.body)).messages);
    return Response.json({ choices: [{ message: { content: JSON.stringify(responses.shift()) } }] });
  });
  const compare = await POST(new Request("http://localhost/api/plan", {
    method: "POST", body: JSON.stringify({ brief, draft, mode: "tiers" }),
  }));
  assert.deepEqual(await compare.json(), { tiers, source: "AI" });
  assert.equal(messages.length, 1);
  const chosen = await POST(new Request("http://localhost/api/plan", {
    method: "POST", body: JSON.stringify({ brief, tier: { tier: "balanced", ...tiers.balanced } }),
  }));
  const updates = (await chosen.text()).trim().split("\n").map(line => JSON.parse(line));
  assert.equal(messages.length, 6);
  assert.equal(JSON.parse(messages[1][1].content).selectedScope.name, "Balanced");
  assert.equal(JSON.parse(messages[2][1].content).brief.budget, 100000);
  assert.deepEqual(updates.filter(update => update.finding).map(update => update.finding.agent),
    ["Mastermind", "Workhorse", "Devil’s Advocate", "Workhorse objection", "Mastermind ruling", "Workhorse revision"]);
  assert.equal(updates.at(-1).draft.budget[0].cents, 9500000);
  assert.ok(updates.every(update => !update.error && !update.warning));
});
