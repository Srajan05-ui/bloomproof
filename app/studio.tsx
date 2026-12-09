"use client";

import { useEffect, useState, type FormEvent } from "react";
import { z } from "zod";
import { tierNames, tiersSchema, type BudgetTiers, type TierChoice } from "../lib/budget-tiers";
import Calendar from "./calendar";
import PlanView, { ScenarioView } from "./plan-view";
import { briefSchema, dateKey, draftSchema, eventSchema, localDraft, money, shiftDate, toTasks, validate, type Brief, type Draft, type Event } from "../lib/plan";

const storageKey = "bloomproof.events.v1";
const agentNames = ["Mastermind", "Workhorse", "Devil’s Advocate"];
const currencies = ["INR", "USD", "EUR", "GBP"];
const types = ["Dinner", "Wedding", "Party", "Conference", "Workshop", "Other"];
const settings = ["Outdoor", "Indoor", "Mixed"];
const demoBrief: Brief = {
  name: "The Garden Table", type: "Dinner", date: "2027-05-22", time: "18:00",
  venue: "Olive Grove Garden", guests: 80, budget: 160000, currency: "INR",
  capacity: 90, setting: "Outdoor", notes: "Seated dinner outdoors with a covered backup to confirm.",
};
const demo: Event = {
  id: "example", brief: demoBrief, draft: localDraft(demoBrief), tasks: [],
  source: "Sample", findings: [], final: false, stale: false,
};

