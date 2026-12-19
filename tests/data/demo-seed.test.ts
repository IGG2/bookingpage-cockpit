import { describe, expect, it } from "vitest";
import { seedDemo, seedWerkdag } from "@/data/demo-seed";
import { MemoryRepo } from "@/data/memory-repo";
import type { Table } from "@/data/repo";

describe("synthetic demo links across independent instances", () => {
  for (const seed of [seedDemo, seedWerkdag]) {
    it(`${seed.name} preserves fixture IDs and relationships, not user mutations`, async () => {
      const a = new MemoryRepo();
      const b = new MemoryRepo();
      await Promise.all([seed(a), seed(b)]);
      const tables: Table[] = ["contacts", "deals", "touchpoints", "projects", "tasks", "payments", "subscriptions", "fx_rates", "goals", "notes"];
      const allIds: string[] = [];
      for (const table of tables) {
        const ids = (await a.list(table)).map(row => row.id);
        expect(ids).toEqual((await b.list(table)).map(row => row.id));
        allIds.push(...ids);
      }
      expect(new Set(allIds).size).toBe(allIds.length);
      const contact = (await a.list("contacts")).find(c => c.name === "Salon Glow")!;
      const deal = (await a.list("deals")).find(d => d.contact_id === contact.id)!;
      expect((await b.list("deals")).find(d => d.id === deal.id)?.contact_id).toBe(contact.id);
      await a.update("deals", deal.id, { next_action: "Changed only in A" });
      const newA = await a.insert("contacts", { name: "Fictieve test A" });
      const newB = await b.insert("contacts", { name: "Fictieve test B" });
      expect(newA.id).not.toBe(newB.id);
      expect((await b.list("deals")).find(d => d.id === deal.id)?.next_action).not.toBe("Changed only in A");
    });
  }
});
