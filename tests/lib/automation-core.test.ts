import { expect,test } from "vitest";
import { claimDryRun,completeDryRun,enqueueDryRun,type Consent,type Trigger } from "@/lib/product-cores/automation";
const businessId="synthetic", now=10000;
const trigger:Trigger={eventId:"event",ruleId:"rule",subjectId:"contact",channel:"whatsapp"};
const consent:Consent={businessId,subjectId:"contact",channel:"whatsapp",allowed:true};
const job=()=>enqueueDryRun(businessId,[],trigger,"job",now,consent,true).job;
const leased=()=>claimDryRun(businessId,[job()],"job","lease1",now,1000,consent);
test("dry-run only, duplicate event deduplication and payload conflict",()=>{
  const original=job();
  expect(original).toMatchObject({mode:"dry-run",status:"queued",attempts:0});
  expect(enqueueDryRun(businessId,[original],trigger,"unused",now,consent,true)).toEqual({job:original,repeated:true});
  expect(()=>enqueueDryRun(businessId,[original],{...trigger,subjectId:"different"},"unused",now,{...consent,subjectId:"different"},true)).toThrow("Eventconflict");
});
test("tenant scope and consent required; revoked consent cancels claim and completion",()=>{
  expect(()=>enqueueDryRun(businessId,[],trigger,"job",now,{...consent,allowed:false},true)).toThrow("Geen toestemming");
  expect(()=>enqueueDryRun(businessId,[],trigger,"job",now,consent,false)).toThrow("Geen toestemming");
  expect(()=>claimDryRun("other",[job()],"job","lease",now,1000,consent)).toThrow("gescopeerde");
  expect(claimDryRun(businessId,[job()],"job","lease",now,1000,{...consent,allowed:false}).status).toBe("cancelled");
  expect(completeDryRun(businessId,[leased()],"job","lease1",1,now+100,"simulated",{...consent,allowed:false}).status).toBe("cancelled");
});
test("lease protects against parallel and stale workers, even if token reused",()=>{
  const first=leased();
  expect(()=>claimDryRun(businessId,[first],"job","other",now+1,1000,consent)).toThrow("niet beschikbaar");
  expect(()=>completeDryRun(businessId,[first],"job","lease1",1,now+1000,"simulated",consent)).toThrow("lease");
  const second=claimDryRun(businessId,[first],"job","lease1",now+1000,1000,consent);
  expect(second.attempts).toBe(2);
  expect(()=>completeDryRun(businessId,[second],"job","lease1",1,now+1001,"simulated",consent)).toThrow("lease");
  const result=completeDryRun(businessId,[second],"job","lease1",2,now+1001,"simulated",consent);
  expect(result).toMatchObject({status:"simulated",mode:"dry-run",attempts:2});
  expect(result.leaseToken).toBeUndefined();
  expect(()=>claimDryRun(businessId,[result],"job","lease2",now+1002,1000,consent)).toThrow("niet beschikbaar");
});
test("bounded retry, backoff and dead letter",()=>{
  const first=leased();
  const retry=completeDryRun(businessId,[first],"job","lease1",1,now+1,"retryable",consent);
  expect(retry).toMatchObject({status:"retry",dueAt:now+1001});
  expect(()=>claimDryRun(businessId,[retry],"job","two",now+1000,1000,consent)).toThrow("niet beschikbaar");
  const second=claimDryRun(businessId,[retry],"job","two",now+1001,1000,consent);
  const retry2=completeDryRun(businessId,[second],"job","two",2,now+1002,"retryable",consent);
  expect(retry2.dueAt).toBe(now+3002);
  const third=claimDryRun(businessId,[retry2],"job","three",now+3002,1000,consent);
  expect(completeDryRun(businessId,[third],"job","three",3,now+3003,"retryable",consent).status).toBe("dead");
  expect(completeDryRun(businessId,[first],"job","lease1",1,now+1,"permanent",consent).status).toBe("dead");
});
test("expired final lease goes dead; time cannot go backwards",()=>{
  const only=enqueueDryRun(businessId,[],trigger,"job",now,consent,true,1).job;
  const active=claimDryRun(businessId,[only],"job","lease",now,1000,consent);
  expect(claimDryRun(businessId,[active],"job","next",now+1000,1000,consent).status).toBe("dead");
  expect(()=>completeDryRun(businessId,[active],"job","lease",1,now-1,"simulated",consent)).toThrow("klok");
});
