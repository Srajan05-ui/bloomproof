import { z } from "zod";

export const tierNames = {
  minimum: "Minimum viable",
  balanced: "Balanced",
  stretch: "Stretch",
} as const;

const summary = z.object({
  estimatedBudget: z.number().int().min(1).max(1000000000),
  tradeoffs: z.array(z.string().trim().min(1).max(200)).min(1).max(4),
});

export const tiersSchema = z.object({ minimum: summary, balanced: summary, stretch: summary }).refine(
  tiers => tiers.minimum.estimatedBudget <= tiers.balanced.estimatedBudget
    && tiers.balanced.estimatedBudget <= tiers.stretch.estimatedBudget,
  "List tiers in ascending cost order.",
);

export const tierChoiceSchema = summary.extend({ tier: z.enum(["minimum", "balanced", "stretch"]) });
export type TierChoice = z.infer<typeof tierChoiceSchema>;
export type BudgetTiers = z.infer<typeof tiersSchema>;

export function localBudgetTiers(budget: readonly { title: string; cents: number }[]): BudgetTiers {
  const total = budget.reduce((sum, line) => sum + line.cents, 0);
  const optional = budget.filter(line => /\b(premium decor|live band|live music|photo booth|party favors|gift bags|florals|decorations)\b/i.test(line.title) && line.cents > 0)
    .sort((a, b) => b.cents - a.cents);
  function summaryWithCuts(cuts: typeof optional) {
    return {
      estimatedBudget: Math.max(1, Math.ceil((total - cuts.reduce((sum, line) => sum + line.cents, 0)) / 100)),
      tradeoffs: cuts.length ? cuts.map(line => "Defer " + line.title + ".")
        : [optional.length ? "Retain the current scope." : "No clearly optional line was identified. Compare supplier quotes before reducing essential services."],
    };
  }
  return {
    minimum: summaryWithCuts(optional.slice(0, 4)),
    balanced: summaryWithCuts(optional.slice(0, Math.floor(Math.min(optional.length, 4) / 2))),
    stretch: summaryWithCuts([]),
  };
}
