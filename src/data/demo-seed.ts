import { createHash } from "node:crypto";
import { bookingQuoteNote, bookingQuoteText, DEFAULT_BOOKING_QUOTE } from "@/lib/booking-quotes";
import type { Table, NewRow } from "./repo";
import { addDays, format } from "date-fns";
import { MemoryRepo } from "./memory-repo";
import { localDay } from "@/lib/today";

const d = (n: number) => format(addDays(new Date(localDay(new Date()) + "T12:00:00"), n), "yyyy-MM-dd");
const ts = (n: number) => new Date(Date.now() + n * 86400000).toISOString();

// Vaste fixture-identiteiten over serverless instanties heen; geen persistentieclaim voor demo-mutaties.
function fixtureId(table: string, key: string) {
  const h = createHash("sha256").update(`cockpit-demo-v1:${table}:${key}`).digest("hex");
  return `${h.slice(0,8)}-${h.slice(8,12)}-4${h.slice(13,16)}-8${h.slice(17,20)}-${h.slice(20,32)}`;
}
const fixture = <T extends Table>(repo: MemoryRepo, table: T, key: string, row: NewRow<T>) =>
  repo.insertFixture(table, row, fixtureId(table, key));

/** Voorbeelddata zodat de demo meteen iets laat zien. */
export async function seedDemo(repo: MemoryRepo) {
  const c = async (name: string, industry: string, ch: "whatsapp" | "instagram" | "facebook", phone?: string) =>
    (await fixture(repo, "contacts", name, { name, industry, source_channel: ch, phone: phone ?? null })).id;
  const glow = await c("Salon Glow", "Kapsalon", "whatsapp", "+597 555 0190");
  const joy = await c("Nails by Joy", "Nagelstudio", "instagram");
  const ray = await c("Coach Ray Fit", "Coach", "whatsapp");
  const kev = await c("Barber Kev", "Barbershop", "facebook");
  const lux = await c("Lux Lashes", "Wimperstudio", "instagram");
  const mama = await c("Mama's Roti Shop", "Restaurant", "whatsapp");
  const bloom = await c("Studio Bloom", "Schoonheidssalon", "instagram");
  const serene = await c("Spa Serene", "Spa", "whatsapp", "+597 555 0191");
  await repo.update("contacts", glow, { booking_system: "geen" });
  await repo.update("contacts", bloom, { booking_system: "heeft", booking_system_name: "eigen app" });
  await repo.update("contacts", serene, { booking_system: "geen" });

  await fixture(repo, "deals", glow, { contact_id: glow, service: "booking", value_cents: 450000, currency: "SRD", stage: "offerte", probability: 60, next_action: "Offerte nabellen", next_action_date: d(-1), expected_close: d(10) });
  await fixture(repo, "deals", joy, { contact_id: joy, service: "booking", value_cents: 35000, currency: "USD", stage: "gesprek", probability: 40, next_action: "Demo sturen", next_action_date: d(0), expected_close: d(14) });
  await fixture(repo, "deals", ray, { contact_id: ray, service: "website", value_cents: 60000, currency: "USD", stage: "benaderd", probability: 20, next_action: null, next_action_date: null, expected_close: d(25) });
  await fixture(repo, "deals", lux, { contact_id: lux, service: "booking", value_cents: 300000, currency: "SRD", stage: "nieuw", probability: 10, next_action: "Eerste bericht sturen", next_action_date: d(2) });
  await fixture(repo, "deals", bloom, { contact_id: bloom, service: "booking", value_cents: 250000, currency: "SRD", stage: "prospect", probability: 10, next_action: "Overstap-pitch sturen", next_action_date: d(1) });
  const sereneDeal = await fixture(repo, "deals", serene, { contact_id: serene, service: "booking", value_cents: 600000, currency: "SRD", stage: "demo", probability: 70, next_action: "Demo bespreken", next_action_date: d(1), expected_close: d(7) });
  const won = await fixture(repo, "deals", kev, { contact_id: kev, service: "booking", value_cents: 40000, currency: "USD", stage: "gewonnen", probability: 100, won_at: ts(-20) });
  await fixture(repo, "deals", mama, { contact_id: mama, service: "bestel", value_cents: 500000, currency: "SRD", stage: "gewonnen", probability: 100, won_at: ts(-30) });

  for (const [cid, ch, dir, n, rep] of [
    [glow, "whatsapp", "uit", -4, false], [joy, "instagram", "uit", -3, true], [joy, "instagram", "in", -2, false],
    [ray, "whatsapp", "uit", -6, false], [serene, "whatsapp", "uit", -1, false], [kev, "facebook", "uit", -20, true], [mama, "whatsapp", "uit", -30, true],
  ] as const) await fixture(repo, "touchpoints", `${cid}:${ch}:${dir}:${n}`, { contact_id: cid, channel: ch, direction: dir, replied: rep, at: ts(n), ...(cid===joy&&dir==="in" ? {note:"Ja graag"} : {}) });

  const pKev = await fixture(repo, "projects", "barber-kev", { deal_id: won.id, name: "Barber Kev", type: "booking", stage: "bouw", deadline: d(4), github_repo: "vercel/next.js" });
  const pMama = await fixture(repo, "projects", "mama-roti", { name: "Mama's Roti Shop", type: "bestel", stage: "live", live_url: "https://example.com" });

  await fixture(repo, "tasks", "Mobiele boekingsflow testen", { title: "Mobiele boekingsflow testen", project_id: pKev.id, workstream: "klantwerk", status: "bezig", priority: "hoog", due_date: d(0), next_step: "Boek een testsessie op een smal scherm en controleer de bevestiging." });
  await fixture(repo, "tasks", "Behandelingen en tarieven invoeren", { title: "Behandelingen en tarieven invoeren", project_id: pKev.id, workstream: "klantwerk", status: "afgerond", due_date: d(-3) });
  await fixture(repo, "tasks", "Portfolio-demo bijwerken", { title: "Portfolio-demo bijwerken", workstream: "demos", status: "wacht_op_feedback", due_date: d(4), next_step: "Verwerk de opmerkingen over de fotogalerij." });
  await fixture(repo, "tasks", "Herinneringen testen", { title: "Herinneringen testen", workstream: "platform", status: "geblokkeerd", priority: "hoog", next_step: "Wacht op verificatie van de testafzender." });
  await fixture(repo, "tasks", "Nieuwe salons opvolgen", { title: "Nieuwe salons opvolgen", workstream: "sales", status: "te_doen", due_date: d(-1), next_step: "Werk de reacties op de eerder verstuurde demo’s bij." });
  await fixture(repo, "tasks", "Weekcontent voorbereiden", { title: "Weekcontent voorbereiden", workstream: "marketing", status: "te_doen", due_date: d(5) });
  await fixture(repo, "tasks", "Meldingen controleren", { title: "Meldingen controleren", workstream: "beheer", status: "afgerond" });

  await fixture(repo, "payments", "serene-deposit", { deal_id: sereneDeal.id, amount_cents: 150000, currency: "SRD", type: "aanbetaling", status: "ontvangen", date: d(-1) });
  await fixture(repo, "payments", "kev-deposit", { project_id: pKev.id, amount_cents: 20000, currency: "USD", type: "aanbetaling", status: "ontvangen", date: d(-10) });
  await fixture(repo, "payments", "kev-balance", { project_id: pKev.id, amount_cents: 20000, currency: "USD", type: "eindbetaling", status: "verwacht", date: d(6) });
  await fixture(repo, "payments", "mama-balance", { project_id: pMama.id, amount_cents: 500000, currency: "SRD", type: "eindbetaling", status: "ontvangen", date: d(-8) });
  await fixture(repo, "subscriptions", "mama-hosting", { project_id: pMama.id, plan: "Hosting + onderhoud", amount_cents: 75000, currency: "SRD", start_date: d(-60) });
  await fixture(repo, "subscriptions", "kev-hosting", { project_id: pKev.id, plan: "Hosting + onderhoud", amount_cents: 2500, currency: "USD", start_date: d(5) });
  await fixture(repo, "fx_rates", "yesterday", { date: d(-1), usd_to_srd: 36.5 });

  await fixture(repo, "goals", "Omzet", { title: "Omzet", target: 15000, current: 0, deadline: d(20), created_at: ts(-10) });
  await fixture(repo, "goals", "Nieuwe klanten dit kwartaal", { title: "Nieuwe klanten dit kwartaal", target: 12, current: 2, deadline: d(80), created_at: ts(-10) });
  await fixture(repo, "goals", "Volgers Instagram", { title: "Volgers Instagram", target: 1000, current: 340, deadline: d(110), created_at: ts(-30) });
  await fixture(repo, "notes", "pakket-klantcockpit", { body: "Idee: pakket 'Klantcockpit' aanbieden aan salons met 3+ medewerkers." });
  for (const n of [-3, -2, -1]) await repo.setRoutine(d(n), true);
}

