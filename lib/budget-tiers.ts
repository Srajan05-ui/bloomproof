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
