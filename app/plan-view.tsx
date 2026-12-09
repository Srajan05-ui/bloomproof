"use client";

import { useState, type FormEvent } from "react";
import { estimateRange, planHealth, vendorBriefs } from "../lib/plan-insights";
import { breakPlan, clock, draftSchema, money, scenarios, validate, type Draft, type Event, type Scenario } from "../lib/plan";

export function ScenarioView({ event, draft }: { event: Event; draft: Draft }) {
  const [scenario, select] = useState<Scenario>();
  const original = validate(event.brief, draft);
  const changed = scenario && breakPlan(event.brief, draft, scenario);
  const format = (value: number) => money(value, event.brief.currency);
  const baselineHealth = planHealth(event.brief, draft, event.tasks);
  const scenarioHealth = changed && planHealth(changed.brief, changed.draft, event.tasks);
  return <>
    <div className="row scenario-options">
      {(Object.keys(scenarios) as Scenario[]).map(key => <button className="pill" key={key} aria-pressed={scenario === key} onClick={() => select(key)}>{scenarios[key]}</button>)}
      {changed && <button className="quiet" onClick={() => select(undefined)}>Return to original</button>}
    </div>
    {!changed && <p className="muted">Choose a disruption to compare it with your original plan.</p>}
    {changed && <div className="comparison" key={scenario} aria-live="polite">
      <p>{changed.note}</p>
      <table><thead><tr><th scope="col">Estimate</th><th scope="col">Original</th><th scope="col">Scenario</th></tr></thead>
        <tbody>
          <tr><th scope="row">Venue</th><td>{event.brief.venue}</td><td>{changed.brief.venue}</td></tr>
          <tr><th scope="row">Guests</th><td>{event.brief.guests}</td><td>{changed.brief.guests}</td></tr>
          <tr><th scope="row">Budget ceiling</th><td>{format(event.brief.budget * 100)}</td><td>{format(changed.brief.budget * 100)}</td></tr>
          <tr><th scope="row">Planned spend</th><td>{format(original.spent)}</td><td>{format(changed.validation.spent)}</td></tr>
          <tr><th scope="row">Budget balance</th><td>{format(original.remaining)}</td><td>{format(changed.validation.remaining)}</td></tr>
          <tr><th scope="row">First activity</th><td>{firstActivity(draft, event.brief.time)}</td><td>{firstActivity(changed.draft, changed.brief.time)}</td></tr>
        </tbody>
      </table>
      {scenarioHealth && <div className="health-comparison">
        <h4>Plan health change</h4>
        <dl>{(Object.keys(baselineHealth) as (keyof typeof baselineHealth)[]).map(label => <div key={label}>
          <dt>{label}</dt><dd>{baselineHealth[label] ?? "Unknown"} → {scenarioHealth[label] ?? "Unknown"}</dd>
        </div>)}</dl>
      </div>}
      <div className="findings">
        <strong>Scenario checks</strong>
        {changed.validation.issues.length ? <ul>{changed.validation.issues.map((issue, i) => <li key={i}>{issue}</li>)}</ul> : <p>No budget, stated capacity or schedule conflicts detected.</p>}
      </div>
    </div>}
  </>;
}

function firstActivity(draft: Draft, start: string) {
  const first = [...draft.schedule].sort((a, b) => a.offset - b.offset)[0];
  return clock(start, first.offset) + " · " + first.title;
}

