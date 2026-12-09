# Bloomproof

Bloomproof is a botanical event-planning studio. Create an event, generate a plan, and use **Break It** to see how changes in weather, budget, and attendance affect it.

## Run locally

Use Node.js 22 or newer.

```sh
npm ci
npm run dev
```

Open http://localhost:3000. Choose **Load sample event** for a demo with no API key, or create an event and choose **Generate local plan**.

For a production build, run `npm run build` followed by `npm start`.

## Gemini

Copy `.env.example` to `.env.local` and set `GEMINI_API_KEY`. The default model is `gemini-2.5-flash`. Restart the server after updating the environment. The key stays on the server. Choosing **Generate with Gemini** sends the brief to Google and streams progress from Mastermind, Workhorse, and Devil’s Advocate. The server checks the draft and allows one revision pass before reviewing the result again in code.

Keep a keyed instance private or add authentication and request quotas before public deployment. The bundled demo and local generator work without a key.

## Three-minute demo

1. In **Break It**, choose **Guests up 25%** to show how adding 20 guests changes catering costs and exceeds the sample venue’s capacity. Try **Rain** or **Budget cut 20%**, then return to the original.
2. In the studio, load the sample event. Edit a schedule block or budget line to see how the validation changes.
3. Open the calendar and add a task. Complete it in the calendar or checklist. Both views use the same task.
4. Resolve any validation issues, finalize, reload, and reopen the event from **Saved events**.

## Data and assumptions

Plans autosave in browser storage for the current site and browser profile. Clearing site data removes them. There is no account, cloud sync, or backup. Generated tasks merge into the checklist by title. Editing the event date preserves the explicit dates on existing tasks so they can be rescheduled in the calendar.

Budget amounts use integer minor units internally. Input spending limits use whole currency units. The budget scenario floors the reduced limit to a whole unit and preserves current costs. The guest scenario rounds headcount up and scales named food and drink lines. Outdoor rain adds an estimated contingency and models an unconfirmed covered backup. Prices, capacity, and venue availability should be checked with suppliers.

## Checks

```sh
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

Set `CHROMIUM_PATH` to use an installed Chromium. The browser suite expects an instance without a Gemini key so it can verify the fallback.
