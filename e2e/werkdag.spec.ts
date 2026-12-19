import { devices, expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { reset } from "./helpers";

// Uitsluitend fictieve bedrijven, 555-nummers en .example-domeinen.
const URL = "/api/prospect-intake";
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Paramaribo" }).format(new Date());
const plus = (n: number) => { const d = new Date(`${today()}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const item = (n: number, name: string) => ({
  company: name, industry: "Barbershop", location: "Paramaribo, Centrum", service_fit: "booking",
  fit_reason: "Afspraken alleen via DM; geen online agenda zichtbaar.", source_url: `https://social.example/fictief-${n}`,
  source_checked_on: today(), contact: { phone: `+597 555-0${300 + n}`, whatsapp: true },
});
const verslag = { focus: { bron: "Instagram-bedrijfsprofielen", wijk: "Centrum, Zorg en Hoop", branche: "Barbershops" }, overgeslagen: 4 };
const post = (request: APIRequestContext, token: string, data: unknown) => request.post(URL, { data, headers: { Authorization: `Bearer ${token}` } });

async function createKey(page: Page) {
  await page.goto("/koppelingen");
  const box = page.getByTestId("intake-sleutel");
  await box.getByRole("button", { name: /Sleutel aanmaken|Nieuwe sleutel/ }).click();
  const input = box.getByLabel("Nieuwe intakesleutel");
  await expect(input).toHaveValue(/^bpi_/);
  return input.inputValue();
}

/** Telling per filter moet gelijk zijn aan het aantal rijen in de lijst. */
async function expectCountsMatch(page: Page) {
  for (const f of ["alle", "te_laat", "vandaag", "geen_stap"]) {
    await page.getByTestId(`werk-filter-${f}`).click();
    await expect(page.getByTestId(`werk-filter-${f}`)).toHaveAttribute("aria-current", "page");
    const n = Number(await page.getByTestId(`werk-telling-${f}`).innerText());
    await expect(page.getByTestId("werkvoorraad").getByTestId("werk-item")).toHaveCount(n);
    if (f !== "alle") for (const b of await page.getByTestId("werk-item").evaluateAll((els) => els.map((e) => e.getAttribute("data-bucket")))) expect(b).toBe(f);
  }
}

test("keten: intake → Vandaag → Pipeline-kaart → één contactmoment (ook bij retry) → concrete gedateerde vervolgactie", async ({ page, request }) => {
  await reset(request, "demo");
  const token = await createKey(page);
  const res = await post(request, token, { prospects: [item(1, "Fictieve Barber Een"), item(2, "Fictieve Barber Twee")], verslag });
  expect(res.status()).toBe(200);
  expect(await res.json()).toMatchObject({ ontvangen: 2, nieuw: 2, dubbel: 0 });

  // Vandaag: run zichtbaar met tellingen; de nieuwe prospects staan in de werkvoorraad onder Vandaag.
  await page.goto("/vandaag");
  const runs = page.getByTestId("intake-runs");
  await expect(runs.getByTestId("intake-laatste")).toBeVisible();
  await expect(runs.getByTestId("intake-ontvangen")).toHaveText("Ontvangen 2");
  await expect(runs.getByTestId("intake-nieuw")).toHaveText("Nieuw 2");
  await expect(runs.getByTestId("intake-dubbel")).toHaveText("Dubbel 0");
  await expectCountsMatch(page);
  await page.getByTestId("werk-filter-vandaag").click();
  const row = page.getByTestId("werk-item").filter({ hasText: "Fictieve Barber Een" });
  await expect(row).toContainText("Kanaal en aanpak kiezen");
  const vandaagVoor = Number(await page.getByTestId("werk-telling-vandaag").innerText());

  // Rij opent precies de juiste Pipeline-kaart.
  await row.getByRole("link").click();
  await expect(page).toHaveURL(/\/pipeline\?kaart=/);
  const card = page.getByTestId("pipeline-focus").locator("article");
  await expect(card).toHaveCount(1);
  await expect(card).toContainText("Fictieve Barber Een");

  // Bestaande verzendwijze: WhatsApp klaarzetten (opent alleen een link), daarna vastleggen.
  await card.getByRole("button", { name: "Communicatie", exact: true }).click();
  await card.getByRole("button", { name: "WhatsApp-bericht klaarzetten" }).click();
  await expect(card.getByRole("link", { name: "Open in WhatsApp" })).toHaveAttribute("href", /^https:\/\/wa\.me\/5975550301\?text=/);
  await card.getByRole("button", { name: "Verstuurd? Contactmoment vastleggen" }).click();
  const dlg = page.getByTestId("contactmoment-venster");
  await expect(dlg.getByLabel("Fase na dit contact")).toHaveValue("benaderd");
  await expect(dlg.getByLabel("Volgende actie")).toHaveValue("Reactie opvolgen");
  await expect(dlg.getByLabel("Datum vervolgactie")).toHaveValue(plus(2));
  await dlg.getByLabel("Volgende actie").fill("Reactie op demo-aanbod opvolgen");
  await dlg.getByRole("button", { name: "Over 3 dagen" }).click();
  await dlg.getByRole("button", { name: "Opslaan" }).dblclick();
  await expect(dlg).toBeHidden();
  await expect(card).toContainText(`Reactie op demo-aanbod opvolgen · ${plus(3)}`);
  await expect(card).not.toContainText("Kanaal en aanpak kiezen");
  await expect(card.getByLabel(/Fase van/)).toHaveValue("benaderd");

  // Tweede prospect: eerste antwoord gaat verloren (server verwerkt, client krijgt een fout), daarna opnieuw proberen.
  await page.goto("/vandaag?werk=vandaag");
  await expect(page.getByTestId("werk-telling-vandaag")).toHaveText(String(vandaagVoor - 1));
  await page.getByTestId("werk-item").filter({ hasText: "Fictieve Barber Twee" }).getByRole("link").click();
  const card2 = page.getByTestId("pipeline-focus").locator("article");
  await card2.getByRole("button", { name: "Communicatie", exact: true }).click();
  await card2.getByRole("button", { name: "WhatsApp-bericht klaarzetten" }).click();
  await card2.getByRole("button", { name: "Verstuurd? Contactmoment vastleggen" }).click();
  let dropped = false;
  await page.route("**/pipeline**", async (route) => {
    if (!dropped && route.request().method() === "POST" && route.request().headers()["next-action"]) {
      dropped = true;
      await route.fetch(); // de server legt het vast …
      return route.abort("connectionreset"); // … maar het antwoord komt nooit aan
    }
    return route.continue();
  });
  const dlg2 = page.getByTestId("contactmoment-venster");
  await dlg2.getByRole("button", { name: "Morgen" }).click();
  await dlg2.getByRole("button", { name: "Opslaan" }).click();
  await expect(dlg2.getByRole("alert")).toBeVisible();
  await dlg2.getByRole("button", { name: "Opnieuw proberen" }).click();
  await expect(dlg2).toBeHidden();
  await page.unroute("**/pipeline**");
  await page.reload();
  await expect(page.getByTestId("pipeline-focus").locator("article")).toContainText(`Reactie opvolgen · ${plus(1)}`);

  // Precies één contactmoment per prospect.
  await page.goto("/outreach");
  const log = page.getByTestId("touchpoints");
  await expect(log.getByRole("listitem").filter({ hasText: "Fictieve Barber Een" })).toHaveCount(1);
  await expect(log.getByRole("listitem").filter({ hasText: "Fictieve Barber Twee" })).toHaveCount(1);

  // Beide staan nu niet meer onder Vandaag maar op hun vervolgdatum.
  await page.goto("/vandaag");
  await expect(page.getByTestId("werk-telling-vandaag")).toHaveText(String(vandaagVoor - 2));
  await expectCountsMatch(page);
});

test("run met nul nieuwe prospects is zichtbaar, met bronprobleem; dubbelen tellen apart", async ({ page, request }) => {
  await reset(request, "empty");
  const token = await createKey(page);
  const zero = await post(request, token, { prospects: [], verslag: { ...verslag, bronproblemen: [{ bron: "bedrijvengids.example", reden: "niet_bereikbaar" }] } });
  expect(zero.status()).toBe(200);
  expect(await zero.json()).toMatchObject({ ontvangen: 0, nieuw: 0, dubbel: 0 });
  // Zonder verslag is een lege lijst ongeldig (en legt niets vast).
  expect((await post(request, token, { prospects: [] })).status()).toBe(422);

  await page.goto("/vandaag");
  const runs = page.getByTestId("intake-runs");
  await expect(runs.getByTestId("intake-laatste")).toBeVisible();
  await expect(runs.getByTestId("intake-nieuw")).toHaveText("Nieuw 0");
  await expect(runs.getByTestId("intake-ontvangen")).toHaveText("Ontvangen 0");
  await expect(runs.getByTestId("intake-nul")).toBeVisible();
  await expect(runs.getByTestId("intake-bronproblemen")).toContainText("bedrijvengids.example: niet bereikbaar");
  await expect(runs.getByTestId("intake-focus")).toContainText("Focus vandaag");

  // Tweede run met een bekende zaak: nul nieuw, één dubbel.
  await post(request, token, { prospects: [item(9, "Fictieve Barber Negen")], verslag });
  await post(request, token, { prospects: [item(9, "Fictieve Barber Negen")], verslag });
  await page.goto("/koppelingen");
  await expect(page.getByTestId("intake-runs").getByTestId("intake-dubbel")).toHaveText("Dubbel 1");
  await expect(page.getByTestId("intake-historie").getByRole("row")).toHaveCount(4); // kop + 3 runs
});

test("uitblijvende run wordt gesignaleerd zonder actieve sleutel", async ({ page, request }) => {
  await reset(request, "empty");
  await page.goto("/vandaag");
  await expect(page.getByTestId("intake-runs")).toHaveAttribute("data-status", "geen_sleutel");
  await expect(page.getByTestId("intake-status")).toHaveText("Geen actieve intakesleutel");
});

test.describe("mobiel", () => {
  test.use({ viewport: devices["iPhone 13"].viewport, userAgent: devices["iPhone 13"].userAgent, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });

  test("werkvoorraad: filters en rijen bruikbaar op een smal scherm; telling = lijst; rij opent de kaart", async ({ page, request }) => {
    await reset(request, "werkdag");
    await page.goto("/vandaag");
    const werk = page.getByTestId("werkvoorraad");
    await werk.scrollIntoViewIfNeeded();
    const first = werk.getByTestId("werk-item").first();
    await expect(first).toHaveAttribute("data-prio", "A");
    const box = (await first.getByRole("link").boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(390);
    expect(box.height).toBeGreaterThanOrEqual(44);
    const scrollW = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollW).toBeLessThanOrEqual(390);
    await page.getByTestId("werk-filter-te_laat").tap();
    await expect(page).toHaveURL(/werk=te_laat/);
    const n = Number(await page.getByTestId("werk-telling-te_laat").innerText());
    await expect(werk.getByTestId("werk-item")).toHaveCount(n);
    await page.getByTestId("werk-filter-geen_stap").tap();
    await expect(page.getByTestId("werk-filter-geen_stap")).toHaveAttribute("aria-current", "page");
    await expect(werk.getByTestId("werk-item")).toHaveCount(Number(await page.getByTestId("werk-telling-geen_stap").innerText()));
    await werk.getByTestId("werk-item").first().getByRole("link").tap();
    await expect(page.getByTestId("pipeline-focus").locator("article")).toContainText("Coach Ray Fit");
  });
});
