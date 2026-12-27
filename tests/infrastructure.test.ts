import { describe, it, expect, vi } from "vitest";
import { capacity, example, knownCost, parseSnapshot, parseProjectInventory, mergeProjectInventory, projectKey, infrastructureAccess, type Project } from "../src/lib/infrastructure";
describe("infrastructure usage", () => {
  it("classifies each exact threshold", () => {
    for (const [used,level] of [[0,"normal"],[69.99,"normal"],[70,"warning"],[85,"high"],[95,"critical"],[120,"critical"]] as const) {
      expect(capacity({name:"x",used,limit:100,unit:"GB"}).level).toBe(level);
    }
  });
  it("never interprets unknown or zero quota as capacity", () => {
    expect(capacity({name:"x",used:1,limit:0,unit:"GB"}).level).toBe("unknown");
    expect(capacity({name:"x",used:null,limit:100,unit:"GB"}).percent).toBeNull();
  });
  it("separates unknown and zero cost", () => expect(knownCost([{costUsd:0},{costUsd:null},{costUsd:3}])).toEqual({total:3,known:2,missing:1}));
  it("rejects malformed snapshot and unsafe urls", () => {
    expect(parseSnapshot(JSON.stringify(example))).toEqual(example);
    expect(parseSnapshot("{")).toBeNull();
    expect(parseSnapshot(JSON.stringify({...example,services:[{...example.services[0],url:"javascript:alert(1)"}]}))).toBeNull();
    expect(parseSnapshot(JSON.stringify({...example,projects:[{...example.projects[0],costUsd:-2}]}))).toBeNull();
  });
});

describe("project product grouping",()=>{
  it("uses explicit type before generic names and leaves ambiguous projects unclassified", async()=>{
    const {groupProjects,projectProductType}=await import("../src/lib/infrastructure");
    const p={name:"demo booking",provider:"Vercel",category:"demo" as const,costUsd:null};
    expect(projectProductType({...p,productType:"website"})).toBe("website");
    expect(projectProductType({...p,name:"bookingpage-demo"})).toBe("bookingpage");
    expect(projectProductType({...p,name:"demo-webshop"})).toBe("webshop");
    expect(projectProductType({...p,name:"ambiguous"})).toBe("onbevestigd");
    expect(groupProjects([p,{...p,productType:"webshop"}]).map(g=>[g.type,g.projects.length])).toEqual([["webshop",1],["bookingpage",1]]);
    expect(parseSnapshot(JSON.stringify({...example,projects:[{...p,productType:"invalid"}]}))).toBeNull();
  });
});

describe("private classification inventory",()=>{
  const a:Project={name:"sample",provider:"Vercel",account:"Example A",category:"staging",productType:"bookingpage",url:"https://example-a.vercel.app",costUsd:null};
  const b:Project={...a,account:"Example B",category:"demo",url:"https://example-b.vercel.app"};
  const v={capturedAt:"2026-01-01T00:00:00Z",projects:[a,b]};
  it("validates distinct accounts, unsafe URLs and duplicates",()=>{
    expect(parseProjectInventory(JSON.stringify(v))).toEqual(v);
    expect(projectKey(a)).not.toBe(projectKey(b));
    expect(parseProjectInventory(JSON.stringify({...v,projects:[a,a]}))).toBeNull();
    expect(parseProjectInventory(JSON.stringify({...v,projects:[{...a,url:"javascript:alert(1)"}]}))).toBeNull();
  });
  it("preserves existing matched costs and unmatched records without assigning ambiguous legacy rows",()=>{
    const old={...a,costUsd:3,client:"Fixture"};
    const unrelated:Project={name:"db",provider:"Supabase",category:"intern",costUsd:0};
    const legacy:Project={name:"sample",provider:"Vercel",category:"onbevestigd",costUsd:null};
    expect(mergeProjectInventory([old,unrelated],v)).toEqual([old,b,unrelated]);
    expect(mergeProjectInventory([legacy],v)).toEqual([a,b,legacy]);
    expect(mergeProjectInventory([legacy],{...v,projects:[a]})).toMatchObject([a]);
  });
  it("fails closed before auth on preview and handles demo, nonowner and auth error",async()=>{
    const get=vi.fn().mockResolvedValue({id:"owner"});
    expect(await infrastructureAccess(false,"preview","owner",get)).toBe("denied");
    expect(await infrastructureAccess(false,undefined,"owner",get)).toBe("denied");
    expect(await infrastructureAccess(true,"production","owner",get)).toBe("demo");
    expect(get).not.toHaveBeenCalled();
    expect(await infrastructureAccess(false,"production","owner",get)).toBe("owner");
    expect(await infrastructureAccess(false,"production","other",get)).toBe("denied");
    expect(await infrastructureAccess(false,"production","owner",vi.fn().mockRejectedValue(new Error("auth")))).toBe("denied");
  });
});
