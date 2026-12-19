/** Quotation Core v0.1.0 — calculator and lifecycle decisions, never a document or message provider. */
export const QUOTATION_CORE_VERSION = "0.1.0";
export type QuoteCurrency = "SRD" | "USD" | "JMD" | "EUR";
export type Rate = { readonly id: string; readonly unitCents: number; readonly minimum: number; readonly maximum: number };
export type QuoteConfig = { readonly businessId: string; readonly currency: QuoteCurrency; readonly baseCents: number; readonly rules: readonly Rate[] };
export type Intake = { readonly requestKey: string; readonly quantities: Readonly<Record<string, number>> };
export type Estimate = { readonly currency: QuoteCurrency; readonly cents: number; readonly lines: readonly { id: string; quantity: number; unitCents: number }[]; readonly baseCents: number };
export type QuoteStatus = "indicative" | "approved" | "accepted" | "declined" | "expired";
export type Quote = { readonly businessId: string; readonly id: string; readonly intake: Intake; readonly estimate: Estimate; readonly status: QuoteStatus; readonly finalCents?: number; readonly validUntil?: string; readonly reviewReason?: string };
const id = (s: string) => typeof s === "string" && /^[a-zA-Z0-9_-]{1,128}$/.test(s);
const integer = (n: number, min: number, max: number) => Number.isSafeInteger(n) && n >= min && n <= max;
const currency = (c: string) => ["SRD", "USD", "JMD", "EUR"].includes(c);
function validDate(s: string) {
  if (typeof s !== "string" || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + "T00:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}
function validateConfig(config: QuoteConfig) {
  if (!id(config.businessId) || !currency(config.currency) || !integer(config.baseCents, 0, 100_000_000) || config.rules.length > 100) throw new Error("Ongeldige prijsconfiguratie");
  const ids = new Set<string>();
  for (const rule of config.rules) {
    if (!id(rule.id) || ids.has(rule.id) || !integer(rule.unitCents, 0, 100_000_000) || !integer(rule.minimum, 0, 1000) || !integer(rule.maximum, rule.minimum, 1000))
      throw new Error("Ongeldige prijsregel");
    ids.add(rule.id);
  }
}
function normalize(intake: Intake): Intake {
  if (!id(intake.requestKey) || !intake.quantities || typeof intake.quantities !== "object" || Array.isArray(intake.quantities)) throw new Error("Ongeldige intake");
  const entries = Object.entries(intake.quantities).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
  if (entries.length > 100 || entries.some(([k,v]) => !id(k) || !integer(v, 0, 1000))) throw new Error("Ongeldige hoeveelheid");
  return { requestKey: intake.requestKey, quantities: Object.fromEntries(entries) };
}
export function calculateEstimate(config: QuoteConfig, intake: Intake): Estimate {
  validateConfig(config);
  const { quantities } = normalize(intake);
  if (Object.keys(quantities).some(k => !config.rules.some(r => r.id === k))) throw new Error("Onbekend intakeveld");
  const lines = [...config.rules].sort((a,b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0).map(r => {
    const provided = Object.hasOwn(quantities, r.id);
    if (!provided && r.minimum > 0) throw new Error("Verplicht intakeveld ontbreekt");
    const quantity = provided ? quantities[r.id] : 0;
    if (!integer(quantity, r.minimum, r.maximum)) throw new Error("Ongeldige hoeveelheid");
    return { id: r.id, quantity, unitCents: r.unitCents };
  });
  const cents = config.baseCents + lines.reduce((total, line) => total + line.quantity * line.unitCents, 0);
  if (!integer(cents, 0, 100_000_000)) throw new Error("Prijsindicatie buiten grenzen");
  return { currency: config.currency, cents, baseCents: config.baseCents, lines };
}
function scoped(businessId: string, quotes: readonly Quote[]) {
  if (!id(businessId)) throw new Error("Ongeldige werkruimte");
  const ids = new Set<string>(), keys = new Set<string>();
  for (const q of quotes) {
    if (q.businessId !== businessId) throw new Error("Ongeldige werkruimte");
    const intake = normalize(q.intake), estimate = q.estimate;
    const final = q.status !== "indicative";
    if (!id(q.id) || ids.has(q.id) || keys.has(intake.requestKey) || !["indicative", "approved", "accepted", "declined", "expired"].includes(q.status)
      || !currency(estimate.currency) || !integer(estimate.cents, 0, 100_000_000) || !integer(estimate.baseCents, 0, 100_000_000)
      || estimate.lines.some(l => !id(l.id) || !integer(l.quantity, 0, 1000) || !integer(l.unitCents, 0, 100_000_000))
      || estimate.cents !== estimate.baseCents + estimate.lines.reduce((s,l) => s + l.quantity * l.unitCents, 0)
      || (final && (!integer(q.finalCents!, 0, 100_000_000) || !validDate(q.validUntil!)))
      || (!final && (q.finalCents !== undefined || q.validUntil !== undefined))) throw new Error("Ongeldige offertegegevens");
    ids.add(q.id); keys.add(intake.requestKey);
  }
}
export function createEstimate(config: QuoteConfig, quotes: readonly Quote[], intake: Intake, quoteId: string): { quote: Quote; repeated: boolean } {
  validateConfig(config); scoped(config.businessId, quotes);
  const request = normalize(intake);
  const existing = quotes.find(q => q.intake.requestKey === request.requestKey);
  if (existing) {
    if (JSON.stringify(normalize(existing.intake)) !== JSON.stringify(request)) throw new Error("Intakesleutel is al gebruikt");
    return { quote: existing, repeated: true };
  }
  if (!id(quoteId) || quotes.some(q => q.id === quoteId)) throw new Error("Ongeldige offerte-ID");
  return { repeated: false, quote: { businessId: config.businessId, id: quoteId, intake: request, estimate: calculateEstimate(config, request), status: "indicative" } };
}
function getQuote(businessId: string, quotes: readonly Quote[], quoteId: string) {
  scoped(businessId, quotes);
  const quote = quotes.find(q => q.id === quoteId);
  if (!quote) throw new Error("Offerte niet gevonden");
  return quote;
}
/** Owner review only; approving is not sending or signing the offer. */
export function approveQuote(businessId: string, quotes: readonly Quote[], quoteId: string, finalCents: number, validUntil: string, today: string, reviewReason?: string): Quote {
  const q = getQuote(businessId, quotes, quoteId);
  if (!integer(finalCents, 0, 100_000_000) || !validDate(validUntil) || !validDate(today) || validUntil < today) throw new Error("Ongeldig bedrag of geldigheid");
  if (reviewReason !== undefined && (typeof reviewReason !== "string" || reviewReason.length > 500)) throw new Error("Ongeldige beoordelingsreden");
  if (finalCents !== q.estimate.cents && !reviewReason?.trim()) throw new Error("Prijsafwijking vereist een reden");
  if (q.status === "approved" && q.finalCents === finalCents && q.validUntil === validUntil && (q.reviewReason ?? "") === (reviewReason?.trim() ?? "")) return q;
  if (q.status !== "indicative") throw new Error("Offerte is al beoordeeld");
  return { ...q, status: "approved", finalCents, validUntil, ...(reviewReason?.trim() ? { reviewReason: reviewReason.trim() } : {}) };
}
/** Acceptance requires separate verified customer authorization and conditional storage in a server adapter. */
export function concludeQuote(businessId: string, quotes: readonly Quote[], quoteId: string, next: "accepted" | "declined" | "expired", today: string): Quote {
  const q = getQuote(businessId, quotes, quoteId);
  if (!["accepted","declined","expired"].includes(next) || !validDate(today)) throw new Error("Ongeldige status");
  if (q.status === next) return q;
  if (q.status !== "approved" || !q.validUntil) throw new Error("Alleen goedgekeurde offertes kunnen worden afgesloten");
  if (next === "expired" ? today <= q.validUntil : today > q.validUntil) throw new Error("Offertegeldigheid is verstreken of nog actief");
  return { ...q, status: next };
}
/** Separate uncertain pipeline from accepted contracted amounts; no assumption of payment/recognized revenue. */
export function quotePipeline(businessId: string, quotes: readonly Quote[], today: string, targetCurrency: QuoteCurrency) {
  scoped(businessId, quotes);
  if (!validDate(today) || !currency(targetCurrency)) throw new Error("Ongeldige rapportage");
  const totals = { indicativeCents: 0, approvedCents: 0, acceptedCents: 0 };
  for (const q of quotes) {
    if (q.estimate.currency !== targetCurrency) continue;
    if (q.status === "indicative") totals.indicativeCents += q.estimate.cents;
    if (q.status === "approved" && q.validUntil! >= today) totals.approvedCents += q.finalCents!;
    if (q.status === "accepted") totals.acceptedCents += q.finalCents!;
  }
  if (Object.values(totals).some(n => !Number.isSafeInteger(n))) throw new Error("Rapportagetotaal buiten grenzen");
  return { currency: targetCurrency, ...totals };
}
