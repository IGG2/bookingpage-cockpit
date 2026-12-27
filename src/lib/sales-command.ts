import { isWarmDeal, OPEN_SALES_STAGES, PITCH_DELIVERED, type PitchDelivery, type SalesOutcome } from "./sales";
import { REMINDER_NOTE, reminderDue, type WaitState } from "./reminders";
import { localDay, dealHref } from "./today";
import type { Contact, Deal, Touchpoint } from "./types";

type Lead = Pick<Deal,"id"|"contact_id"|"stage"|"next_action"|"next_action_date"> &
  Partial<Pick<Deal,"demo_sent_on"|"demo_booked_on"|"quote_url">> & {
    contact_name: string; contact_priority: Contact["priority"]; contact_phase?: string|null;
    contact_booking_system?: Contact["booking_system"]; wait: WaitState|null;
  };
type Touch = Pick<Touchpoint,"id"|"contact_id"|"deal_id"|"at"|"direction"|"sales_outcome"|"note">;

/** A touch explicitly assigned to another deal never changes this deal; legacy
 * unassigned contact history is shown as such and treated conservatively. */
export const relevantTouches = <T extends Touch>(deal: Pick<Deal,"id"|"contact_id">, touches: readonly T[]) =>
  touches.filter(t=>t.contact_id===deal.contact_id && (t.deal_id===null || t.deal_id===deal.id));
export function latestTouch<T extends Touch>(deal: Pick<Deal,"id"|"contact_id">, touches: readonly T[]) {
  // Ties prefer inbound: never suggest a sequence over a possibly newer reply.
  return [...relevantTouches(deal,touches)].sort((a,b)=>Date.parse(b.at)-Date.parse(a.at) || Number(b.direction==="in")-Number(a.direction==="in") || a.id.localeCompare(b.id))[0];
}
const byNewestInbound = (a: Touch,b: Touch) => Date.parse(b.at)-Date.parse(a.at)
  || Number(!b.sales_outcome)-Number(!a.sales_outcome)
  || Number(b.sales_outcome==="geen_interesse")-Number(a.sales_outcome==="geen_interesse")
  || a.id.localeCompare(b.id);
const optOutText = (note: string|null|undefined) => /^(?:stop[.!\s]*|whatsapp-afmelding)$/i.test((note??"").trim()) || /\b(afmelden|stop met|geen berichten meer|niet meer benaderen|unsubscribe)\b/i.test(note??"");
export const hasContactOptOut = (contactId:string,touches:readonly Touch[]) =>
  touches.some(t=>t.contact_id===contactId && t.direction==="in" && optOutText(t.note));
export const pendingReply = (deal: Pick<Deal,"id"|"contact_id">, touches: readonly Touch[]) => {
  const inbound=relevantTouches(deal,touches).filter(t=>t.direction==="in").sort(byNewestInbound)[0];
  return !!inbound && !inbound.sales_outcome;
};
/** Automated enrollment is per contact, not per deal. Never restart an unreviewed or declined sequence. */
export function contactOutreachHold(contactId:string,touches:readonly Touch[]): string|null {
  if(hasContactOptOut(contactId,touches)) return "Afmelding geregistreerd of te controleren";
  const inbound=touches.filter(t=>t.contact_id===contactId&&t.direction==="in").sort(byNewestInbound);
  if(inbound[0]&&!inbound[0].sales_outcome) return "Reactie beoordelen";
  const reviewed=inbound.find(t=>!!t.sales_outcome);
  if(reviewed?.sales_outcome==="geen_interesse") return "Geen interesse geregistreerd";
  if(reviewed?.sales_outcome==="later") return "Opvolgmoment persoonlijk beoordelen";
  return null;
}
export function dealOutreachHold(deal: Pick<Deal,"id"|"contact_id">, touches:readonly Touch[]) {
  return contactOutreachHold(deal.contact_id,touches)
    ?? contactOutreachHold(deal.contact_id,relevantTouches(deal,touches));
}
export type LeadTemperature = "warm"|"koud"|"gesloten"|"later"|"stop";
export function leadTemperature(deal: Pick<Lead,"id"|"contact_id"|"stage"|"contact_priority"|"contact_phase"|"demo_booked_on"|"demo_sent_on"|"quote_url">, touches: readonly Touch[]): LeadTemperature {
  if(!OPEN_SALES_STAGES.has(deal.stage)) return "gesloten";
  if(hasContactOptOut(deal.contact_id,touches)) return "stop";
  const lastIn=relevantTouches(deal,touches).filter(t=>t.direction==="in"&&!!t.sales_outcome).sort(byNewestInbound)[0];
  if(lastIn?.sales_outcome==="geen_interesse") return "stop";
  if(lastIn?.sales_outcome==="later") return "later";
  if(lastIn?.sales_outcome==="interesse"||lastIn?.sales_outcome==="prijsvraag"||isWarmDeal(deal.stage)||deal.demo_booked_on||deal.demo_sent_on||deal.quote_url) return "warm";
  // Legacy import signal is a review priority, not a stage mutation or consent.
  if(deal.stage==="benaderd" && deal.contact_priority==="A" && /^[1-4]\./.test(deal.contact_phase??"")) return "warm";
  return "koud";
}

