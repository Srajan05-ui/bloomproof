"use client";

import { useState, type FormEvent } from "react";
import { dateKey, taskSchema, type Event, type Task } from "../lib/plan";

export default function Calendar({ events, active, change, open }: {
  events: Event[];
  active: Event | undefined;
  change: (event: Event) => void;
  open: (event: Event) => void;
}) {
  const [selected, select] = useState(() => active?.brief.date ?? dateKey(new Date()));
  const [month, setMonth] = useState(selected.slice(0, 7));
  const [editing, edit] = useState<{ event: Event; task: Task }>();
  const [adding, add] = useState(false);
  const [error, setError] = useState("");
  const [year, index] = month.split("-").map(Number);
  const first = new Date(year, index - 1, 1);
  const offset = (first.getDay() + 6) % 7;
  const days = new Date(year, index, 0).getDate();
  const dateLabel = new Intl.DateTimeFormat("en", { dateStyle: "full" }).format(new Date(selected + "T12:00:00"));
  const marked = new Set(events.flatMap(event => [event.brief.date, ...event.tasks.map(task => task.date)]));
  const entries = events.flatMap(event => event.tasks.filter(task => task.date === selected).map(task => ({ event, task })));
  const scheduled = events.filter(event => event.brief.date === selected);

  function go(increment: number) {
    const day = dateKey(new Date(year, index - 1 + increment, 1));
    setMonth(day.slice(0, 7));
    choose(day);
  }
  function choose(day: string) {
    select(day);
    edit(undefined);
    add(false);
    setError("");
  }
  function save(form: FormEvent<HTMLFormElement>) {
    form.preventDefault();
    const event = editing ? events.find(item => item.id === editing.event.id) : active;
    if (!event) return;
    const fields = new FormData(form.currentTarget);
    const result = taskSchema.safeParse({
      id: editing?.task.id ?? crypto.randomUUID(), title: fields.get("title"),
      date: fields.get("date"), time: fields.get("time"), done: editing?.task.done ?? false,
    });
    if (!result.success) {
      setError(result.error.issues[0].message);
      return;
    }
    const task = result.data;
    change({ ...event, final: false, tasks: [...event.tasks.filter(item => item.id !== task.id), task] });
    setMonth(task.date.slice(0, 7));
    choose(task.date);
  }

  return <div className="calendar">
    <div className="month">
      <div className="row spread">
        <h3 aria-live="polite">{first.toLocaleDateString("en", { month: "long", year: "numeric" })}</h3>
        <div className="row">
          <button className="quiet" onClick={() => {
            const today = dateKey(new Date());
            setMonth(today.slice(0, 7));
            choose(today);
          }}>Today</button>
          <button className="quiet icon" aria-label="Previous month" onClick={() => go(-1)}>‹</button>
          <button className="quiet icon" aria-label="Next month" onClick={() => go(1)}>›</button>
        </div>
      </div>
      <div className="days">
        {["M", "T", "W", "T", "F", "S", "S"].map((day, i) => <span key={i}>{day}</span>)}
        {Array.from({ length: offset }, (_, i) => <span key={"blank" + i}/>)}
        {Array.from({ length: days }, (_, i) => {
          const key = dateKey(new Date(year, index - 1, i + 1));
          return <button key={key} aria-label={key + (marked.has(key) ? ", scheduled" : "")} aria-pressed={key === selected}
            aria-current={key === dateKey(new Date()) ? "date" : undefined} onClick={() => choose(key)}>
            {i + 1}{marked.has(key) && <i/>}
          </button>;
        })}
      </div>
    </div>
    <div className="agenda">
      <p className="eyebrow">Day agenda</p>
      <h3>{dateLabel}</h3>
      {scheduled.map(event => <div className="listrow" key={event.id}>
        <div><strong>{event.brief.name}</strong><small>{event.brief.time} · Event</small></div>
        <button className="quiet" onClick={() => open(event)}>Open event</button>
      </div>)}
      {entries.map(({ event, task }) => <div className="listrow" key={task.id}>
        <label className="check"><input type="checkbox" checked={task.done} onChange={() => change({
          ...event, final: false,
          tasks: event.tasks.map(item => item.id === task.id ? { ...item, done: !item.done } : item),
        })}/><span>{task.title}<small>{event.brief.name}{task.time && " · " + task.time}</small></span></label>
        <div className="row task-actions">
          {!task.done && <a className="quiet whatsapp-reminder" target="_blank" rel="noopener noreferrer"
            href={"https://wa.me/?text=" + encodeURIComponent([
              "Bloomproof task reminder",
              "Event: " + event.brief.name,
              "Task: " + task.title,
              "Due: " + dateLabel + (task.time ? " at " + task.time : ""),
            ].join("\n"))}>Share reminder on WhatsApp</a>}
          <button className="quiet" onClick={() => { edit({ event, task }); add(false); setError(""); }}>Edit</button>
        </div>
      </div>)}
      {!entries.length && !scheduled.length && <p className="muted">Nothing scheduled for this date.</p>}
      {!editing && !adding && active && <button className="btn secondary" onClick={() => add(true)}>+ Add task</button>}
      {!active && <a href="#studio">Create an event to add tasks</a>}
      {(editing || adding) && <form key={editing?.task.id ?? "new"} onSubmit={save} className="task-form">
        <p className="muted">Task for {(editing?.event ?? active)?.brief.name}</p>
        <label>Task title<input name="title" maxLength={120} required autoFocus defaultValue={editing?.task.title}/></label>
        <div className="fields">
          <label>Task date<input name="date" type="date" required defaultValue={editing?.task.date ?? selected}/></label>
          <label>Task time<input name="time" type="time" defaultValue={editing?.task.time}/></label>
        </div>
        {error && <p role="alert" className="error">{error}</p>}
        <div className="row">
          <button className="btn">Save task</button>
          <button type="button" className="quiet" onClick={() => { edit(undefined); add(false); }}>Cancel</button>
          {editing && <button type="button" className="quiet danger" onClick={() => {
            const event = events.find(item => item.id === editing.event.id);
            if (event) change({ ...event, final: false, tasks: event.tasks.filter(item => item.id !== editing.task.id) });
            edit(undefined);
          }}>Delete task</button>}
        </div>
      </form>}
    </div>
  </div>;
}
