/** Automation Core v0.1.0: pure dry-run queue; no provider or sending capability. */
export const AUTOMATION_CORE_VERSION = "0.1.0";
export type Channel = "internal" | "whatsapp" | "email";
export type JobStatus = "queued" | "leased" | "retry" | "simulated" | "dead" | "cancelled";
export type Trigger = { readonly eventId: string; readonly ruleId: string; readonly subjectId: string; readonly channel: Channel };
export type AutomationJob = Trigger & {
  readonly businessId: string; readonly id: string; readonly mode: "dry-run"; readonly status: JobStatus;
  readonly attempts: number; readonly maxAttempts: number; readonly dueAt: number; readonly updatedAt: number;
  readonly leaseUntil?: number; readonly leaseToken?: string;
};
export type Consent = { readonly businessId: string; readonly subjectId: string; readonly channel: Channel; readonly allowed: boolean };
const id = (v: string) => typeof v === "string" && /^[a-zA-Z0-9_-]{1,128}$/.test(v);
const int = (x: number, min: number, max: number) => Number.isSafeInteger(x) && x >= min && x <= max;
const MAX_AT = 8_000_000_000_000_000;
const channels = ["internal","whatsapp","email"];
const statuses = ["queued","leased","retry","simulated","dead","cancelled"];
const eventKey = (j: Trigger) => JSON.stringify([j.eventId,j.ruleId,j.channel]);
function validateTrigger(t: Trigger) {
  if (!id(t.eventId)||!id(t.ruleId)||!id(t.subjectId)||!channels.includes(t.channel)) throw new Error("Ongeldige trigger");
}
function scoped(businessId: string, jobs: readonly AutomationJob[]) {
  if (!id(businessId)) throw new Error("Ongeldige werkruimte");
  const ids=new Set<string>(),keys=new Set<string>();
  for(const j of jobs){
    validateTrigger(j);
    if(j.businessId!==businessId||!id(j.id)||ids.has(j.id)||keys.has(eventKey(j))||j.mode!=="dry-run"||!statuses.includes(j.status)
      ||!int(j.maxAttempts,1,5)||!int(j.attempts,0,j.maxAttempts)||!int(j.dueAt,0,MAX_AT)||!int(j.updatedAt,0,MAX_AT)
      ||(j.status==="leased"?(!id(j.leaseToken!)||!int(j.leaseUntil!,j.updatedAt+1,MAX_AT)||j.attempts<1):(j.leaseToken!==undefined||j.leaseUntil!==undefined)))
      throw new Error("Ongeldige of niet-gescopeerde job");
    ids.add(j.id);keys.add(eventKey(j));
  }
}
function time(now: number, previous=0) { if(!int(now,previous,MAX_AT-600_000)) throw new Error("Ongeldige klok"); }
function allowed(businessId:string,t:Trigger,consent:Consent) {
  return consent.businessId===businessId&&consent.subjectId===t.subjectId&&consent.channel===t.channel&&consent.allowed===true;
}
function select(businessId:string,jobs:readonly AutomationJob[],jobId:string,now:number){
  scoped(businessId,jobs);
  const job=jobs.find(j=>j.id===jobId);
  if(!job)throw new Error("Job niet gevonden");
  time(now,job.updatedAt);
  return job;
}
function settle(job:AutomationJob,status:JobStatus,now:number,dueAt=now):AutomationJob{
  const {leaseUntil: _until,leaseToken: _token,...rest}=job;
  void _until; void _token;
  return {...rest,status,updatedAt:now,dueAt};
}
/** authorize passes a verified scheduler permission; consent is a trusted snapshot, not request input. */
export function enqueueDryRun(businessId:string,jobs:readonly AutomationJob[],trigger:Trigger,jobId:string,now:number,consent:Consent,authorized:boolean,maxAttempts=3):{job:AutomationJob;repeated:boolean}{
  scoped(businessId,jobs); validateTrigger(trigger);time(now);
  if(authorized!==true||!allowed(businessId,trigger,consent))throw new Error("Geen toestemming");
  const existing=jobs.find(j=>eventKey(j)===eventKey(trigger));
  if(existing){
    if(existing.subjectId!==trigger.subjectId)throw new Error("Eventconflict");
    return {job:existing,repeated:true};
  }
  if(!id(jobId)||jobs.some(j=>j.id===jobId)||!int(maxAttempts,1,5))throw new Error("Ongeldige job");
  return {repeated:false,job:{eventId:trigger.eventId,ruleId:trigger.ruleId,subjectId:trigger.subjectId,channel:trigger.channel,businessId,id:jobId,mode:"dry-run",status:"queued",attempts:0,maxAttempts,dueAt:now,updatedAt:now}};
}
/** A lease must be persisted with compare-and-swap; caller supplies fresh worker-generated token. */
export function claimDryRun(businessId:string,jobs:readonly AutomationJob[],jobId:string,leaseToken:string,now:number,leaseMs:number,consent:Consent):AutomationJob{
  const job=select(businessId,jobs,jobId,now);
  if(!id(leaseToken)||!int(leaseMs,1000,300_000))throw new Error("Ongeldige lease");
  if(!(["queued","retry"].includes(job.status)&&job.dueAt<=now)&&!(job.status==="leased"&&job.leaseUntil!<=now))throw new Error("Job niet beschikbaar");
  if(!allowed(businessId,job,consent))return settle(job,"cancelled",now);
  if(job.attempts===job.maxAttempts)return settle(job,"dead",now);
  return {...job,status:"leased",attempts:job.attempts+1,updatedAt:now,leaseToken,leaseUntil:now+leaseMs};
}
/** Completion means only simulation. Attempt number plus token prevents stale worker completion. */
export function completeDryRun(businessId:string,jobs:readonly AutomationJob[],jobId:string,leaseToken:string,attempt:number,now:number,outcome:"simulated"|"retryable"|"permanent",consent:Consent):AutomationJob{
  const job=select(businessId,jobs,jobId,now);
  if(job.status!=="leased"||job.leaseToken!==leaseToken||job.attempts!==attempt||job.leaseUntil!<=now)throw new Error("Verouderde of ongeldige lease");
  if(!["simulated","retryable","permanent"].includes(outcome))throw new Error("Ongeldige uitkomst");
  if(!allowed(businessId,job,consent))return settle(job,"cancelled",now);
  if(outcome==="simulated")return settle(job,"simulated",now);
  if(outcome==="permanent"||job.attempts>=job.maxAttempts)return settle(job,"dead",now);
  return settle(job,"retry",now,now+Math.min(300_000,1000*2**(job.attempts-1)));
}
