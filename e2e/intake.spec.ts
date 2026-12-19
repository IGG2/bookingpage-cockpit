import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { reset } from "./helpers";

// Uitsluitend fictieve bedrijven, 555-nummers en .example-domeinen. Sleutels ontstaan per test in demo-modus.
const URL = "/api/prospect-intake";
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Paramaribo" }).format(new Date());
const item = (n: number, contact: Record<string, unknown> = { phone: `+597 555-0${100 + n}`, whatsapp: true }) => ({
  company: `Testsalon ${n}`, location: "Paramaribo-Noord", service_fit: "booking",
  fit_reason: "Afspraken lopen nu alleen via DM; geen online agenda zichtbaar.",
  source_url: `https://voorbeeld.example/bedrijf/${n}`, source_checked_on: today(), contact,
});
const post = (request: APIRequestContext, token: string | null, data: unknown, headers: Record<string, string> = {}) =>
  request.post(URL, { data, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers } });

async function createKey(page: Page, previous?: string) {
  await page.goto("/koppelingen");
  const box = page.getByTestId("intake-sleutel");
  await box.getByRole("button", { name: /Sleutel aanmaken|Nieuwe sleutel/ }).click();
  const input = box.getByLabel("Nieuwe intakesleutel");
  await expect(input).toHaveValue(/^bpi_/);
  if (previous) await expect(input).not.toHaveValue(previous);
  return input.inputValue();
}

test("intake: 401 zonder, met foute en met ingetrokken sleutel; geen leesroute", async ({ page, request }) => {
  await reset(request, "empty");
  expect((await post(request, null, { prospects: [item(1)] })).status()).toBe(401);
  expect((await post(request, "bpi_" + "A".repeat(43), { prospects: [item(1)] })).status()).toBe(401);
  const res = await post(request, "geen-sleutel", { prospects: [item(1)] });
  expect(res.status()).toBe(401);
  expect(res.headers()["www-authenticate"]).toContain("Bearer");
  expect(await res.json()).toEqual({ ok: false, fout: "niet_geautoriseerd" });
  expect((await request.get(URL)).status()).toBe(405);

  const token = await createKey(page);
  // Ongeldige body met foute sleutel blijft 401 (geen hint over het contract voor onbevoegden)
  expect((await post(request, "bpi_" + "B".repeat(43), { onzin: true })).status()).toBe(401);
  await page.getByTestId("intake-sleutel").getByRole("button", { name: "Sleutel intrekken" }).click();
  await expect(page.getByTestId("intake-sleutel")).toContainText("Geen sleutel");
  expect((await post(request, token, { prospects: [item(1)] })).status()).toBe(401);
});

