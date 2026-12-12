import { addDays, format } from "date-fns";
import { MemoryRepo } from "./memory-repo";
import { localDay } from "@/lib/today";

const d = (n: number) => format(addDays(new Date(localDay(new Date()) + "T12:00:00"), n), "yyyy-MM-dd");
const ts = (n: number) => new Date(Date.now() + n * 86400000).toISOString();

/** Voorbeelddata zodat de demo meteen iets laat zien. */
export async function seedDemo(repo: MemoryRepo) {
  const c = async (name: string, industry: string, ch: "whatsapp" | "instagram" | "facebook", phone?: string) =>
    (await repo.insert("contacts", { name, industry, source_channel: ch, phone: phone ?? null })).id;
  const glow = await c("Salon Glow", "Kapsalon", "whatsapp", "+597 555 0190");
  const joy = await c("Nails by Joy", "Nagelstudio", "instagram");
  const ray = await c("Coach Ray Fit", "Coach", "whatsapp");
  const kev = await c("Barber Kev", "Barbershop", "facebook");
  const lux = await c("Lux Lashes", "Wimperstudio", "instagram");
  const mama = await c("Mama's Roti Shop", "Restaurant", "whatsapp");
  const bloom = await c("Studio Bloom", "Schoonheidssalon", "instagram");
  const serene = await c("Spa Serene", "Spa", "whatsapp", "+597 555 0191");
  await repo.update("contacts", glow, { booking_system: "geen" });
  await repo.update("contacts", bloom, { booking_system: "heeft", booking_system_name: "Fresha", booking_system_note: "Fresha (bewezen, eigen profiel). Fresha-score 4,7 uit 18 reviews. Pitch-hoek: Overstap-kans (weinig Fresha-reviews)." });
  await repo.update("contacts", serene, { booking_system: "geen" });

  await repo.insert("deals", { contact_id: glow, service: "booking", value_cents: 450000, currency: "SRD", stage: "offerte", probability: 60, next_action: "Offerte nabellen", next_action_date: d(-1), expected_close: d(10) });
  await repo.insert("deals", { contact_id: joy, service: "booking", value_cents: 35000, currency: "USD", stage: "gesprek", probability: 40, next_action: "Demo sturen", next_action_date: d(0), expected_close: d(14) });
  await repo.insert("deals", { contact_id: ray, service: "website", value_cents: 60000, currency: "USD", stage: "benaderd", probability: 20, next_action: null, next_action_date: null, expected_close: d(25) });
  await repo.insert("deals", { contact_id: lux, service: "booking", value_cents: 300000, currency: "SRD", stage: "nieuw", probability: 10, next_action: "Eerste bericht sturen", next_action_date: d(2) });
  await repo.insert("deals", { contact_id: bloom, service: "booking", value_cents: 250000, currency: "SRD", stage: "prospect", probability: 10, next_action: "Overstap-pitch sturen", next_action_date: d(1) });
  const sereneDeal = await repo.insert("deals", { contact_id: serene, service: "booking", value_cents: 600000, currency: "SRD", stage: "demo", probability: 70, next_action: "Demo bespreken", next_action_date: d(1), expected_close: d(7) });
  const won = await repo.insert("deals", { contact_id: kev, service: "booking", value_cents: 40000, currency: "USD", stage: "gewonnen", probability: 100, won_at: ts(-20) });
  await repo.insert("deals", { contact_id: mama, service: "bestel", value_cents: 500000, currency: "SRD", stage: "gewonnen", probability: 100, won_at: ts(-30) });

  for (const [cid, ch, dir, n, rep] of [
    [glow, "whatsapp", "uit", -4, false], [joy, "instagram", "uit", -3, true], [joy, "instagram", "in", -2, false],
    [ray, "whatsapp", "uit", -6, false], [serene, "whatsapp", "uit", -1, false], [kev, "facebook", "uit", -20, true], [mama, "whatsapp", "uit", -30, true],
  ] as const) await repo.insert("touchpoints", { contact_id: cid, channel: ch, direction: dir, replied: rep, at: ts(n) });

  const pKev = await repo.insert("projects", { deal_id: won.id, name: "Barber Kev", type: "booking", stage: "bouw", deadline: d(4), github_repo: "vercel/next.js" });
  const pMama = await repo.insert("projects", { name: "Mama's Roti Shop", type: "bestel", stage: "live", live_url: "https://example.com" });

  await repo.insert("tasks", { title: "Mobiele boekingsflow testen", project_id: pKev.id, workstream: "klantwerk", status: "bezig", priority: "hoog", due_date: d(0), next_step: "Boek een testsessie op een smal scherm en controleer de bevestiging." });
  await repo.insert("tasks", { title: "Behandelingen en tarieven invoeren", project_id: pKev.id, workstream: "klantwerk", status: "afgerond", due_date: d(-3) });
  await repo.insert("tasks", { title: "Portfolio-demo bijwerken", workstream: "demos", status: "wacht_op_feedback", due_date: d(4), next_step: "Verwerk de opmerkingen over de fotogalerij." });
  await repo.insert("tasks", { title: "Herinneringen testen", workstream: "platform", status: "geblokkeerd", priority: "hoog", next_step: "Wacht op verificatie van de testafzender." });
  await repo.insert("tasks", { title: "Nieuwe salons opvolgen", workstream: "sales", status: "te_doen", due_date: d(-1), next_step: "Werk de reacties op de eerder verstuurde demo’s bij." });
  await repo.insert("tasks", { title: "Weekcontent voorbereiden", workstream: "marketing", status: "te_doen", due_date: d(5) });
  await repo.insert("tasks", { title: "Meldingen controleren", workstream: "beheer", status: "afgerond" });

  await repo.insert("payments", { deal_id: sereneDeal.id, amount_cents: 150000, currency: "SRD", type: "aanbetaling", status: "ontvangen", date: d(-1) });
  await repo.insert("payments", { project_id: pKev.id, amount_cents: 20000, currency: "USD", type: "aanbetaling", status: "ontvangen", date: d(-10) });
  await repo.insert("payments", { project_id: pKev.id, amount_cents: 20000, currency: "USD", type: "eindbetaling", status: "verwacht", date: d(6) });
  await repo.insert("payments", { project_id: pMama.id, amount_cents: 500000, currency: "SRD", type: "eindbetaling", status: "ontvangen", date: d(-8) });
  await repo.insert("subscriptions", { project_id: pMama.id, plan: "Hosting + onderhoud", amount_cents: 75000, currency: "SRD", start_date: d(-60) });
  await repo.insert("subscriptions", { project_id: pKev.id, plan: "Hosting + onderhoud", amount_cents: 2500, currency: "USD", start_date: d(5) });
  await repo.insert("fx_rates", { date: d(-1), usd_to_srd: 36.5 });

  await repo.insert("goals", { title: "Omzet", target: 15000, current: 0, deadline: d(20), created_at: ts(-10) });
  await repo.insert("goals", { title: "Nieuwe klanten dit kwartaal", target: 12, current: 2, deadline: d(80), created_at: ts(-10) });
  await repo.insert("goals", { title: "Volgers Instagram", target: 1000, current: 340, deadline: d(110), created_at: ts(-30) });
  await repo.insert("notes", { body: "Idee: pakket 'Klantcockpit' aanbieden aan salons met 3+ medewerkers." });
  for (const n of [-3, -2, -1]) await repo.setRoutine(d(n), true);
}
