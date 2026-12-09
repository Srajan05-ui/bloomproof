import { test } from "node:test";
import assert from "node:assert/strict";
import { breakPlan, clock, localDraft, shiftDate, validate, type Brief } from "./plan";

const brief: Brief = {
  name: "Garden dinner", type: "Dinner", date: "2028-03-01", time: "18:00",
  guests: 80, budget: 160001, currency: "INR", venue: "Garden", setting: "Outdoor",
  capacity: 90, notes: "",
};

test("local allocation reconciles exactly, including rounding", () => {
  const draft = localDraft(brief);
  assert.equal(validate(brief, draft).spent, 16000100);
  assert.equal(validate(brief, draft).remaining, 0);
  assert.deepEqual(validate(brief, draft).issues, []);
});

test("overlap checks report nested conflicts and allow adjacent activities", () => {
  const draft = localDraft(brief);
  draft.schedule = [
    { title: "A", offset: 0, duration: 60 }, { title: "B", offset: 10, duration: 15 },
    { title: "C", offset: 25, duration: 15 }, { title: "D", offset: 60, duration: 5 },
  ];
  assert.deepEqual(validate(brief, draft).issues, ["A overlaps with B.", "A overlaps with C."]);
});

test("rain, reduced budget and increased attendance preserve the original", () => {
  const draft = localDraft(brief);
  const snapshot = structuredClone({ brief, draft });
  const rain = breakPlan(brief, draft, "rain");
  assert.match(rain.brief.venue, /Covered backup/);
  assert.equal(rain.draft.schedule[0].offset, -120);
  assert.equal(rain.validation.remaining, -1280008);
  const indoor = breakPlan({ ...brief, setting: "Indoor" }, draft, "rain");
  assert.equal(indoor.brief.venue, brief.venue);
  assert.equal(indoor.validation.remaining, 0);
  const reduced = breakPlan(brief, draft, "budget");
  assert.equal(reduced.brief.budget, 128000);
  assert.equal(reduced.validation.spent, 16000100);
  assert.equal(reduced.validation.remaining, -3200100);
  const guests = breakPlan(brief, draft, "guests");
  assert.equal(guests.brief.guests, 100);
  assert.equal(guests.draft.budget[1].cents, Math.round(draft.budget[1].cents * 1.25));
  assert.ok(guests.validation.issues.some(issue => issue.includes("capacity by 10")));
  assert.deepEqual({ brief, draft }, snapshot);
});

test("calendar date shifts and schedule offsets cross day boundaries", () => {
  assert.equal(shiftDate("2028-03-01", -1), "2028-02-29");
  assert.equal(clock("00:15", -30), "23:45 (prev. day)");
  assert.equal(clock("23:50", 30), "00:20 (next day)");
});

test("local budget tiers preserve essential costs and only cut identified extras", async () => {
  const { localBudgetTiers } = await import("./budget-tiers");
  const tiers = localBudgetTiers([
    { title: "Catering and venue", cents: 15500000 },
    { title: "Premium decor", cents: 3000000 },
    { title: "Photo booth", cents: 1000000 },
  ]);
  assert.equal(tiers.minimum.estimatedBudget, 155000);
  assert.equal(tiers.balanced.estimatedBudget, 165000);
  assert.equal(tiers.stretch.estimatedBudget, 195000);
});
