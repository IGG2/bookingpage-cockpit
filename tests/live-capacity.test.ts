import { describe, expect, it, vi } from "vitest";
import { liveCapacity, readSupabaseCapacity, readVercelCapacity } from "../src/integrations/capacity";
const response = (value: unknown, status = 200) => new Response(JSON.stringify(value),{status});
const vercel = { token:"synthetic",scope:"team_fixture",limit:200 };
const supabase = {token:"synthetic",scope:"org_fixture",limit:2};
const project = (id:string) => ({id,accountId:vercel.scope});
const sb = (ref:string,name:string,status:string,scope=supabase.scope) => ({ref,name,status,organization_slug:scope});
describe("live capacity — provider requests are mocked",()=>{
  it("counts every Vercel page including paused projects, with fixed read-only scope",async()=>{
    const read = vi.fn().mockResolvedValueOnce(response({projects:[project("p1")],pagination:{count:1,next:42}}))
      .mockResolvedValueOnce(response({projects:[{...project("p2"),paused:true}],pagination:{count:1,next:null}}));
    const result = await readVercelCapacity(vercel,read);
    expect(result).toMatchObject({status:"ok",metric:{used:2,limit:200}});
    expect(read).toHaveBeenCalledTimes(2);
    expect(new URL(read.mock.calls[1][0]).searchParams.get("from")).toBe("42");
    for (const [url,init] of read.mock.calls) {
      expect(new URL(url).origin).toBe("https://api.vercel.com");
      expect(new URL(url).searchParams.get("teamId")).toBe(vercel.scope);
      expect(init).toMatchObject({method:"GET",cache:"no-store",redirect:"error"});
    }
  });
  it("does not invent partial counts on auth failures, duplicates or wrong team",async()=>{
    const read = vi.fn().mockResolvedValueOnce(response({projects:[project("p1")],pagination:{count:1,next:42}}))
      .mockResolvedValueOnce(response({},403));
    expect(await readVercelCapacity(vercel,read)).toMatchObject({status:"unavailable",metric:{used:null},observedAt:null});
    for (const projects of [[project("p1"),project("p1")],[{id:"foreign",accountId:"team_elsewhere"}]]) {
      expect(await readVercelCapacity(vercel,vi.fn().mockResolvedValue(response({projects,pagination:{count:projects.length}})))).toMatchObject({status:"unavailable",metric:{used:null}});
    }
  });
  it("limits Supabase to the configured org, excludes paused but accounts for staging",async()=>{
    const read = vi.fn().mockResolvedValue(response([sb("p1","primary","ACTIVE_HEALTHY"),sb("p2","old","INACTIVE"),
      sb("p3","bp-platform-staging","ACTIVE_HEALTHY"),sb("deleted","obsolete","REMOVED"),sb("p4","other","ACTIVE_HEALTHY","other_org")]));
    expect(await readSupabaseCapacity(supabase,read)).toMatchObject({status:"ok",metric:{used:2,limit:null},staging:"actief"});
    expect(read).toHaveBeenCalledWith("https://api.supabase.com/v1/projects",expect.objectContaining({method:"GET",cache:"no-store",redirect:"error"}));
  });
  it("does not claim free slots for inaccessible org or invalid payload",async()=>{
    for (const payload of [[],[sb("p","other","ACTIVE_HEALTHY","other_org")],{},[{ref:"p"}]]) {
      expect(await readSupabaseCapacity(supabase,vi.fn().mockResolvedValue(response(payload)))).toMatchObject({status:"unavailable",metric:{used:null}});
    }
    for (const status of ["UNKNOWN","UNRECOGNIZED"]) {
      expect(await readSupabaseCapacity(supabase,vi.fn().mockResolvedValue(response([sb("p","example",status)])))).toMatchObject({status:"unavailable",metric:{used:null,limit:null}});
    }
    const r=await readSupabaseCapacity(supabase,vi.fn().mockResolvedValue(response([sb("p","bp-platform-staging","COMING_UP")])));
    expect(r.staging).toBe("status controleren");
  });
  it("never calls providers in demo or preview; requires explicit production enablement and scopes",async()=>{
    const read = vi.fn();
    const env = {VERCEL_ENV:"preview",INFRA_LIVE_ENABLED:"1",INFRA_VERCEL_READ_TOKEN:"synthetic",INFRA_SUPABASE_READ_TOKEN:"synthetic"};
    expect(await liveCapacity(true,env,read)).toHaveLength(2);
    expect(await liveCapacity(false,env,read)).toEqual([]);
    expect(await liveCapacity(false,{VERCEL_ENV:"production"},read)).toEqual([]);
    expect(await liveCapacity(false,{VERCEL_ENV:"production",INFRA_LIVE_ENABLED:"1"},read)).toMatchObject([{status:"unconfigured"},{status:"unconfigured"}]);
    expect(read).not.toHaveBeenCalled();
  });
  it("rejects a full Vercel page without pagination metadata", async()=>{
    expect(await readVercelCapacity(vercel,vi.fn().mockResolvedValue(response({projects:Array.from({length:100},(_,i)=>project("p"+i)),pagination:{count:100}})))).toMatchObject({status:"unavailable",metric:{used:null}});
  });
  it("reports a missing limit as unknown even with legitimate usage",async()=>{
    const result = await readVercelCapacity({...vercel,limit:null},vi.fn().mockResolvedValue(response({projects:[project("p1")],pagination:{count:1}})));
    expect(result.metric).toMatchObject({used:1,limit:null});
  });
});
