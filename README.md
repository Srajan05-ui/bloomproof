# Bloomproof

**An AI event-planning studio that drafts, reviews, and stress-tests your plan.**

Enter an event type, date, venue, guest count, and budget. Three AI agents turn that brief into a run of show, budget breakdown, and checklist. Bloomproof checks the numbers and timing in code, then lets you see what happens if it rains, the budget shrinks, or more guests show up.

[**Open the live studio**](https://bloomproof-gold.vercel.app/#studio) · [Try Break It](https://bloomproof-gold.vercel.app/#break-it) · [Run locally](#run-locally)

![Bloomproof homepage with its garden-table hero and studio navigation](docs/screenshots/home.webp)

Built for **PromptWars × Syntax Squad — The Agent Trio (AI Event Planner)**.

## Try the demo

1. Open the studio and select **Load sample event** to open *The Garden Table*, an 80-guest outdoor dinner with a ₹1,60,000 budget.
2. Select **Generate with AI** to watch the agents map the work, draft the plan, and review it. Or use the sample plan or **Generate local plan** to explore without any API keys.
3. Open **Break It** and select **Guests up 25%**. Compare the original 80-guest plan with the 100-guest scenario, including the catering estimate and venue capacity warning.
4. Open the **Calendar**, select a date with an unfinished task, and choose **Share reminder on WhatsApp**. WhatsApp opens with the reminder filled in and lets you choose who receives it.

## How the agents work

| Agent | Responsibility |
| --- | --- |
| **Mastermind** | Breaks the event brief into concrete workstreams for Workhorse. |
| **Workhorse** | Produces the schedule, budget breakdown, checklist, and assumptions. |
| **Devil’s Advocate** | Reviews the draft and the code’s validation results, flags practical risks, and can request a targeted revision. |

```mermaid
flowchart LR
    A["Event brief"] --> B["Mastermind"]
    B --> C["Workhorse"]
    C --> D["Budget, capacity and schedule checks"]
    D --> E["Devil’s Advocate"]
    E -->|Review complete| H["Saved plan"]
    E -->|Change requested| F["Workhorse revises once"]
    F -->|One objection| J["Mastermind rules"]
    J --> G["Run checks again"]
    F -->|No objection| G
    G --> H
    H --> I["Break It, calendar and WhatsApp"]
```

Workhorse can raise one objection to Devil’s Advocate’s requested change. Mastermind’s final ruling is shown beside the objection in the studio. The budget, capacity, and schedule checks remain binding.

The server validates the agents’ structured responses with Zod. It uses integer minor units for budget calculations and checks for scheduling overlaps and attendance above the stated venue capacity. If Workhorse cannot produce a usable draft, the studio labels the local fallback and sends it for AI review. If review or revision fails, the draft stays available and **Retry AI review** resumes from it.

## Inside the studio

### Editable plan and validation

Edit schedule blocks or budget lines, complete checklist items, and finalize a plan after the checks pass. The screenshot uses the built-in sample plan.

![Sample planning studio showing the schedule, rupee budget, validation checks, and checklist](docs/screenshots/studio.webp)

### Break It scenarios

Compare the original plan against rain, a 20% budget cut, or a 25% increase in guests. Each scenario recalculates the affected estimates and runs validation again. You can return to the original at any time.

![Break It comparing the sample plan with a 100-guest scenario and flagging the capacity overage](docs/screenshots/break-it.webp)

### Cut-to-fit budget tiers

When a draft exceeds the spending limit, select **Compare budget tiers**. Mastermind summarizes **Minimum viable**, **Balanced**, and **Stretch**, with estimated totals, trade-offs, and any remaining shortfall. Picking one runs the agents for that scope and validates the result against the original budget.

### Plan Health, cost sources, and vendor briefs

The studio shows Budget, Timeline, Capacity, Risk readiness, and Resilience. Break It recalculates these measures for the selected scenario. Budget lines show their recorded source, and estimates show an illustrative range. Select **Generate vendor briefs** to draft quote requests for a caterer, venue, or decorator, then copy or open them in WhatsApp. See [the score formulas and cost-source rules](ARCHITECTURE.md).

### Calendar and WhatsApp reminders

The day agenda and checklist share the same task data. An unfinished task can open a WhatsApp message prefilled with the event, task, due date, and optional time. You select the recipient and send it manually.

![Bloomproof calendar and day agenda with a catering task and its WhatsApp reminder link](docs/screenshots/calendar.webp)

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | Next.js App Router, React, TypeScript, and CSS |
| Backend | Next.js Route Handler at `POST /api/plan` with streamed NDJSON progress |
| AI providers | OpenRouter and Groq, with optional legacy Gemini support |
| Validation | Zod schemas and TypeScript budget, capacity, schedule, and scenario checks |
| Persistence | Browser `localStorage` for events, plans, and tasks |
| Testing and hosting | Node’s test runner with `tsx`, Playwright with Chromium, and Vercel |

The route in [app/api/plan/route.ts](app/api/plan/route.ts) orchestrates the agents. [lib/ai-providers.ts](lib/ai-providers.ts) handles OpenRouter and Groq requests and failover. [lib/plan.ts](lib/plan.ts) contains the schemas, local planner, and deterministic checks.

## Run locally

Use **Node.js 22 or newer**.

```sh
git clone https://github.com/Srajan05-ui/bloomproof.git
cd bloomproof
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Sample events, the local planner, Break It, the calendar, and WhatsApp sharing work without an API key.

### Enable AI generation

Copy [`.env.example`](.env.example) to `.env.local` and set at least one of these server-side keys. Restart the dev server after changing it.

| Environment variable | Purpose |
| --- | --- |
| `OPENROUTER_API_KEY` | OpenRouter credentials. Tried first when both providers are configured. |
| `GROQ_API_KEY` | Groq credentials. Works alone or as the fallback for OpenRouter. |
| `OPENROUTER_MODEL`, `GROQ_MODEL` | Optional model overrides. Both default to `openai/gpt-oss-20b`. |
| `GEMINI_API_KEY` | Optional legacy provider used when neither OpenRouter nor Groq has a configured key. |

For Vercel, add the keys to **Production** environment variables and redeploy. OpenRouter requests can use account credits. Keep secrets in the server environment.

### Build and test

```sh
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

The browser suite expects AI keys to be unset so it can exercise the fallback. Set `CHROMIUM_PATH` if using a system Chromium executable.

## Data and estimates

Plans are saved in the current browser profile. Clearing site data deletes them. Selecting **Generate with AI** sends the brief to the configured AI provider. Cost estimates, venue capacity, and weather backups should be confirmed with suppliers before committing.