/**
 * Operationele demo voor maandag (alleen fictieve gegevens): prioriteiten, een intake-prospect die nog op
 * "Kanaal en aanpak kiezen" staat, een intakesleutel zonder bruikbaar geheim en twee runs (gisteren 3 nieuw,
 * vandaag 0 nieuw met een bronprobleem).
 */
export async function seedWerkdag(repo: MemoryRepo) {
  await seedDemo(repo);
  const byName = new Map((await repo.list("contacts")).map((x) => [x.name, x.id]));
  for (const [name, priority] of [["Salon Glow", "A"], ["Spa Serene", "A"], ["Nails by Joy", "B"], ["Coach Ray Fit", "C"], ["Lux Lashes", "B"], ["Studio Bloom", "B"]] as const) {
    await repo.update("contacts", byName.get(name)!, { priority });
  }
  const now = new Date();
  const today = localDay(now);
  const intake = await fixture(repo, "contacts", "werkdag-intake", {
    name: "Fictieve Barbershop Centrum", industry: "Barbershop", location: "Paramaribo, Centrum", phone: "+597 555 0177", whatsapp_ok: true,
    source_channel: "whatsapp", source_url: "https://social.example/fictieve.barbershop", source_checked_on: today, priority: "A",
    pitch: "Afspraken alleen via DM; geen online agenda of prijslijst zichtbaar.", source_status: "Claude-intake", origin: "intake",
  });
  await fixture(repo, "deals", intake.id, { contact_id: intake.id, stage: "nieuw", service: "booking", next_action: "Kanaal en aanpak kiezen", next_action_date: today, outreach_channel: "whatsapp", outreach_note: "Vraag naar de drukte op zaterdag." });
  const key = { id: fixtureId("intake_keys", "werkdag"), label: "Claude-prospecting", key_prefix: "bpi_DEMO00", key_hash: "0".repeat(64), created_at: ts(-3), revoked_at: null, last_used_at: ts(0) };
  repo.store.intake_keys.push(key);
  const at = (daysAgo: number) => new Date(`${d(-daysAgo)}T11:04:00Z`).toISOString(); // 08:04 Paramaribo
  repo.store.intake_runs.push(
    { id: fixtureId("intake_runs", "yesterday"), key_id: key.id, at: at(1), dag: d(-1), ontvangen: 4, nieuw: 3, dubbel: 1, limiet: 0, overgeslagen: 5,
      focus_bron: "Facebook-bedrijfspagina's", focus_wijk: "Uitvlugt, Livorno", focus_branche: "Make-up- en vlechtstudio's", bronproblemen: [], met_verslag: true },
    { id: fixtureId("intake_runs", "today"), key_id: key.id, at: at(0), dag: today, ontvangen: 2, nieuw: 0, dubbel: 2, limiet: 0, overgeslagen: 7,
      focus_bron: "Instagram-bedrijfsprofielen", focus_wijk: "Centrum, Zorg en Hoop", focus_branche: "Barbershops",
      bronproblemen: [{ bron: "bedrijvengids.example", reden: "niet_bereikbaar" }], met_verslag: true },
  );
}


