import { expect, test } from "vitest";
import { FxRateInput, PaymentInput, QuickAddLeadInput, SubscriptionInput } from "@/data/schemas";

test("lege naam geweigerd", () => expect(QuickAddLeadInput.safeParse({ name: "  ", channel: "whatsapp" }).success).toBe(false));
test("alleen naam + kanaal is genoeg", () => expect(QuickAddLeadInput.safeParse({ name: "Salon Glow", channel: "whatsapp" }).success).toBe(true));
test("onbekend kanaal geweigerd", () => expect(QuickAddLeadInput.safeParse({ name: "X", channel: "fax" }).success).toBe(false));
test("negatief bedrag geweigerd", () =>
  expect(PaymentInput.safeParse({ amount_cents: -1, currency: "SRD", type: "aanbetaling", status: "verwacht", date: "2026-12-01" }).success).toBe(false));
test("valuta buiten SRD/USD geweigerd", () =>
  expect(SubscriptionInput.safeParse({ plan: "Hosting", amount_cents: 100, currency: "EUR", start_date: "2026-12-01" }).success).toBe(false));
test("bedrag moet heel getal (centen) zijn", () =>
  expect(PaymentInput.safeParse({ amount_cents: 10.5, currency: "SRD", type: "aanbetaling", status: "verwacht", date: "2026-12-01" }).success).toBe(false));
test("koers moet positief zijn", () => expect(FxRateInput.safeParse({ date: "2026-12-01", usd_to_srd: 0 }).success).toBe(false));
test("datum moet YYYY-MM-DD zijn", () => expect(FxRateInput.safeParse({ date: "1-12-2026", usd_to_srd: 36 }).success).toBe(false));

import { ProjectInput } from "@/data/schemas";
test("live-URL moet http(s) zijn", () => expect(ProjectInput.safeParse({ name: "X", live_url: "javascript:alert(1)" }).success).toBe(false));
test("geldige live-URL", () => expect(ProjectInput.safeParse({ name: "X", live_url: "https://salon.sr" }).success).toBe(true));
test("GitHub-repo moet eigenaar/naam zijn", () => expect(ProjectInput.safeParse({ name: "X", github_repo: "../../user" }).success).toBe(false));
test("geldige GitHub-repo", () => expect(ProjectInput.safeParse({ name: "X", github_repo: "acme/salon-glow" }).success).toBe(true));
test("lege optionele velden mogen", () => expect(ProjectInput.safeParse({ name: "X", github_repo: "", live_url: "" }).success).toBe(true));