export default function PlanView({ event, change }: { event: Event & { draft: Draft }; change: (event: Event) => void }) {
  const { brief, draft } = event;
  const [editing, edit] = useState(false);
  const [error, setError] = useState("");
  const [showVendors, setShowVendors] = useState(false);
  const [copyStatus, setCopyStatus] = useState("");
  const health = planHealth(brief, draft, event.tasks);
  const checks = validate(brief, draft);
  const format = (value: number) => money(value, brief.currency);
  function save(form: FormEvent<HTMLFormElement>) {
    form.preventDefault();
    const fields = new FormData(form.currentTarget);
    const result = draftSchema.safeParse({
      ...draft,
      schedule: draft.schedule.map((_, i) => ({
        title: fields.get("activity-" + i), offset: Number(fields.get("offset-" + i)), duration: Number(fields.get("length-" + i)),
      })),
      budget: draft.budget.map((line, i) => {
        const cents = Math.round(Number(fields.get("amount-" + i)) * 100);
        return { title: fields.get("category-" + i), cents, origin: cents === line.cents ? line.origin : "User-given" };
      }),
    });
    if (!result.success) {
      setError(result.error.issues[0].message);
      return;
    }
    change({ ...event, draft: result.data, final: false });
    edit(false);
  }

  return <div className="plan">
    <div className="plan-header row spread">
      <div><p className="eyebrow">{event.source === "AI" || event.source === "Gemini" ? "AI-assisted" : event.source === "Sample" ? "Sample plan" : "Local plan"}</p><h3>{brief.name}</h3></div>
      {event.final ? <span className="pill finalized">✓ Finalized</span> : <button className="btn" disabled={event.stale || Boolean(event.reviewWarning) || Boolean(checks.issues.length)} onClick={() => change({ ...event, final: true })}>Finalize plan</button>}
    </div>
    {event.stale && <p className="error">The event brief changed. Generate a new plan before finalizing.</p>}
    <div className="metrics">
      <div><small>Guests</small><strong>{brief.guests}</strong></div>
      <div><small>Planned spend</small><strong>{format(checks.spent)}</strong></div>
      <div><small>Budget balance</small><strong>{format(checks.remaining)}</strong></div>
    </div>
    <div className="findings" aria-live="polite">
      <strong>{checks.issues.length ? "Validation needs attention" : "Validation passed"}</strong>
      {checks.issues.length ? <ul>{checks.issues.map((issue, i) => <li key={i}>{issue}</li>)}</ul> : <p>No budget, stated capacity or schedule conflicts detected.</p>}
    </div>
    <section className="plan-health" aria-label="Plan Health">
      <h4>Plan Health</h4>
      <div className="health-bars">{Object.entries(health).map(([label, score]) => <div key={label}>
        <div className="row spread"><strong>{label}</strong><span>{score === null ? "Unknown" : score + "/100"}</span></div>
        {score !== null && <meter min={0} max={100} value={score} aria-label={label}/>}
      </div>)}</div>
      <details><summary>How scores are calculated</summary><ul className="notes">
        <li>Budget and Capacity measure how much of planned spending and attendance the stated limits cover.</li>
        <li>Timeline measures the share of schedule blocks without overlaps.</li>
        <li>Risk readiness measures checklist completion.</li>
        <li>Resilience measures the share of three disruptions that stay within known capacity and budget and have no timing conflicts.</li>
      </ul></details>
    </section>
    {editing ? <form onSubmit={save} className="editplan">
      <h4>Edit schedule</h4>
      {draft.schedule.map((item, i) => <div className="editline" key={i}>
        <label>Activity {i + 1}<input name={"activity-" + i} required maxLength={120} defaultValue={item.title}/></label>
        <label>Offset (min)<input name={"offset-" + i} required type="number" min={-360} max={1200} defaultValue={item.offset}/></label>
        <label>Duration (min)<input name={"length-" + i} required type="number" min={1} max={720} defaultValue={item.duration}/></label>
      </div>)}
      <h4>Edit budget</h4>
      {draft.budget.map((item, i) => <div className="fields" key={i}>
        <label>Category {i + 1}<input name={"category-" + i} required maxLength={120} defaultValue={item.title}/></label>
        <label>Amount ({brief.currency})<input name={"amount-" + i} required type="number" min={0} max={1000000000} step=".01" defaultValue={item.cents / 100}/></label>
      </div>)}
      {error && <p role="alert" className="error">{error}</p>}
      <div className="row"><button className="btn">Save and validate</button><button type="button" className="quiet" onClick={() => edit(false)}>Cancel</button></div>
    </form> : <>
      <div className="plan-grid">
        <div><h4>Run of show</h4>
          {[...draft.schedule].sort((a, b) => a.offset - b.offset).map((item, i) => <div className="listrow" key={i}>
            <div><strong>{item.title}</strong><small>{clock(brief.time, item.offset)} – {clock(brief.time, item.offset + item.duration)}</small></div>
          </div>)}
        </div>
        <div><h4>Budget estimates</h4>
          {draft.budget.map((item, i) => {
            const range = estimateRange(item);
            return <div className="listrow budget-line" key={i}>
              <div><span>{item.title}</span><small>{item.origin ?? "Source not recorded"}</small></div>
              <div><strong>{format(item.cents)}</strong>{range && <small>Illustrative range {format(range[0])}–{format(range[1])}</small>}</div>
            </div>;
          })}
        </div>
      </div>
      <button className="btn secondary" onClick={() => { edit(true); setError(""); }}>Edit schedule and budget</button>
    </>}
    {!event.stale && !editing && <section className="vendor-briefs" aria-label="Vendor briefs">
      <div className="row spread"><h4>Vendor briefs</h4>
        <button className="btn secondary" aria-expanded={showVendors} onClick={() => {
          setShowVendors(!showVendors);
          setCopyStatus("");
        }}>{showVendors ? "Hide vendor briefs" : "Generate vendor briefs"}</button>
      </div>
      {showVendors && <>
        <p>Review the draft before sharing. WhatsApp lets you choose the recipient and send it.</p>
        <div className="vendor-grid">{vendorBriefs(event).map(vendor => <article key={vendor.name}>
          <h4>{vendor.name}</h4>
          <textarea aria-label={vendor.name + " brief"} readOnly value={vendor.message} rows={9}/>
          <div className="row">
            <button className="quiet" onClick={async () => {
              try {
                await navigator.clipboard.writeText(vendor.message);
                setCopyStatus(vendor.name + " brief copied.");
              } catch {
                setCopyStatus("Copy did not complete. Select and copy the message text.");
              }
            }}>Copy {vendor.name} brief</button>
            <a className="quiet whatsapp-reminder" href={"https://wa.me/?text=" + encodeURIComponent(vendor.message)}
              target="_blank" rel="noopener noreferrer">Share {vendor.name} brief on WhatsApp</a>
          </div>
        </article>)}</div>
        {copyStatus && <p role="status">{copyStatus}</p>}
      </>}
    </section>}
    <div className="plan-grid lower">
      <div><h4>Checklist</h4>
        {event.tasks.length ? [...event.tasks].sort((a, b) => a.date.localeCompare(b.date)).map(task => <label className="check listrow" key={task.id}>
          <input type="checkbox" checked={task.done} onChange={() => change({
            ...event, final: false, tasks: event.tasks.map(item => item.id === task.id ? { ...item, done: !item.done } : item),
          })}/><span>{task.title}<small>{task.date}{task.time && " · " + task.time}</small></span>
        </label>) : <p className="muted">Add a task in the calendar.</p>}
      </div>
      <div><h4>Assumptions and risks</h4><ul className="notes">{draft.assumptions.map((item, i) => <li key={i}>{item}</li>)}</ul>
      </div>
    </div>
  </div>;
}
