import Studio from "./studio";

const agents = [
  ["01", "Mastermind", "Turns the brief into workstreams and decisions."],
  ["02", "Workhorse", "Drafts the run of show, budget, and checklist."],
  ["03", "Devil’s Advocate", "Flags practical risks and asks for targeted revisions."],
];

export default function Home() {
  return <>
    <a className="skip" href="#studio">Skip to studio</a>
    <header className="site-header"><div className="shell navigation">
      <a className="brand" href="#top" aria-label="Bloomproof home"><span aria-hidden="true">✿</span> Bloomproof<span className="period">.</span></a>
      <nav aria-label="Main navigation"><a href="#workflow">How it works</a><a href="#break-it">Break It</a><a href="#calendar">Calendar</a></nav>
      <a className="btn small" href="#studio">Open studio <span aria-hidden="true">↗</span></a>
    </div></header>
    <main id="top">
      <section className="shell hero" aria-labelledby="hero-title">
        <div className="hero-copy">
          <p className="eyebrow"><span className="rule"/> The event planning studio</p>
          <h1 id="hero-title">Plan beautifully.<br/><em>Be ready for<br className="hero-break"/> anything.</em></h1>
          <p>Bring the schedule, budget, and checklist together. Then see how your plan holds up when the weather, headcount, or budget changes.</p>
          <div className="row hero-actions"><a className="btn" href="#studio">Start planning <span aria-hidden="true">↗</span></a><a className="textlink" href="#break-it">Try a stress test <span aria-hidden="true">↓</span></a></div>
        </div>
        <figure className="hero-visual">
          <img src="/garden-table.webp" width={1536} height={1024} alt="A candlelit garden table set with roses, linen, and glassware" fetchPriority="high"/>
          <figcaption>THE GARDEN TABLE <span>✿</span> BLOOMPROOF STUDIO</figcaption>
        </figure>
      </section>
      <section className="overview"><div className="shell overview-inner">
        <div><p className="eyebrow">From brief to backup plan</p><h2>Make room for<br/><em>the unexpected.</em></h2></div>
        <div><p>Bring your date, venue, guest list, and spending limit. Bloomproof turns them into a working plan you can edit, check, and revisit.</p>
          <p>Tasks appear on the calendar as you plan. When details change, Break It shows what moves and what needs attention.</p></div>
      </div></section>
      <section className="shell section workflow" id="workflow">
        <div className="section-head"><p className="eyebrow">Gemini-assisted workflow</p><h2>Three perspectives.<br/><em>One plan.</em></h2></div>
        <div className="agents">{agents.map(([, name, description]) => <article key={name}><h3>{name}</h3><p>{description}</p></article>)}</div>
      </section>
      <Studio/>
      <section className="closing"><div className="shell"><p className="eyebrow">Bloomproof Studio</p><h2>Give your next event<br/><em>a backup plan.</em></h2><a href="#studio" className="btn">Open studio <span aria-hidden="true">↗</span></a></div></section>
    </main>
    <footer className="shell site-footer"><a href="#top" className="brand"><span aria-hidden="true">✿</span> Bloomproof<span className="period">.</span></a><p>Plan beautifully. Be ready for anything.</p></footer>
  </>;
}
