import { expect, test } from "vitest";
import { responseRateByChannel } from "@/lib/outreach";
import { touch } from "../fixtures";

test("4 uit via whatsapp, 1 met reactie → 0.25", () => {
  const r = responseRateByChannel([touch({ replied: true }), touch(), touch(), touch()]);
  expect(r.whatsapp).toEqual({ sent: 4, replied: 1, rate: 0.25 });
});
test("inkomende berichten tellen niet", () => {
  expect(responseRateByChannel([touch({ direction: "in", replied: true })]).whatsapp).toEqual({ sent: 0, replied: 0, rate: 0 });
});
test("kanaal zonder berichten → rate 0", () => expect(responseRateByChannel([]).tiktok.rate).toBe(0));