/** A dated promise takes precedence over a generic reminder. An open draft
 * is never permission to send. */
export function reminderReady(deal: Pick<Lead,"stage"|"next_action_date"|"wait"> & {temperature?:LeadTemperature; replyPending?:boolean}, today:string) {
  return !deal.replyPending && deal.temperature!=="stop" && !(deal.temperature==="later"&&!deal.next_action_date) && OPEN_SALES_STAGES.has(deal.stage) && (!deal.next_action_date || deal.next_action_date<=today) && reminderDue(deal.wait);
}
export type PlanLane="persoonlijk"|"concept"|"onderzoek"|"wachten";
export type SalesPlanItem = {id:string; name:string; lane:PlanLane; reason:string; action:string; href:string; due:string|null; rank:number; turn:"Cockpit-team"|"Klant"|"Te bepalen"};
export function salesPlan(deals:readonly Lead[],touches:readonly Touch[],today:string) {
  const items:SalesPlanItem[]=[];
  for(const d of deals){
    if(!OPEN_SALES_STAGES.has(d.stage)) continue;
    const temp=leadTemperature(d,touches);
    const due=!d.next_action_date || d.next_action_date<=today;
    const responsePending=pendingReply(d,touches);
    let lane:PlanLane,reason:string,rank:number,action=d.next_action?.trim()||"Volgende stap bepalen";
    if(responsePending){lane="persoonlijk";reason="Laatste klantreactie te beoordelen";rank=0;action="Reactie beoordelen; nog niet benaderen";}
    else if(temp==="stop"){lane="wachten";reason="Geen interesse of afmelding geregistreerd";rank=90;action="Geen benadering voorstellen";}
    else if(!due){lane="wachten";reason="Op afgesproken datum";rank=80;}
    else if(d.wait?.giveUp){lane="wachten";reason="Opvolgreeks bereikt limiet";rank=80;action="Pauze of afsluiting beoordelen";}
    else if(d.next_action_date && d.next_action?.trim() && latestTouch(d,touches)?.direction==="in"){
      lane="persoonlijk";reason="Vervolgactie met datum";rank=5;
    }
    else if(temp==="warm"||temp==="later"){lane="persoonlijk";reason=temp==="warm"?"Warme lead":d.next_action_date?"Afgesproken opvolgmoment":"Opvolgdatum nog niet vastgelegd";rank=10;if(temp==="later"&&!d.next_action_date)action="Opvolgdatum controleren en vastleggen";}
    else if(reminderReady({...d,temperature:temp,replyPending:responsePending},today)){lane="concept";reason="Herinnering mogelijk na controle";rank=20;}
    else if(d.wait){lane="wachten";reason=d.wait.giveUp?"Opvolgreeks bereikt limiet":"Wacht op reactie";rank=80;action=d.wait.giveUp?"Pauze of afsluiting beoordelen":action;}
    else {lane="onderzoek";reason=d.contact_booking_system==="heeft"?"Bestaand systeem — passend aanbod bepalen":"Historie, kanaal en toestemming controleren";rank=30;action=d.next_action?.trim()||"Prospect kwalificeren";}
    const turn = lane!=="wachten" || (!due && latestTouch(d,touches)?.direction==="in" && temp!=="stop") ? "Cockpit-team"
      : d.wait && !d.wait.giveUp && temp!=="stop" ? "Klant" : "Te bepalen";
    items.push({id:d.id,name:d.contact_name,lane,reason,action,href:dealHref(d.id),due:d.next_action_date,rank,turn});
  }
  items.sort((a,b)=>a.rank-b.rank||(a.due??"9999").localeCompare(b.due??"9999")||a.name.localeCompare(b.name,"nl"));
  const counts={persoonlijk:0,concept:0,onderzoek:0,wachten:0};
  for(const i of items)counts[i.lane]++;
  return {items,counts,personal:items.filter(i=>i.lane==="persoonlijk").slice(0,5)};
}

