# Plan Health and cost sources

Plan Health applies the same validation rules to the draft and each Break It scenario. Scores are rounded to the nearest whole point on a 0–100 scale.

| Measure | Formula |
| --- | --- |
| Budget | 100 × min(1, spending ceiling ÷ planned spend). A zero-cost plan scores 100. |
| Timeline | 100 × share of schedule blocks that do not overlap any other block. |
| Capacity | 100 × min(1, stated capacity ÷ headcount). Unknown capacity displays as **Unknown**. |
| Risk readiness | 100 × share of checklist items marked complete. An empty checklist displays as **Unknown**. This measures task progress. |
| Resilience | 100 × share of the three modeled disruptions with no budget, capacity, or timeline conflict and a stated venue capacity. An unconfirmed rain backup has unknown capacity and fails this test. |

For a Break It comparison, the selected scenario becomes the input to the same formulas. Its resilience score measures the effect of subsequent disruptions from that scenario state.

## Cost sources

Each budget line can carry a source. A generated line is **AI-estimated** or **Local estimate** according to the generator that supplied the amount. Editing an amount labels it **User-given**. A recalculated scenario cost is a **Scenario estimate**. Older lines without a recorded source keep their amounts and display **Source not recorded**. The schema supports **Benchmark** for a sourced line. The app has no benchmark price catalog.

An estimated line displays an illustrative range of 80% to 120% of its amount, rounded outward to minor currency units. This range represents a fixed planning allowance and carries no supplier quote or statistical confidence claim. The validator uses the central line amount.

## Vendor briefs

Bloomproof creates separate message drafts for the caterer, venue, and decorator from the saved event brief, matching schedule items, budget allocations, and completed checklist tasks. These templates use the saved plan directly. The user reviews the text and sends it through WhatsApp.