test("intake: validatie (415/400/422) zonder waarden terug te geven", async ({ page, request }) => {
  await reset(request, "empty");
  const token = await createKey(page);
  expect((await request.post(URL, { data: "x", headers: { Authorization: `Bearer ${token}`, "Content-Type": "text/plain" } })).status()).toBe(415);
  expect((await request.post(URL, { data: Buffer.from("{kapot"), headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" } })).status()).toBe(400);
  const bad = await post(request, token, { prospects: [item(1), { ...item(2), source_url: "javascript:alert(1)" }] });
  expect(bad.status()).toBe(422);
  const body = await bad.json();
  expect(body.details).toEqual([expect.objectContaining({ index: 1, veld: "source_url" })]);
  expect(JSON.stringify(body)).not.toContain("javascript");
  const old = await post(request, token, { prospects: [{ ...item(3), source_checked_on: "2020-01-01" }] });
  expect(old.status()).toBe(422);
  expect((await post(request, token, { prospects: [item(4)], workspace_id: "00000000-0000-0000-0000-000000000000" })).status()).toBe(422);
  expect((await post(request, token, [item(4)])).status()).toBe(422); // kale lijst i.p.v. {prospects:[…]}
  const unknown = await post(request, token, { prospects: [{ ...item(5), geheim_veld_x: 1, contact: { email: "a@voorbeeld.example", nog_een_veld_y: 2 } }] });
  expect(unknown.status()).toBe(422);
  const text = await unknown.text();
  expect(text).not.toContain("geheim_veld_x");
  expect(text).not.toContain("nog_een_veld_y");
  // Hele batch geweigerd: niets toegevoegd
  await page.goto("/pipeline");
  await expect(page.locator("article")).toHaveCount(0);
});

test("intake: tellingen, replay = dubbel, daglimiet ook bij gelijktijdige verzoeken", async ({ page, request }) => {
  await reset(request, "demo");
  const token = await createKey(page);
  const r1 = await post(request, token, { prospects: [item(1), item(2)] });
  expect(r1.status()).toBe(200);
  expect(r1.headers()["cache-control"]).toContain("no-store");
  expect(await r1.json()).toEqual({ ok: true, dag: today(), ontvangen: 2, nieuw: 2, dubbel: 0, limiet: 0, resterend_vandaag: 8 });
  expect(await (await post(request, token, { prospects: [item(1), item(2)] })).json()).toMatchObject({ nieuw: 0, dubbel: 2, limiet: 0 });

  // Vijf gelijktijdige batches van drie unieke prospects: samen 15, er passen er nog 8.
  const batches = [0, 1, 2, 3, 4].map((b) => [0, 1, 2].map((i) => item(10 + b * 3 + i)));
  const results = await Promise.all(batches.map((p) => post(request, token, { prospects: p }).then((r) => r.json())));
  expect(results.reduce((s, r) => s + r.nieuw, 0)).toBe(8);
  expect(results.reduce((s, r) => s + r.limiet, 0)).toBe(7);
  expect(await (await post(request, token, { prospects: [item(40)] })).json()).toMatchObject({ nieuw: 0, limiet: 1, resterend_vandaag: 0 });

  await page.goto("/pipeline");
  await expect(page.getByTestId("kolom-nieuw").locator("article", { hasText: "Testsalon" })).toHaveCount(10);
  // Bestaande demo-deals in andere fases zijn er nog
  await expect(page.getByTestId("kolom-gesprek").locator("article").first()).toBeVisible();
});

test("contactaanpak: bron zichtbaar, e-mail zonder WhatsApp, kanaalkeuze bewaard, openen legt niets vast", async ({ page, request }) => {
  await reset(request, "empty");
  const token = await createKey(page);
  const res = await post(request, token, { prospects: [
    { ...item(1, { email: "info@salon1.example" }), company: "Mailsalon Fictief", service_fit: "webshop" },
    { ...item(2), company: "Appsalon Fictief" },
  ] });
  expect((await res.json()).nieuw).toBe(2);

  await page.goto("/pipeline");
  const mail = page.locator("article", { hasText: "Mailsalon Fictief" });
  await mail.getByTestId("kaart-acties").click();
  await expect(mail.getByTestId("bron")).toHaveAttribute("href", "https://voorbeeld.example/bedrijf/1");
  await expect(mail).toContainText("Webshop");
  await expect(mail).toContainText("Kanaal en aanpak kiezen");
  await expect(mail).toContainText("Afspraken lopen nu alleen via DM");
  await expect(mail.getByTestId("gekozen-kanaal")).toHaveText("E-mail");
  await expect(mail.getByRole("button", { name: /WhatsApp-bericht/ })).toHaveCount(0);
  await mail.getByRole("button", { name: "E-mailconcept klaarzetten" }).click();
  await mail.getByLabel("Onderwerp").fill("Demo voor Mailsalon");
  const link = mail.getByRole("link", { name: "Open e-mailconcept" });
  await expect(link).toHaveAttribute("href", /^mailto:info%40salon1\.example\?subject=Demo%20voor%20Mailsalon&body=/);

  const app = page.locator("article", { hasText: "Appsalon Fictief" });
  await app.getByTestId("kaart-acties").click();
  await expect(app.getByTestId("gekozen-kanaal")).toHaveText("WhatsApp");
  await app.getByRole("button", { name: "WhatsApp-bericht klaarzetten" }).click();
  await expect(app.getByRole("link", { name: "Open in WhatsApp" })).toHaveAttribute("href", /^https:\/\/wa\.me\/5975550102\?text=/);

  // Kanaal wisselen naar bellen met eigen instructie, en bewaren
  await app.getByRole("button", { name: "Aanpak wijzigen" }).click();
  await app.getByLabel("Kanaal").selectOption("telefoon");
  await app.getByLabel("Instructie / vervolgactie").fill("Na 14:00 bellen, vragen naar de eigenaar.");
  await app.getByRole("button", { name: "Aanpak bewaren" }).click();
  await expect(app.getByTestId("gekozen-kanaal")).toHaveText("Bellen");
  await page.reload();
  const again = page.locator("article", { hasText: "Appsalon Fictief" });
  await again.getByTestId("kaart-acties").click();
  await expect(again.getByTestId("gekozen-kanaal")).toHaveText("Bellen");
  await expect(again.getByTestId("instructie")).toHaveText("📝 Na 14:00 bellen, vragen naar de eigenaar.");
  await expect(again.getByRole("link", { name: "Bellen" })).toHaveAttribute("href", "tel:+5975550102");
  // E-mail kan niet worden gekozen voor een prospect zonder e-mailadres
  await again.getByRole("button", { name: "Aanpak wijzigen" }).click();
  await expect(again.getByLabel("Kanaal").locator("option")).toHaveText(["WhatsApp", "Bellen", "Eigen instructie"]);

  // Niets is als contactmoment vastgelegd
  await page.goto("/outreach");
  await expect(page.getByTestId("touchpoints")).toContainText("Nog niets gelogd.");
});

test("sleutelrotatie in Koppelingen: oude sleutel direct 401, nieuwe werkt; Network Secret aanbevolen", async ({ page, request }) => {
  await reset(request, "empty");
  const first = await createKey(page);
  await expect(page.getByTestId("intake-aanbevolen")).toContainText("Network Secret");
  await expect(page.getByTestId("intake-aanbevolen")).toContainText("bookingpage-cockpit.vercel.app");
  const second = await createKey(page, first);
  expect(second).not.toBe(first);
  expect((await post(request, first, { prospects: [item(1)] })).status()).toBe(401);
  expect(await (await post(request, second, { prospects: [item(1)] })).json()).toMatchObject({ nieuw: 1 });
});