/** Metrics report observed evidence, never drafted messages as delivered.
 * Unique contact IDs avoid counting retries or several messages to one business. */
export function salesDayMetrics(input:{deals:readonly Lead[];touches:readonly Touch[];deliveries:readonly PitchDelivery[]|null},now:Date){
  const today=localDay(now);
  const touches=input.touches.filter(t=>localDay(new Date(t.at))===today);
  const delivered=input.deliveries?.filter(d=>d.day===today && PITCH_DELIVERED.has(d.status));
  const followups=new Set(touches.filter(t=>t.direction==="uit"&&t.note?.startsWith(REMINDER_NOTE)).map(t=>t.contact_id));
  for(const d of delivered??[]) if(d.purpose==="followup")followups.add(d.contact_id);
  return {
    deliveredPitches:delivered===undefined?null:new Set(delivered.filter(d=>d.purpose==="booking_pitch").map(d=>d.contact_id)).size,
    followups:followups.size,
    warmContacted:new Set(input.deals.filter(d=>relevantTouches(d,touches).some(t=>t.direction==="uit")&&leadTemperature(d,input.touches)==="warm").map(d=>d.contact_id)).size,
    repliesToday:touches.filter(t=>t.direction==="in").length,
    reviewedToday:touches.filter(t=>t.direction==="in"&&t.sales_outcome).length,
    reviewBacklog:input.touches.filter(t=>t.direction==="in"&&!t.sales_outcome).length,
  };
}

/** Conservative rule-based preview, not AI classification or automatic saving.
 * Ambiguous or imported placeholder notes require human interpretation. */
export function replySuggestion(note:string|null|undefined):{outcome:SalesOutcome|null;action:string;stop:boolean}{
  const n=(note??"").toLocaleLowerCase("nl").trim();
  if(!n||/geverifieerd in whatsapp web|inkomend zakelijk bericht/.test(n))return {outcome:null,action:"Lees het originele bericht en kies een reactielabel.",stop:false};
  if(optOutText(n))return {outcome:null,action:"Stop benadering; controleer en registreer de afmelding.",stop:true};
  if(/\b(geen interesse|niet geïnteresseerd|niet geinteresseerd|no thanks|not interested)\b/.test(n))return {outcome:"geen_interesse",action:"Bevestig geen interesse en beëindig de reeks.",stop:true};
  const matches:SalesOutcome[]=[];
  if(/\b(wat kost|hoeveel kost|prijs|tarief|kosten|price)\b/.test(n))matches.push("prijsvraag");
  if(/\b(later|volgende maand|volgende week|volgend jaar)\b/.test(n))matches.push("later");
  if(/\b(ja graag|interesse|geïnteresseerd|demo graag|stuur een voorbeeld|afspraak maken)\b/.test(n))matches.push("interesse");
  if(matches.length!==1)return {outcome:null,action:"Beoordeel de reactie; er is geen eenduidig voorstel.",stop:false};
  const outcome=matches[0], action={interesse:"Stel een demo of kort gesprek voor.",prijsvraag:"Bereid antwoord met goedgekeurde tarieven voor.",later:"Leg de afgesproken opvolgdatum vast.",geen_interesse:"Beëindig de reeks."}[outcome];
  return {outcome,action,stop:false};
}