/** Losse demowerkruimte met voorbeeldmateriaal voor de zes dossieronderdelen. */
export async function seedCustomerDossier(repo: MemoryRepo) {
  const name = process.env.COCKPIT_DEMO_CUSTOMER_NAME?.trim().slice(0, 80) || "Voorbeeld Nagelstudio";
  const contact = await fixture(repo, "contacts", "customer-dossier", { name, industry: "Nagelstudio" });
  const deal = await fixture(repo, "deals", "customer-dossier", {
    contact_id: contact.id, service: "booking", stage: "demo", next_action: "Bespreek de pilot",
    next_action_date: d(3), demo_booked_on: d(-2),
  });
  const project = await fixture(repo, "projects", "customer-dossier", {
    deal_id: deal.id, name: "Bookingpage · proefproject", type: "booking", stage: "bouw",
  });
  await Promise.all([
    fixture(repo, "touchpoints", "customer-dossier", {
      contact_id: contact.id, deal_id: deal.id, at: ts(-1), channel: "whatsapp", direction: "in", note: "Bedankt, ik wil de demo bekijken.",
    }),
    fixture(repo, "notes", "customer-dossier", {
      contact_id: contact.id, body: bookingQuoteNote(deal.id, DEFAULT_BOOKING_QUOTE, bookingQuoteText(name, DEFAULT_BOOKING_QUOTE)),
    }),
    fixture(repo, "tasks", "customer-dossier", {
      project_id: project.id, workstream: "klantwerk", title: "Controleer de proefboeking", status: "bezig", next_step: "Open de testagenda.",
    }),
    fixture(repo, "payments", "customer-dossier", {
      deal_id: deal.id, project_id: project.id, amount_cents: 100000, currency: "SRD", status: "verwacht", type: "aanbetaling", date: d(5),
    }),
    fixture(repo, "customer_appointments", "customer-dossier", {
      contact_id: contact.id, title: "Demo bespreken", scheduled_on: d(3), scheduled_time: "10:30", status: "gepland",
    }),
    fixture(repo, "contacts", "customer-dossier-empty", { name: "Ander voorbeeldcontact" }),
  ]);
}
