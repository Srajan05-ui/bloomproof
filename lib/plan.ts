import { z } from "zod";

const title = z.string().trim().min(1, "Enter a name or title.").max(120);
const time = z.iso.time({ precision: -1 });
export const briefSchema = z.object({
  name: title, type: title, date: z.iso.date(), time,
  guests: z.number().int().min(1).max(100000),
  budget: z.number().int().min(1).max(1000000000),
  venue: title, notes: z.string().max(1500),
  setting: z.enum(["Outdoor", "Indoor", "Mixed"]),
  capacity: z.number().int().min(1).max(100000).nullable(),
  currency: z.enum(["INR", "USD", "EUR", "GBP"]),
});
export const draftSchema = z.object({
  schedule: z.array(z.object({ title, offset: z.number().int().min(-360).max(1200), duration: z.number().int().min(1).max(720) })).min(1).max(20),
  budget: z.array(z.object({
    title, cents: z.number().int().min(0).max(100000000000),
    origin: z.enum(["Benchmark", "AI-estimated", "User-given", "Local estimate", "Scenario estimate"]).optional(),
  })).min(1).max(20),
  tasks: z.array(z.object({ title, daysBefore: z.number().int().min(0).max(365) })).min(1).max(20),
  assumptions: z.array(z.string().max(300)).min(1).max(8),
});
export const taskSchema = z.object({ id: z.string(), title, date: z.iso.date(), time: time.or(z.literal("")), done: z.boolean() });
const findings = z.array(z.object({ agent: z.string(), items: z.array(z.string()) }));
export const eventSchema = z.object({
  id: z.string(), brief: briefSchema, draft: draftSchema.nullable(),
  tasks: z.array(taskSchema), source: z.enum(["Local", "Sample", "AI", "Gemini"]),
  findings, final: z.boolean(), stale: z.boolean(), reviewWarning: z.string().optional(),
});
export type Brief = z.infer<typeof briefSchema>;
export type Draft = z.infer<typeof draftSchema>;
export type BudgetLine = Draft["budget"][number];
export type Task = z.infer<typeof taskSchema>;
export type Event = z.infer<typeof eventSchema>;

export function dateKey(date: Date) {
  const pad = (value: number) => String(value).padStart(2, "0");
  return [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join("-");
}

export function shiftDate(date: string, days: number) {
  const shifted = new Date(date + "T12:00:00");
  shifted.setDate(shifted.getDate() + days);
  return dateKey(shifted);
}

export function money(cents: number, currency: Brief["currency"]) {
  return new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en", {
    style: "currency", currency, maximumFractionDigits: cents % 100 ? 2 : 0,
  }).format(cents / 100);
}

export function minuteOfDay(time: string) {
  const [hour, minute] = time.split(":").map(Number);
  return hour * 60 + minute;
}

export function clock(start: string, offset: number) {
  const minutes = minuteOfDay(start) + offset;
  const days = Math.floor(minutes / 1440);
  const normalized = ((minutes % 1440) + 1440) % 1440;
  const hours = String(Math.floor(normalized / 60)).padStart(2, "0");
  const rest = String(normalized % 60).padStart(2, "0");
  return hours + ":" + rest + (days < 0 ? " (prev. day)" : days > 0 ? " (next day)" : "");
}

export function validate(brief: Brief, draft: Draft) {
  const spent = draft.budget.reduce((sum, item) => sum + item.cents, 0);
  const remaining = brief.budget * 100 - spent;
  const issues: string[] = [];
  if (remaining < 0) issues.push("Over budget by " + money(-remaining, brief.currency) + ".");
  if (brief.capacity !== null && brief.guests > brief.capacity) {
    issues.push("Guest count exceeds the stated venue capacity by " + (brief.guests - brief.capacity) + ".");
  }
  const conflicting = new Set<number>();
  const sorted = [...draft.schedule].sort((a, b) => a.offset - b.offset);
  sorted.forEach((item, index) => {
    for (let next = index + 1; next < sorted.length; next += 1) {
      const other = sorted[next];
      if (other.offset >= item.offset + item.duration) break;
      issues.push(item.title + " overlaps with " + other.title + ".");
      conflicting.add(index);
      conflicting.add(next);
    }
  });
  return { spent, remaining, issues, conflictingBlocks: conflicting.size };
}

