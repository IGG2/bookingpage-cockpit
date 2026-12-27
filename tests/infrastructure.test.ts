import { describe, it, expect } from "vitest";
import { capacity, example, knownCost, parseSnapshot } from "../src/lib/infrastructure";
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
    expect(projectProductType({...p,name:"demo-webshop"})).toBe("webshop");
    expect(projectProductType({...p,name:"ambiguous"})).toBe("onbevestigd");
    expect(groupProjects([p,{...p,productType:"webshop"}]).map(g=>[g.type,g.projects.length])).toEqual([["webshop",1],["bookingpage",1]]);
    expect(parseSnapshot(JSON.stringify({...example,projects:[{...p,productType:"invalid"}]}))).toBeNull();
  });
});
