import { expect, test } from "vitest";
import { monthPeriods } from "@/lib/finance";

test("6 terug + 3 vooruit = 10 maanden incl. huidige, met juiste grenzen", () => {
  const ps = monthPeriods(new Date("2026-12-11T15:00:00Z"), 6, 3);
  expect(ps).toHaveLength(10);
  expect(ps[0].label).toBe("jun 2026");
  expect(ps[6]).toMatchObject({ label: "dec 2026", current: true });
  expect(ps[6].period.start.toISOString().slice(0, 10)).toBe("2026-12-01");
  expect(ps[6].period.end.toISOString().slice(0, 10)).toBe("2026-12-31");
  expect(ps[8].period.end.toISOString().slice(0, 10)).toBe("2027-02-28");
});
