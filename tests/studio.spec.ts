import { test, expect } from "@playwright/test";

test("sample stress tests, validation, finalization and reopening", async ({ page }) => {
  const scriptErrors: string[] = [];
  page.on("pageerror", error => scriptErrors.push(error.message));
  await page.goto("/");
  const stress = page.locator("#break-it");
  await stress.getByRole("button", { name: "Rain", exact: true }).click();
  await expect(stress.getByText("Covered backup (unconfirmed)", { exact: true })).toBeVisible();
  await stress.getByRole("button", { name: "Budget cut 20%" }).click();
  await expect(stress.getByText("Over budget by ₹32,000.")).toBeVisible();
  await stress.getByRole("button", { name: "Guests up 25%" }).click();
  await expect(stress.getByText("Guest count exceeds the stated venue capacity by 10.")).toBeVisible();
  await stress.getByRole("button", { name: "Return to original" }).click();
  await expect(stress.getByRole("table")).toHaveCount(0);
  const studio = page.locator("#studio");
  await studio.getByRole("button", { name: "Load sample event" }).click();
  await studio.getByRole("button", { name: "Edit schedule and budget" }).click();
  await studio.getByLabel("Offset (min)").nth(1).fill("-70");
  await studio.getByRole("button", { name: "Save and validate" }).click();
  await expect(studio.getByText("Venue setup & vendor check-in overlaps with Guest arrival & welcome.")).toBeVisible();
  await expect(studio.getByRole("button", { name: "Finalize plan" })).toBeDisabled();
  await studio.getByRole("button", { name: "Edit schedule and budget" }).click();
  await studio.getByLabel("Offset (min)").nth(1).fill("0");
  await studio.getByRole("button", { name: "Save and validate" }).click();
  await studio.getByRole("button", { name: "Finalize plan" }).click();
  await expect(studio.locator(".finalized")).toHaveText("✓ Finalized");
  await page.reload();
  await studio.getByLabel("Saved events").selectOption("sample");
  await expect(studio.locator(".finalized")).toHaveText("✓ Finalized");
  expect(scriptErrors).toEqual([]);
});