export default function Studio() {
  const [events, setEvents] = useState<Event[]>([]);
  const [activeId, activate] = useState<string>();
  const [formVersion, reset] = useState(0);
  const [editing, setEditing] = useState(true);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [storageError, setStorageError] = useState("");
  const [status, setStatus] = useState("");
  const [running, setRunning] = useState(false);
  const [loadingTiers, setLoadingTiers] = useState(false);
  const [tierResult, setTierResult] = useState<{ id: string; draft: Draft; tiers: BudgetTiers; local: boolean }>();
  const [findings, setFindings] = useState<Event["findings"]>([]);
  const [deletePending, setDeletePending] = useState(false);
  const [celebrate, setCelebrate] = useState(false);
  const active = events.find(event => event.id === activeId);
  const checks = active?.draft ? validate(active.brief, active.draft) : undefined;
  const tiers = tierResult && tierResult.id === active?.id && tierResult.draft === active?.draft ? tierResult.tiers : undefined;

  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const restored = z.array(eventSchema).parse(JSON.parse(saved));
        setEvents(restored);
      }
    } catch {
      setStorageError("Saved plans could not be read from this browser.");
    }
    setReady(true);
  }, []);

  function persist(next: Event[]) {
    setEvents(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      setStorageError("");
    } catch {
      setStorageError("This browser could not save your changes. Keep this tab open to retain your current plan.");
    }
  }

  function change(event: Event) {
    if (event.final && active?.id === event.id && !active.final) {
      setCelebrate(true);
      window.setTimeout(() => setCelebrate(false), 1050);
    }
    const next = events.some(item => item.id === event.id)
      ? events.map(item => item.id === event.id ? event : item)
      : [...events, event];
    persist(next);
  }

  function open(event?: Event) {
    activate(event?.id);
    reset(version => version + 1);
    setEditing(!event);
    setError("");
    setStatus("");
    setFindings([]);
    setDeletePending(false);
    setTierResult(undefined);
  }

  function saveBrief(form: FormEvent<HTMLFormElement>) {
    form.preventDefault();
    const fields = new FormData(form.currentTarget);
    const result = briefSchema.safeParse({
      ...Object.fromEntries(fields),
      guests: Number(fields.get("guests")), budget: Number(fields.get("budget")),
      capacity: fields.get("capacity") ? Number(fields.get("capacity")) : null,
    });
    if (!result.success) {
      const issue = result.error.issues[0];
      setError([issue.path.join(" "), issue.message].join(" — "));
      return;
    }
    const brief = result.data;
    if (active && JSON.stringify(active.brief) === JSON.stringify(brief)) {
      setEditing(false);
      return;
    }
    const event: Event = active ? { ...active, brief, stale: Boolean(active.draft), final: false } : {
      id: crypto.randomUUID(), brief, draft: null, tasks: [], source: "Local", findings: [], final: false, stale: false,
    };
    change(event);
    open(event);
    setStatus("Event details saved.");
  }

  function finish(event: Event, draft: Draft, source: Event["source"], notes: Event["findings"], reviewWarning?: string) {
    const existingNames = new Set(event.tasks.map(task => task.title.toLowerCase().trim()));
    change({
      ...event, draft, source, findings: notes, final: false, stale: false, reviewWarning,
      tasks: [...event.tasks, ...toTasks(event.brief, draft).filter(task => !existingNames.has(task.title.toLowerCase().trim()))],
    });
    reset(version => version + 1);
    setStatus(reviewWarning ? "" : source === "AI" ? "AI review and validation complete." : "Local plan generated and saved.");
  }

  async function generate(event: Event, live: boolean, retryReview = false, tier?: TierChoice) {
    const priorReports = retryReview ? event.findings.filter(
      finding => finding.agent === "Mastermind" || finding.agent === "Workhorse" || finding.agent === "Workhorse fallback",
    ) : [];
    setError("");
    setFindings(priorReports);
    if (!live) {
      finish(event, localDraft(event.brief), "Local", []);
      return;
    }
    setRunning(true);
    setStatus(retryReview ? "Starting the AI review…" : "Starting the AI workflow…");
    const notes = [...priorReports];
    try {
      const response = await fetch("/api/plan", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(retryReview ? { brief: event.brief, draft: event.draft } : tier ? { brief: event.brief, tier } : event.brief), signal: AbortSignal.timeout(110000),
      });
      if (!response.ok || !response.body) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error ?? "AI generation could not start.");
      }
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      let draft: Draft | undefined;
      let reviewWarning: string | undefined;
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += value;
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          const update = JSON.parse(line);
          if (update.error) throw new Error(update.error);
          if (update.status) setStatus(update.status);
          if (update.finding) {
            notes.push(update.finding);
            setFindings([...notes]);
          }
          if (update.draft) draft = draftSchema.parse(update.draft);
          if (typeof update.warning === "string") reviewWarning = update.warning;
        }
      }
      if (!draft) throw new Error("AI generation returned an incomplete plan.");
      if (tier) notes.push({ agent: "Selected budget tier", items: [tierNames[tier.tier], ...tier.tradeoffs] });
      finish(event, draft, "AI", notes, reviewWarning);
      setFindings([]);
    } catch (problem) {
      setStatus("");
      setError(problem instanceof Error ? problem.message : "AI generation could not complete the request.");
    } finally {
      setRunning(false);
    }
  }

  async function loadBudgetTiers(event: Event, draft: Draft) {
    setLoadingTiers(true);
    setError("");
    setStatus("");
    try {
      const response = await fetch("/api/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "tiers", brief: event.brief, draft }),
        signal: AbortSignal.timeout(45000),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? "Budget options could not be loaded.");
      setTierResult({ id: event.id, draft, tiers: tiersSchema.parse(data.tiers), local: data.source === "Local" });
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Budget options could not be loaded.");
    } finally {
      setLoadingTiers(false);
    }
  }

  function loadSample() {
    const saved = events.find(event => event.id === "sample");
    if (saved) {
      open(saved);
      return;
    }
    const brief = { ...demoBrief, date: shiftDate(dateKey(new Date()), 28) };
    const draft = localDraft(brief);
    const event: Event = { ...demo, id: "sample", brief, draft, tasks: toTasks(brief, draft) };
    change(event);
    open(event);
  }

  return <>
    <section className="stress section" id="break-it"><div className="shell stress-inner">
      <div className="stress-copy"><p className="eyebrow">The stress test</p><h2>Break <em>It.</em></h2>
        <p>What if it rains? Pick a disruption and compare the venue, schedule, and costs. Your original plan stays saved.</p>
        <span className="sample-label">{active?.draft ? active.brief.name : "Sample event · The Garden Table"}</span>
      </div>
      <div className="stress-card"><ScenarioView key={active?.id ?? "sample-preview"} event={active?.draft ? active : demo} draft={active?.draft ?? demo.draft!}/></div>
    </div></section>
    <section id="studio" className="shell section studio">
      <div className="section-head row spread">
        <div><p className="eyebrow">Your workspace</p><h2>The planning <em>studio.</em></h2></div>
        <button className="btn secondary" disabled={!ready || running || loadingTiers} onClick={loadSample}>Load sample event</button>
      </div>
      <div className="studio-box">
        <div className="studio-toolbar row spread">
          <label>Saved events<select value={activeId ?? ""} disabled={!ready || running || loadingTiers} onChange={event => open(events.find(item => item.id === event.target.value))}>
            <option value="">New event</option>{events.map(event => <option key={event.id} value={event.id}>{event.brief.name}{event.final ? " · Finalized" : ""}</option>)}
          </select></label>
          <div className="row"><small>Autosaved on this browser</small><button className="quiet" disabled={!ready || running || loadingTiers} onClick={() => open()}>+ New event</button></div>
        </div>
        {storageError && <p className="error" role="alert">{storageError}</p>}
        <fieldset disabled={!ready || running || loadingTiers}>
          {editing ? <form className="brief" key={formVersion} onSubmit={saveBrief}>
            <h3>{active ? "Edit the event brief" : "Create an event"}</h3>
            <div className="fields">
              <label>Event name<input name="name" placeholder="The Garden Table" maxLength={120} required defaultValue={active?.brief.name}/></label>
              <label>Event type<select name="type" defaultValue={active?.brief.type ?? "Dinner"}>{types.map(type => <option key={type}>{type}</option>)}</select></label>
              <label>Event date<input name="date" type="date" required defaultValue={active?.brief.date}/></label>
              <label>Start time<input name="time" type="time" required defaultValue={active?.brief.time ?? "18:00"}/></label>
              <label>Guest count<input name="guests" type="number" min={1} max={100000} placeholder="80" required defaultValue={active?.brief.guests}/></label>
              <label>Venue capacity (optional)<input name="capacity" type="number" min={1} max={100000} placeholder="90" defaultValue={active?.brief.capacity ?? undefined}/></label>
              <label>Budget<input name="budget" type="number" min={1} max={1000000000} placeholder="160000" required defaultValue={active?.brief.budget}/></label>
              <label>Currency<select name="currency" defaultValue={active?.brief.currency ?? "INR"}>{currencies.map(currency => <option key={currency}>{currency}</option>)}</select></label>
              <label>Venue<input name="venue" placeholder="Olive Grove Garden" maxLength={120} required defaultValue={active?.brief.venue}/></label>
              <label>Venue setting<select name="setting" defaultValue={active?.brief.setting ?? "Outdoor"}>{settings.map(setting => <option key={setting}>{setting}</option>)}</select></label>
            </div>
            <label>Notes or constraints (optional)<textarea name="notes" rows={3} maxLength={1500} defaultValue={active?.brief.notes}/></label>
            <div className="row"><button className="btn">{active ? "Save event details" : "Create event"}</button>{active && <button type="button" className="quiet" onClick={() => { setEditing(false); setError(""); }}>Cancel</button>}</div>
          </form> : active && <div className="brief summary">
            <div className="row spread"><div><p className="eyebrow">{active.brief.type} · {active.brief.date} · {active.brief.time}</p><h3>{active.brief.name}</h3><p>{active.brief.venue} · {active.brief.guests} guests · {active.brief.setting}</p></div>
              <div className="row"><button className="quiet" onClick={() => { setEditing(true); setError(""); }}>Edit event</button><button className="quiet danger" onClick={() => setDeletePending(true)}>Delete event</button></div></div>
            {deletePending && <div role="alert" className="findings"><p>Delete this event, its plan, and its tasks from this browser?</p>
              <div className="row"><button className="btn" onClick={() => { persist(events.filter(event => event.id !== active.id)); open(); }}>Delete permanently</button><button className="quiet" onClick={() => setDeletePending(false)}>Keep event</button></div>
            </div>}
            <div className="row">
              {active.reviewWarning && active.draft && !active.stale && <button className="btn" onClick={() => generate(active, true, true)}>Retry AI review</button>}
              <button className={active.reviewWarning && !active.stale ? "btn secondary" : "btn"} onClick={() => generate(active, true)}>Generate with AI</button>
              <button className="btn secondary" onClick={() => generate(active, false)}>Generate local plan</button>
            </div>
            <div className="agent-progress" aria-live="polite">
              {agentNames.map(agent => {
                const reports = running || error ? findings : active.findings;
                const complete = reports.some(finding => finding.agent === agent);
                const fallback = agent === "Workhorse" && reports.some(finding => finding.agent === "Workhorse fallback");
                const working = running && status.startsWith(agent + " is") && !complete;
                const incomplete = !running && !complete && agent === "Devil’s Advocate" && active.reviewWarning;
                return <div key={agent}><strong>{agent}</strong><small>{complete ? "Complete" : fallback ? "Local draft used" : working ? "In progress" : incomplete ? "Review incomplete" : "Waiting"}</small></div>;
              })}
            </div>
            <div aria-live="polite">
              {status && <p>{status}</p>}
              {error && <p role="alert" className="error">{error}</p>}
              {!running && active.reviewWarning && <p className="error">{active.reviewWarning}</p>}
              {(running || error ? findings : active.findings).map(finding => <details open key={finding.agent}>
                <summary>{finding.agent}</summary><ul>{finding.items.map((line, i) => <li key={i}>{line}</li>)}</ul>
              </details>)}
            </div>
            {active.draft && checks && checks.remaining < 0 && !active.stale && <section className="budget-options" aria-label="Cut-to-fit budget tiers">
              <h4>Cut-to-fit budget tiers</h4>
              <p>The current plan exceeds your budget by {money(-checks.remaining, active.brief.currency)}.</p>
              {!tiers && <button className="btn secondary" onClick={() => loadBudgetTiers(active, active.draft!)}>
                {loadingTiers ? "Mastermind is comparing options…" : "Compare budget tiers"}
              </button>}
              {tiers && tierResult?.local && <p className="muted">Local estimates based on identifiable optional budget lines.</p>}
              {tiers && <div className="budget-tier-grid">
                {(Object.keys(tierNames) as TierChoice["tier"][]).map(key => {
                  const summary = tiers[key];
                  const estimate = summary.estimatedBudget * 100;
                  const difference = checks.spent - estimate;
                  const shortfall = estimate - active.brief.budget * 100;
                  return <article key={key}>
                    <h4>{tierNames[key]}</h4>
                    <strong>{money(estimate, active.brief.currency)} estimated</strong>
                    <small>{difference === 0 ? "Same as current estimate" : money(Math.abs(difference), active.brief.currency) + (difference > 0 ? " less than current estimate" : " more than current estimate")}</small>
                    <small>{shortfall > 0 ? money(shortfall, active.brief.currency) + " above your budget" : "Within your budget estimate"}</small>
                    <ul>{summary.tradeoffs.map((item, index) => <li key={index}>{item}</li>)}</ul>
                    <button className="btn secondary" onClick={() => generate(active, true, false, { tier: key, ...summary })}>Plan {tierNames[key]}</button>
                  </article>;
                })}
              </div>}
            </section>}
            {active.draft && <a className="textlink" href="#break-it">Stress-test this plan with Break It</a>}
            <small>AI generation sends the event brief to the configured AI provider. Local plans use built-in rules.</small>
          </div>}
          {active?.draft && !editing && <PlanView key={active.id + "-" + formVersion} event={{ ...active, draft: active.draft }} change={change}/>}
        </fieldset>
        <div className="studio-status" aria-live="polite">
          {editing && error && <p role="alert" className="error">{error}</p>}
          {celebrate && <div className="celebration" aria-hidden="true">{["✿", "❋", "✾", "✿", "❋"].map((petal, i) => <span key={i}>{petal}</span>)}</div>}
        </div>
      </div>
    </section>
    <section id="calendar" className="calendar-section section">
      <div className="shell"><div className="section-head"><p className="eyebrow">Dates and deadlines</p><h2>The <em>calendar.</em></h2></div>
        <fieldset disabled={running || loadingTiers}>{ready ? <Calendar key={active?.id + "-" + active?.brief.date} events={events} active={active} change={change} open={event => {
          open(event);
          document.getElementById("studio")?.scrollIntoView();
        }}/> : <p>Loading calendar…</p>}</fieldset>
      </div>
    </section>
  </>;
}
