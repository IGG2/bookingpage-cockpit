import { z } from "zod";
import { PITCH_DAILY_LIMIT, PITCH_MINIMUM } from "./booking-pitch";

// Targets and reminders for manual planning. The sending worker uses its own limits.
export const DailySalesGoalsInput = z.strictObject({
  pitch_min: z.number().int().min(1).max(PITCH_DAILY_LIMIT),
  pitch_max: z.number().int().min(1).max(PITCH_DAILY_LIMIT),
  followups: z.number().int().min(1).max(100),
  warm_leads: z.number().int().min(1).max(100),
  reminder_days: z.number().int().min(1).max(30),
}).refine(g => g.pitch_min <= g.pitch_max, "Het minimum mag niet hoger zijn dan het maximum.");

export type DailySalesGoals = z.infer<typeof DailySalesGoalsInput>;
export const DEFAULT_DAILY_SALES_GOALS: DailySalesGoals = {
  pitch_min: PITCH_MINIMUM, pitch_max: PITCH_DAILY_LIMIT, followups: 5, warm_leads: 3, reminder_days: 2,
};