test("event form, AI fallback, calendar task CRUD and event editing", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const studio = page.locator("#studio");
  await studio.getByLabel("Event name").fill("Design Meetup");
  await studio.getByLabel("Event date").fill("2027-04-17");
  await studio.getByLabel("Guest count").fill("40");
  await studio.getByLabel("Budget", { exact: true }).fill("80000");
  await studio.getByLabel("Venue", { exact: true }).fill("Palm Hall");
  await studio.getByRole("button", { name: "Create event" }).click();
  await studio.getByRole("button", { name: "Generate with AI" }).click();
  await expect(studio.getByRole("alert")).toHaveText(/AI generation is not configured/);
  await studio.getByRole("button", { name: "Generate local plan" }).click();
  await expect(studio.getByRole("heading", { name: "Run of show" })).toBeVisible();
  const calendar = page.locator("#calendar");
  await expect(calendar.getByText("Design Meetup", { exact: true })).toBeVisible();
  await calendar.getByRole("button", { name: "Next month" }).click();
  await expect(calendar.getByRole("heading", { name: "May 2027" })).toBeVisible();
  await calendar.getByRole("button", { name: "Previous month" }).click();
  await calendar.getByRole("button", { name: "2027-04-17, scheduled" }).click();
  await calendar.getByRole("button", { name: "Add task" }).click();
  await calendar.getByLabel("Task title").fill("Check projector");
  await calendar.getByLabel("Task time").fill("15:00");
  await calendar.getByRole("button", { name: "Save task" }).click();
  await expect(studio.getByRole("checkbox", { name: /Check projector/ })).toBeVisible();
  const reminder = calendar.getByRole("link", { name: "Share reminder on WhatsApp" });
  await expect(reminder).toHaveAttribute("target", "_blank");
  const url = new URL((await reminder.getAttribute("href"))!);
  expect(url.origin).toBe("https://wa.me");
  expect(url.searchParams.get("text")).toBe(
    "Bloomproof task reminder\nEvent: Design Meetup\nTask: Check projector\nDue: Saturday, April 17, 2027 at 15:00",
  );
  await calendar.getByRole("checkbox", { name: /Check projector/ }).check();
  await expect(reminder).toHaveCount(0);
  await expect(studio.getByRole("checkbox", { name: /Check projector/ })).toBeChecked();
  await calendar.getByRole("button", { name: "Edit", exact: true }).click();
  await calendar.getByLabel("Task title").fill("Check microphone");
  await calendar.getByRole("button", { name: "Save task" }).click();
  await expect(studio.getByRole("checkbox", { name: /Check microphone/ })).toBeChecked();
  await calendar.getByRole("button", { name: "Edit", exact: true }).click();
  await calendar.getByRole("button", { name: "Delete task" }).click();
  await expect(studio.getByRole("checkbox", { name: /Check microphone/ })).toHaveCount(0);
  await studio.getByRole("button", { name: "Edit event" }).click();
  await studio.getByLabel("Guest count").fill("41");
  await studio.getByRole("button", { name: "Save event details" }).click();
  await expect(studio.getByText("The event brief changed.", { exact: false })).toBeVisible();
  await studio.getByRole("button", { name: "Delete event" }).click();
  await studio.getByRole("button", { name: "Delete permanently" }).click();
  await expect(studio.getByRole("heading", { name: "Create an event" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("keeps a draft with an incomplete review visible and blocks finalization", async ({ page }) => {
  const warning = "Devil’s Advocate could not finish the review. The Workhorse draft is saved.";
  await page.route("**/api/plan", route => route.fulfill({
    contentType: "application/x-ndjson",
    body: [
      { finding: { agent: "Mastermind", items: ["Plan the welcome."] } },
      { finding: { agent: "Workhorse", items: ["Drafted the welcome."] } },
      { warning, draft: {
        schedule: [{ title: "Welcome", offset: 0, duration: 30 }],
        budget: [{ title: "Venue", cents: 10000 }],
        tasks: [{ title: "Confirm access", daysBefore: 1 }],
        assumptions: ["Confirm the venue price."],
      } },
    ].map(update => JSON.stringify(update)).join("\n") + "\n",
  }));
  await page.goto("/#studio");
  const studio = page.locator("#studio");
  await studio.getByRole("button", { name: "Load sample event" }).click();
  await studio.getByRole("button", { name: "Generate with AI" }).click();
  await expect(studio.getByText(warning)).toBeVisible();
  await expect(studio.getByText("Review incomplete")).toBeVisible();
  await expect(studio.getByRole("button", { name: "Finalize plan" })).toBeDisabled();
  await page.reload();
  await studio.getByLabel("Saved events").selectOption("sample");
  await expect(studio.getByText(warning)).toBeVisible();
  await page.route("**/api/plan", route => {
    const { brief, draft } = route.request().postDataJSON();
    expect(brief.name).toBe("The Garden Table");
    expect(draft.schedule[0].title).toBe("Welcome");
    return route.fulfill({
      contentType: "application/x-ndjson",
      body: [
        { finding: { agent: "Devil’s Advocate", items: ["Confirm the venue price."] } },
        { draft },
      ].map(update => JSON.stringify(update)).join("\n") + "\n",
    });
  });
  await studio.getByRole("button", { name: "Retry AI review" }).click();
  await expect(studio.getByText(warning)).toHaveCount(0);
  await expect(studio.getByRole("button", { name: "Finalize plan" })).toBeEnabled();
});

test("over-budget plans show tier estimates and generate only the selected scope", async ({ page }) => {
  const requests: (string | undefined)[] = [];
  await page.route("**/api/plan", async route => {
    const input = route.request().postDataJSON();
    requests.push(input.mode ?? input.tier?.tier);
    if (input.mode === "tiers") {
      await route.fulfill({ json: { tiers: {
        minimum: { estimatedBudget: 90000, tradeoffs: ["Skip the live band."] },
        balanced: { estimatedBudget: 140000, tradeoffs: ["Use the venue’s furniture."] },
        stretch: { estimatedBudget: 170000, tradeoffs: ["Keep the live band."] },
      } } });
      return;
    }
    expect(input.tier.tier).toBe("balanced");
    expect(input.brief.budget).toBe(160000);
    await route.fulfill({
      contentType: "application/x-ndjson",
      body: JSON.stringify({ draft: {
        schedule: [{ title: "Welcome", offset: 0, duration: 30 }],
        budget: [{ title: "Venue", cents: 14000000 }],
        tasks: [{ title: "Confirm house furniture", daysBefore: 1 }],
        assumptions: ["Confirm the venue price."],
      } }) + "\n",
    });
  });
  await page.goto("/#studio");
  const studio = page.locator("#studio");
  await studio.getByRole("button", { name: "Load sample event" }).click();
  await expect(studio.getByRole("button", { name: "Compare budget tiers" })).toHaveCount(0);
  await studio.getByRole("button", { name: "Edit schedule and budget" }).click();
  await studio.getByLabel("Amount (INR)").first().fill("70000");
  await studio.getByRole("button", { name: "Save and validate" }).click();
  await studio.getByRole("button", { name: "Compare budget tiers" }).click();
  await expect(studio.getByText("₹10,000 above your budget")).toBeVisible();
  expect(requests).toEqual(["tiers"]);
  await studio.getByRole("button", { name: "Plan Balanced" }).click();
  await expect(studio.getByText("Selected budget tier")).toBeVisible();
  await expect(studio.getByRole("button", { name: "Finalize plan" })).toBeEnabled();
  expect(requests).toEqual(["tiers", "balanced"]);
});

test("shows health changes, cost provenance, and a prefilled vendor brief", async ({ page }) => {
  await page.goto("/#studio");
  const studio = page.locator("#studio");
  await studio.getByRole("button", { name: "Load sample event" }).click();
  const health = studio.getByRole("region", { name: "Plan Health" });
  await expect(health.getByRole("meter", { name: "Budget" })).toHaveAttribute("value", "100");
  await expect(studio.getByText("Local estimate").first()).toBeVisible();
  await expect(studio.getByText(/Illustrative range/).first()).toBeVisible();
  await studio.getByRole("button", { name: "Edit schedule and budget" }).click();
  await studio.getByLabel("Amount (INR)").first().fill("49000");
  await studio.getByRole("button", { name: "Save and validate" }).click();
  await expect(studio.getByText("User-given")).toBeVisible();
  await expect(health.getByRole("meter", { name: "Budget" })).toHaveAttribute("value", "99");

  const stress = page.locator("#break-it");
  await stress.getByRole("button", { name: "Guests up 25%" }).click();
  await expect(stress.getByText("Plan health change")).toBeVisible();
  await expect(stress.getByText("100 → 90")).toBeVisible();

  await studio.getByRole("button", { name: "Generate vendor briefs" }).click();
  await expect(studio.getByRole("textbox", { name: "Caterer brief" })).toHaveValue(/Headcount: 80 planned/);
  const share = studio.getByRole("link", { name: "Share Caterer brief on WhatsApp" });
  const url = new URL((await share.getAttribute("href"))!);
  expect(url.origin).toBe("https://wa.me");
  expect(url.searchParams.get("text")).toContain("Overall event budget cap: ₹1,60,000");
});