export function localDraft(brief: Brief): Draft {
  const dinner = /dinner|wedding|gala|party/i.test(brief.type);
  const cents = brief.budget * 100;
  const budget = [
    { title: "Venue & setup", cents: Math.floor(cents * .30) },
    { title: "Food & drinks", cents: Math.floor(cents * .35) },
    { title: "Production & staffing", cents: Math.floor(cents * .15) },
    { title: "Florals & details", cents: Math.floor(cents * .10) },
  ];
  return {
    budget: [...budget, { title: "Contingency", cents: cents - budget.reduce((n, item) => n + item.cents, 0) }].map(item => ({ ...item, origin: "Local estimate" })),
    schedule: [
      { title: "Venue setup & vendor check-in", offset: -90, duration: 75 },
      { title: "Guest arrival & welcome", offset: 0, duration: 30 },
      { title: dinner ? "Dinner service" : "Main program", offset: 30, duration: 90 },
      { title: dinner ? "Dessert & toasts" : "Networking & refreshments", offset: 120, duration: 45 },
      { title: "Guest departure & breakdown", offset: 165, duration: 45 },
    ],
    tasks: [
      { title: "Confirm venue access and capacity", daysBefore: 21 },
      { title: "Collect vendor quotes", daysBefore: 14 },
      { title: "Confirm RSVPs and dietary needs", daysBefore: 7 },
      { title: "Share run of show with suppliers", daysBefore: 2 },
    ],
    assumptions: [
      "Budget allocations are estimates. Confirm quotes and fees before booking.",
      brief.capacity === null ? "Venue capacity is unknown. Confirm it before inviting guests." : "Capacity is based on the figure supplied in the brief.",
      brief.setting === "Indoor" ? "Confirm covered access and vendor load-in." : "Confirm a covered backup and a weather decision deadline.",
    ],
  };
}

export function toTasks(brief: Brief, draft: Draft): Task[] {
  return draft.tasks.map(task => ({
    id: crypto.randomUUID(), title: task.title,
    date: shiftDate(brief.date, -task.daysBefore), time: "", done: false,
  }));
}

export const scenarios = { rain: "Rain", budget: "Budget cut 20%", guests: "Guests up 25%" } as const;
export type Scenario = keyof typeof scenarios;

export function breakPlan(brief: Brief, draft: Draft, scenario: Scenario) {
  const next = { ...brief };
  const plan = structuredClone(draft);
  let note: string;
  if (scenario === "budget") {
    next.budget = Math.max(1, Math.floor(next.budget * .8));
    note = "The available budget falls by 20% before whole-unit rounding. Existing estimates are held so you can see the funding gap and decide what to trim.";
  } else if (scenario === "guests") {
    next.guests = Math.ceil(next.guests * 1.25);
    const variable = plan.budget.filter(item => /food|drink|cater|beverage|meal|refreshment/i.test(item.title));
    for (const item of variable) {
      item.cents = Math.round(item.cents * next.guests / brief.guests);
      item.origin = "Scenario estimate";
    }
    note = variable.length
      ? "Guest count rounds up and food and beverage estimates scale with attendance. Other estimates are held."
      : "Guest count rounds up. The budget has no named food or beverage line to scale, so review variable costs separately.";
  } else if (brief.setting !== "Indoor") {
    next.venue = "Covered backup (unconfirmed)";
    next.capacity = null;
    next.setting = "Indoor";
    const first = Math.min(...plan.schedule.map(item => item.offset));
    plan.schedule.unshift({ title: "Weather call & covered setup", offset: first - 30, duration: 30 });
    plan.budget.push({ title: "Estimated rain contingency", cents: Math.round(brief.budget * 100 * .08), origin: "Scenario estimate" });
    note = "Allow 30 minutes for the weather call and budget an estimated 8% for cover. Verify the backup location, its capacity, and actual costs.";
  } else {
    plan.schedule.unshift({ title: "Check covered entry and arrival route", offset: Math.min(...plan.schedule.map(item => item.offset)) - 15, duration: 15 });
    note = "The indoor location stays in use. Allow 15 minutes to check arrival routes and covered access.";
  }
  return { brief: next, draft: plan, note, validation: validate(next, plan) };
}
