import { breakPlan, clock, money, scenarios, validate, type Brief, type BudgetLine, type Draft, type Event, type Scenario } from "./plan";

export function estimateRange(line: BudgetLine) {
  if (line.origin !== "AI-estimated" && line.origin !== "Local estimate" && line.origin !== "Scenario estimate") return;
  return [Math.floor(line.cents * 0.8), Math.ceil(line.cents * 1.2)] as const;
}

export function planHealth(brief: Brief, draft: Draft, tasks: Event["tasks"]) {
  const checks = validate(brief, draft);
  const disruptions = (Object.keys(scenarios) as Scenario[]).map(scenario => breakPlan(brief, draft, scenario));
  return {
    Budget: Math.round(100 * Math.min(1, brief.budget * 100 / Math.max(1, checks.spent))),
    Timeline: Math.round(100 * (draft.schedule.length - checks.conflictingBlocks) / draft.schedule.length),
    Capacity: brief.capacity === null ? null : Math.round(100 * Math.min(1, brief.capacity / brief.guests)),
    "Risk readiness": tasks.length ? Math.round(100 * tasks.filter(task => task.done).length / tasks.length) : null,
    Resilience: Math.round(100 * disruptions.filter(({ brief, validation }) =>
      brief.capacity !== null && validation.issues.length === 0,
    ).length / disruptions.length),
  };
}

const vendorRoles = [
  { name: "Caterer", match: /cater|food|drink|meal|dinner|dietary|beverage|refreshment/i, request: "Please quote per person and confirm dietary options, staffing, and service timing." },
  { name: "Venue", match: /venue|site|capacity|space|load.in|access/i, request: "Please confirm availability, capacity, access hours, and what the venue fee includes." },
  { name: "Decorator", match: /decor|floral|styling|flowers|backdrop/i, request: "Please itemize décor, setup, removal, and any venue requirements." },
];

export function vendorBriefs(event: Event & { draft: Draft }) {
  const { brief, draft } = event;
  const schedule = [...draft.schedule].sort((a, b) => a.offset - b.offset);
  return vendorRoles.map(role => {
    const budgetLines = draft.budget.filter(line => role.match.test(line.title));
    const amount = budgetLines.reduce((total, line) => total + line.cents, 0);
    const activities = schedule.filter(item => role.match.test(item.title));
    const completed = event.tasks.filter(task => task.done && role.match.test(task.title));
    const lines = [
      "Hi! Could you send an itemized quote for " + brief.name + " (" + brief.type + ")?",
      "Date: " + brief.date + " · Start: " + brief.time + " (event local time)",
      "Venue: " + brief.venue,
      "Headcount: " + brief.guests + (event.final ? " on our finalized plan" : " planned"),
      "Overall event budget cap: " + money(brief.budget * 100, brief.currency),
      ...(budgetLines.length ? ["Budget allocation for matching items: " + money(amount, brief.currency) + " (planning estimate)"] : []),
      ...activities.slice(0, 3).map(item => clock(brief.time, item.offset) + " " + item.title),
      ...completed.slice(0, 3).map(task => "Completed planning task: " + task.title),
      role.request,
    ];
    return { name: role.name, message: lines.join("\n") };
  });
}
