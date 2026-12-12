import { expect, test } from "vitest";
import { workBucket, workQueue } from "@/lib/werkvoorraad";

// Maandag 14 december 2026, 08:30 in Paramaribo (= 11:30 UTC)
const now = new Date("2026-12-14T11:30:00Z");
const deal = (id: string, p: Partial<Parameters<typeof workQueue>[0][number]> = {}) => ({
  id, stage: "benaderd" as const, next_action: "Reactie opvolgen", next_action_date: "2026-12-14", service: null,
  contact_name: `Fictieve Zaak ${id}`, contact_priority: null, ...p,
});

test("bucket op de kalender van Paramaribo: te laat, vandaag, zonder volgende stap; later en gesloten vallen weg", () => {
  expect(workBucket(deal("a", { next_action_date: "2026-12-13" }), "2026-12-14")).toBe("te_laat");
  expect(workBucket(deal("a"), "2026-12-14")).toBe("vandaag");
  expect(workBucket(deal("a", { next_action_date: null }), "2026-12-14")).toBe("geen_stap");
  expect(workBucket(deal("a", { next_action: "  " }), "2026-12-14")).toBe("geen_stap");
  expect(workBucket(deal("a", { next_action_date: "2026-12-15" }), "2026-12-14")).toBeNull();
  expect(workBucket(deal("a", { stage: "gewonnen", next_action_date: null }), "2026-12-14")).toBeNull();
  // 23:30 op zondag in Paramaribo is al maandag in UTC: de lokale kalender telt.
  expect(workQueue([deal("z", { next_action_date: "2026-12-14" })], new Date("2026-12-14T02:30:00Z")).items).toEqual([]);
});

test("prioriteit A bovenaan, daarbinnen op opvolgdatum; tellingen kloppen met de lijst per filter", () => {
  const q = workQueue([
    deal("b1", { next_action_date: "2026-12-10", contact_priority: "B" }),
    deal("a2", { next_action_date: "2026-12-14", contact_priority: "A" }),
    deal("n1", { next_action_date: null }),
    deal("a1", { next_action_date: "2026-12-12", contact_priority: "A" }),
    deal("c1", { next_action_date: "2026-12-14", contact_priority: "C" }),
    deal("later", { next_action_date: "2026-12-20", contact_priority: "A" }),
  ], now);
  expect(q.items.map((i) => i.id)).toEqual(["a1", "a2", "n1", "b1", "c1"]);
  expect(q.counts).toEqual({ alle: 5, te_laat: 2, vandaag: 2, geen_stap: 1 });
  for (const f of ["alle", "te_laat", "vandaag", "geen_stap"] as const) expect(q.filter(f)).toHaveLength(q.counts[f]);
  expect(q.filter("te_laat").map((i) => i.id)).toEqual(["a1", "b1"]);
  expect(q.items[0].href).toBe("/pipeline?kaart=a1#a1");
});
