import { z } from "zod";
import { BOOKING_PLAN_IDS, type PriceBook } from "./pricing";

export const Selection=z.object({
 plan:z.enum(BOOKING_PLAN_IDS),extra:z.coerce.number().int().min(0).max(20),
 reminders:z.boolean(),accepting:z.boolean(),version:z.coerce.number().int().positive()
}).strict();
export const Snapshot=z.object({
 ok:z.literal(true), stage:z.enum(["staging","production"]), tenant:z.string(), name:z.string().max(65),
 plan:z.enum(BOOKING_PLAN_IDS),version:z.number().int().positive(),calendars:z.number().int().min(1).max(120),
 active:z.number().int().nonnegative(),reminders:z.boolean(),income:z.boolean(),accepting:z.boolean(),
 month:z.string().regex(/^\d{4}-\d{2}$/),confirmed:z.number().int().nonnegative(),completed:z.number().int().nonnegative(),
 cancelled:z.number().int().nonnegative(),noshow:z.number().int().nonnegative(),occupancy:z.number().int().min(0).max(100)
}).strict();

export function entitlement(book:PriceBook,input:unknown){
 const {plan,version,extra,reminders,accepting}=Selection.parse(input);
 const rate=book.plans[plan];
 return {plan,version,calendars:rate.calendars+extra,income:rate.income,reminders:rate.reminders||reminders,accepting};
}

export function salonOrigin(raw:string,localDemo:boolean){
 const url=new URL(raw);
 if(url.origin!==raw||url.username||url.password)throw Error("Ongeldig salonadres");
 if(localDemo ? !["http://127.0.0.1:3200","http://localhost:3200"].includes(raw) : url.protocol!=="https:")throw Error("Ongeldige testomgeving");
 return url.origin;
}