import { expect, test } from "vitest";
import { approveQuote, calculateEstimate, concludeQuote, createEstimate, quotePipeline, type QuoteConfig, type Intake } from "@/lib/product-cores/quotation";
const config: QuoteConfig = { businessId: "example-service", currency: "SRD", baseCents: 10000, rules: [{ id: "rooms", unitCents: 5000, minimum: 1, maximum: 10 },{ id: "extra", unitCents: 7500, minimum: 0, maximum: 1 }] };
const intake: Intake = { requestKey: "req-1", quantities: { rooms: 2, extra: 1 } };
const estimate = () => createEstimate(config, [], intake, "quote-1").quote;
const approve = () => approveQuote(config.businessId, [estimate()], "quote-1", 27000, "2027-01-15", "2027-01-12", "Fictieve inspectie");
test("prijsregels en hoeveelheid begrensd, bedragen geheel en uit configuratie", () => {
  expect(calculateEstimate(config, intake)).toMatchObject({ cents: 27500, currency: "SRD" });
  const invalidQuantities: Record<string, number>[] = [{ rooms: 0 }, { rooms: 11 }, { rooms: 2, extra: 2 }, { rooms: 1.2 }];
  for (const quantities of invalidQuantities)
    expect(() => calculateEstimate(config, { ...intake, quantities })).toThrow("Ongeldige hoeveelheid");
  expect(() => calculateEstimate(config, { ...intake, quantities: { rooms: 2, invalid: 1 } })).toThrow("Onbekend intakeveld");
  expect(() => calculateEstimate({ ...config, baseCents: 1.5 }, intake)).toThrow("prijsconfiguratie");
});
test("positief minimum is verplicht; weglaten van optionele extra is geldig", () => {
  expect(() => calculateEstimate(config, { ...intake, quantities: {} })).toThrow("Verplicht intakeveld ontbreekt");
  expect(calculateEstimate(config, { ...intake, quantities: { rooms: 2 } })).toMatchObject({ cents: 20000 });
});
test("intake herhaling geeft vastgelegde indicatie, gewijzigde payload geweigerd", () => {
  const q = estimate();
  expect(createEstimate({ ...config, baseCents: 1 }, [q], { ...intake, quantities: { extra: 1, rooms: 2 } }, "unused")).toEqual({ quote: q, repeated: true });
  expect(() => createEstimate(config, [q], { ...intake, quantities: { rooms: 3 } }, "id")).toThrow("Intakesleutel");
});
test("indicatie is nog niet aanvaardbaar; finale afwijking vereist beoordeling", () => {
  const q = estimate();
  expect(() => concludeQuote(config.businessId, [q], q.id, "accepted", "2027-01-12")).toThrow("goedgekeurde");
  expect(() => approveQuote(config.businessId, [q], q.id, 27000, "2027-01-15", "2027-01-12")).toThrow("reden");
  expect(approve()).toMatchObject({ status: "approved", finalCents: 27000 });
  expect(q.status).toBe("indicative");
});
test("expiratie, herhaalde acceptatie en terminale status", () => {
  const approved = approve();
  const accepted = concludeQuote(config.businessId, [approved], approved.id, "accepted", "2027-01-15");
  expect(accepted.status).toBe("accepted");
  expect(concludeQuote(config.businessId, [accepted], accepted.id, "accepted", "2027-01-16")).toEqual(accepted);
  expect(() => concludeQuote(config.businessId, [accepted], accepted.id, "declined", "2027-01-12")).toThrow("Alleen goedgekeurde offertes");
  expect(() => concludeQuote(config.businessId, [approved], approved.id, "accepted", "2027-01-16")).toThrow("geldigheid");
  expect(() => concludeQuote(config.businessId, [approved], approved.id, "declined", "2027-01-16")).toThrow("geldigheid");
  expect(() => concludeQuote(config.businessId, [approved], approved.id, "expired", "2027-01-15")).toThrow("geldigheid");
  expect(concludeQuote(config.businessId, [approved], approved.id, "expired", "2027-01-16").status).toBe("expired");
});
test("pipeline telt indicatie, geldige offertes en aanvaarde bedragen apart; tenantmismatch faalt", () => {
  const a = approve(), accepted = concludeQuote(config.businessId, [a], a.id, "accepted", "2027-01-12");
  const second = createEstimate(config, [accepted], { ...intake, requestKey: "req-2" }, "quote-2").quote;
  expect(quotePipeline(config.businessId, [accepted,second], "2027-01-16", "SRD")).toEqual({ currency: "SRD", indicativeCents: 27500, approvedCents: 0, acceptedCents: 27000 });
  expect(quotePipeline(config.businessId, [a], "2027-01-16", "SRD").approvedCents).toBe(0);
  expect(quotePipeline(config.businessId, [accepted], "2027-01-12", "USD").acceptedCents).toBe(0);
  expect(() => quotePipeline("other-tenant", [accepted], "2027-01-12", "SRD")).toThrow("werkruimte");
});
