import { expect,test } from "vitest";
import { DEFAULT_DAILY_SALES_GOALS,DailySalesGoalsInput } from "@/lib/daily-sales-goals";
import { PITCH_DAILY_LIMIT, OUTREACH_ACTIVATION_APPROVED } from "@/lib/booking-pitch";
import { MemoryRepo } from "@/data/memory-repo";
test("default goals preserve 5–10 pitches, 5 followups and 3 warm leads",()=>{
  expect(DEFAULT_DAILY_SALES_GOALS).toEqual({pitch_min:5,pitch_max:10,followups:5,warm_leads:3});
});
test("invalid or extra fields rejected; no send settings accepted",()=>{
  for(const patch of [{pitch_min:9,pitch_max:5},{pitch_max:11},{followups:0},{warm_leads:1.5},{automatic:true},{workspace_id:"forged"}]){
    expect(DailySalesGoalsInput.safeParse({...DEFAULT_DAILY_SALES_GOALS,...patch}).success).toBe(false);
  }
});
test("demo defaults, shared save, isolation and unchanged sending cap",async()=>{
  const a=new MemoryRepo(),b=new MemoryRepo();
  const goals={pitch_min:2,pitch_max:7,followups:8,warm_leads:4};
  await a.setDailySalesGoals(goals);
  expect(await a.getDailySalesGoals()).toEqual(goals);
  expect(await b.getDailySalesGoals()).toEqual(DEFAULT_DAILY_SALES_GOALS);
  expect(PITCH_DAILY_LIMIT).toBe(10);
  expect(OUTREACH_ACTIVATION_APPROVED).toBe(false);
});
