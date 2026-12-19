import { z } from "zod";
import { PITCH_DAILY_LIMIT, PITCH_MINIMUM } from "./booking-pitch";

/** Display targets only. Never imported by the worker, provider or scheduling logic. */
export const DailySalesGoalsInput = z.strictObject({
  pitch_min: z.number().int().min(1).max(PITCH_DAILY_LIMIT),
  pitch_max: z.number().int().min(1).max(PITCH_DAILY_LIMIT),
  followups: z.number().int().min(1).max(100),
  warm_leads: z.number().int().min(1).max(100),
}).refine(g => g.pitch_min <= g.pitch_max, { message: "Het minimum mag niet hoger zijn dan het maximum." });
export type DailySalesGoals = z.infer<typeof DailySalesGoalsInput>;
export const DEFAULT_DAILY_SALES_GOALS: Readonly<DailySalesGoals> = Object.freeze({
  pitch_min: PITCH_MINIMUM, pitch_max: PITCH_DAILY_LIMIT, followups: 5, warm_leads: 3,
});
