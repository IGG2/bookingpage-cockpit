import { describe, it, expect } from "vitest";
import { contactOutreachHold, dealOutreachHold, pendingReply, leadTemperature, reminderReady, replySuggestion, salesDayMetrics, salesPlan } from "@/lib/sales-command";
import type { Touchpoint } from "@/lib/types";

const day="2026-12-19";
const lead={id:"d1",contact_id:"c1",contact_name:"Fictieve Salon",stage:"benaderd" as const,contact_priority:"A" as const,contact_phase:"2. Demo gewenst",next_action:"Demo bespreken",next_action_date:day,wait:null};
const inTouch=(patch:Partial<Touchpoint>={}):Touchpoint=>({id:"t1",contact_id:"c1",deal_id:"d1",at:"2026-12-19T14:00:00Z",direction:"in",channel:"whatsapp",note:"Ja graag",sales_outcome:null,replied:true,...patch} as Touchpoint);
describe("sales command",()=>{
  it("prioritizes imported warm leads without changing their stage; a later or negative reply overrides",()=>{
    expect(leadTemperature(lead,[])).toBe("warm");
    expect(leadTemperature(lead,[inTouch({sales_outcome:"geen_interesse"})])).toBe("stop");
    expect(leadTemperature(lead,[inTouch({sales_outcome:"later"})])).toBe("later");
    expect(leadTemperature(lead,[inTouch({deal_id:"elsewhere",sales_outcome:"geen_interesse"})])).toBe("warm");
  });
  it("puts unreviewed inbound first, including when a due date is in the future",()=>{
    const other={...lead,id:"d2",contact_id:"c2",contact_name:"Fictief tweede"};
    const plan=salesPlan([other,{...lead,next_action_date:"2026-12-27"}],[inTouch()],day);
    expect(plan.personal.map(i=>i.id)).toEqual(["d1","d2"]);
    expect(plan.counts.persoonlijk).toBe(2);
  });
  it("never prepares reminders before an agreed date or after no interest",()=>{
    const wait={days:4,level:"herinnering" as const,since:"2026-12-15T14:00:00Z",channel:"whatsapp" as const,reminders:0,giveUp:false};
    expect(reminderReady({...lead,wait},day)).toBe(true);
    expect(reminderReady({...lead,wait,next_action_date:"2026-12-20"},day)).toBe(false);
    expect(reminderReady({...lead,wait,temperature:"stop"},day)).toBe(false);
  });
  it("ranks a dated response above generic warm leads and identifies the next actor", () => {
    const warm = {...lead,id:"d2",contact_id:"c2",next_action_date:"2026-12-18"};
    const promised = {...lead,contact_phase:null,contact_priority:null};
    const incoming = inTouch({sales_outcome:"prijsvraag"});
    expect(salesPlan([warm,promised],[incoming],day).personal.map(i=>i.id)).toEqual(["d1","d2"]);
    expect(salesPlan([{...promised,next_action_date:"2026-12-21"}],[incoming],day).items[0]).toMatchObject({lane:"wachten",turn:"Cockpit-team"});
  });
  it("counts only recorded outcomes and deduplicates delivered pitches",()=>{
    const row={id:"p1",contact_id:"c1",deal_id:"d1",status:"delivered",created_at:"2026-12-19T14:00:00Z",day,purpose:"booking_pitch" as const};
    const metrics=salesDayMetrics({deals:[lead],touches:[inTouch()],deliveries:[row,{...row,id:"p2",status:"read"},{...row,id:"p3",contact_id:"c2",status:"accepted"}]},new Date("2026-12-19T17:00:00Z"));
    expect(metrics).toMatchObject({deliveredPitches:1,followups:0,warmContacted:0,repliesToday:1,reviewedToday:0,reviewBacklog:1});
    expect(salesDayMetrics({deals:[lead],touches:[],deliveries:null},new Date("2026-12-19T17:00:00Z")).deliveredPitches).toBeNull();
  });
  it("does not qualify contact with another deal as warm outreach; later without a date needs scheduling",()=>{
    const touches=[inTouch({deal_id:"other",direction:"uit"})];
    const m=salesDayMetrics({deals:[lead],touches,deliveries:[]},new Date("2026-12-19T17:00:00Z"));
    expect(m.warmContacted).toBe(0);
    expect(salesPlan([{...lead,next_action_date:null}],[inTouch({sales_outcome:"later"})],day).personal[0].action).toContain("Opvolgdatum");
  });
  it("suggests labels only for clear text, never from a placeholder or ambiguous question",()=>{
    expect(replySuggestion("Ja graag").outcome).toBe("interesse");
    expect(replySuggestion("Wat kost dit?").outcome).toBe("prijsvraag");
    expect(replySuggestion("Interesse, maar volgende maand").outcome).toBeNull();
    expect(replySuggestion("Inkomend zakelijk bericht, geverifieerd in WhatsApp Web.").outcome).toBeNull();
    expect(replySuggestion("Geen interesse").stop).toBe(true);
    expect(replySuggestion("Geen berichten meer").stop).toBe(true);
  });
});

it("keeps a reviewed decline while a newer reply is pending, prioritizes review and blocks re-enrollment",()=>{
  const old=inTouch({id:"old",at:"2026-12-18T14:00:00Z",sales_outcome:"geen_interesse"});
  const newer=inTouch({id:"new"});
  expect(leadTemperature(lead,[old,newer])).toBe("stop");
  expect(pendingReply(lead,[old,newer])).toBe(true);
  expect(salesPlan([lead],[old,newer],day).personal[0].action).toContain("nog niet benaderen");
  expect(contactOutreachHold("c1",[old,newer])).toBe("Reactie beoordelen");
  expect(contactOutreachHold("c1",[old])).toBe("Geen interesse geregistreerd");
  expect(replySuggestion("STOP!").stop).toBe(true);
  expect(replySuggestion("WhatsApp-afmelding").stop).toBe(true);
  const stop=inTouch({deal_id:null,note:"WhatsApp-afmelding",at:"2026-12-17T14:00:00Z"});
  expect(contactOutreachHold("c1",[stop,inTouch({sales_outcome:"interesse"})])).toContain("Afmelding");
  expect(leadTemperature(lead,[stop,inTouch({sales_outcome:"interesse"})])).toBe("stop");
});

it("puts exhausted warm deals into pause instead of suggesting another pitch",()=>{
  const wait={days:4,level:"herinnering" as const,since:"2026-12-15T14:00:00Z",channel:"whatsapp" as const,reminders:2,giveUp:true};
  expect(salesPlan([{...lead,wait}],[],day).items[0]).toMatchObject({lane:"wachten",action:"Pauze of afsluiting beoordelen"});
});

it("blocks selected declined deal even after a positive response to another deal",()=>{
  const old=inTouch({id:"old",at:"2026-12-18T14:00:00Z",sales_outcome:"geen_interesse"});
  const other=inTouch({id:"new",deal_id:"different",sales_outcome:"interesse"});
  expect(contactOutreachHold("c1",[old,other])).toBeNull();
  expect(dealOutreachHold(lead,[old,other])).toBe("Geen interesse geregistreerd");
});
