import { expect,test } from "vitest";
import { canAdmin,changeMembership,type Membership } from "@/lib/product-cores/admin";
const businessId = "synthetic";
const members: Membership[] = [
  {businessId,userId:"owner",role:"owner",active:true},
  {businessId,userId:"admin",role:"admin",active:true},
  {businessId,userId:"staff",role:"staff",active:true},
  {businessId,userId:"reader",role:"viewer",active:true},
  {businessId,userId:"inactive",role:"admin",active:false},
];
test("least privilege, inactive membership and release approval",()=>{
  expect(canAdmin(businessId,members,"owner","release")).toBe(true);
  expect(canAdmin(businessId,members,"admin","release")).toBe(false);
  expect(canAdmin(businessId,members,"staff","configure")).toBe(false);
  expect(canAdmin(businessId,members,"reader","operate")).toBe(false);
  expect(canAdmin(businessId,members,"inactive","read")).toBe(false);
  expect(canAdmin(businessId,members,"missing","read")).toBe(false);
});
test("tenant mismatch and duplicate identity fail closed",()=>{
  expect(()=>canAdmin("other",members,"owner","read")).toThrow("werkruimte");
  expect(()=>canAdmin(businessId,[...members,members[0]],"owner","read")).toThrow("lidmaatschap");
});
test("admins may manage staff, not themselves or elevated roles",()=>{
  const result=changeMembership(businessId,members,"admin",{userId:"staff",role:"viewer",active:true});
  expect(result.audit).toMatchObject({previousRole:"staff",nextRole:"viewer",actorId:"admin",targetId:"staff"});
  expect(members[2].role).toBe("staff");
  for(const command of [{userId:"admin",role:"owner" as const,active:true},{userId:"staff",role:"owner" as const,active:true},{userId:"owner",role:"staff" as const,active:false}]) expect(()=>changeMembership(businessId,members,"admin",command)).toThrow("Geen toegang");
  expect(()=>changeMembership(businessId,members,"staff",{userId:"reader",role:"staff",active:true})).toThrow("Geen toegang");
});
test("owner may delegate management; active owner remains; no self changes",()=>{
  const result=changeMembership(businessId,members,"owner",{userId:"admin",role:"owner",active:true});
  const changed=changeMembership(businessId,result.members,"admin",{userId:"owner",role:"staff",active:false});
  expect(changed.members.filter(m=>m.active&&m.role==="owner").map(m=>m.userId)).toEqual(["admin"]);
  expect(()=>changeMembership(businessId,members,"owner",{userId:"owner",role:"owner",active:false})).toThrow("Geen toegang");
});
test("replay is a no-op, audit exposes only bounded metadata",()=>{
  expect(changeMembership(businessId,members,"owner",{userId:"staff",role:"staff",active:true})).toEqual({members,audit:null});
  const out=changeMembership(businessId,members,"owner",{userId:"new",role:"viewer",active:true});
  expect(out.audit).toEqual({businessId,actorId:"owner",targetId:"new",action:"membership.changed",previousRole:null,nextRole:"viewer",previousActive:null,nextActive:true});
});
