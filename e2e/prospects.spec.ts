import { expect, test, type Page } from "@playwright/test";
import { reset } from "./helpers";

const BASE = "tests/fixtures/prospects-fictief.xlsx";
const UPDATE = "tests/fixtures/prospects-fictief-update.xlsx";

async function preview(page: Page, file: string) {
  const panel = page.getByTestId("prospect-import");
  if (!(await panel.evaluate((d) => (d as HTMLDetailsElement).open))) await panel.locator("summary").click();
  await panel.getByLabel("Excel-bestand (.xlsx)").setInputFiles(file);
  await panel.getByRole("button", { name: "Voorvertonen" }).click();
  await expect(panel.getByTestId("import-voorvertoning")).toBeVisible();
  return panel;
}
const card = (page: Page, name: string) => page.locator("article", { hasText: name });

test("Excel-import: voorvertoning nieuw/bestaand/ongeldig, daarna in de pipeline", async ({ page, request }) => {
  await reset(request, "empty");
  await page.goto("/pipeline");
  const panel = await preview(page, BASE);
  await expect(panel.getByTestId("aantal-nieuw")).toHaveText("5 nieuw");
  await expect(panel.getByTestId("aantal-bestaand")).toHaveText("0 bestaand");
  await expect(panel.getByTestId("aantal-ongeldig")).toHaveText("5 ongeldig");
  await expect(panel.getByTestId("lijst-ongeldig")).toContainText("Rij 11 · FX006 · Nagelbar Zonder Nummer: WhatsApp-nummer ontbreekt");
  await expect(panel.getByTestId("lijst-ongeldig")).toContainText("FX009 · Aurora Tweede Vestiging: Zelfde nummer als rij 6");
  // Voorvertonen slaat niets op
  await expect(page.locator("article")).toHaveCount(0);

  await panel.getByRole("button", { name: "5 prospects importeren" }).click();
  await expect(panel.getByRole("status")).toHaveText("5 nieuw toegevoegd. 0 stonden al in Cockpit en zijn niet overschreven. 5 ongeldige rijen overgeslagen.");
  await expect(page.getByTestId("kolom-benaderd").locator("article")).toHaveCount(2);
  await expect(page.getByTestId("kolom-prospect").locator("article")).toHaveCount(2);
  await expect(page.getByTestId("kolom-verloren").getByText("Spa Zonnehoek")).toBeVisible();
  const aurora = card(page, "Studio Aurora Nails");
  await expect(aurora.getByTestId("prio")).toHaveText("Prio A");
  await expect(aurora).toContainText("Feedback op demo vragen · 2026-12-09");
  await expect(aurora).toContainText("Plaatst dagelijks nail art");
  // Het salons-tabblad is niet meegenomen
  await expect(page.getByText("Fictieve Salon Met Systeem")).toHaveCount(0);
});

test("herimport: geen dubbele contacten of deals, handmatige status en opvolging blijven, nieuwe leads erbij", async ({ page, request }) => {
  await reset(request, "empty");
  await page.goto("/pipeline");
  let panel = await preview(page, BASE);
  await panel.getByRole("button", { name: "5 prospects importeren" }).click();
  await expect(panel.getByRole("status")).toContainText("5 nieuw toegevoegd");

  await page.getByLabel("Fase van Studio Aurora Nails").selectOption("gesprek");
  await expect(page.getByTestId("kolom-gesprek").getByText("Studio Aurora Nails")).toBeVisible();

  await page.reload();
  panel = await preview(page, UPDATE);
  await expect(panel.getByTestId("aantal-nieuw")).toHaveText("2 nieuw");
  await expect(panel.getByTestId("aantal-bestaand")).toHaveText("5 bestaand");
  await expect(panel.getByTestId("aantal-ongeldig")).toHaveText("0 ongeldig");
  await panel.getByRole("button", { name: "2 prospects importeren" }).click();
  await expect(panel.getByRole("status")).toContainText("2 nieuw toegevoegd. 5 stonden al in Cockpit");

  await expect(page.locator("article")).toHaveCount(7);
  await expect(card(page, "Studio Aurora Nails")).toHaveCount(1);
  await expect(card(page, "Wimperstudio Lila")).toHaveCount(1);
  await expect(page.getByTestId("kolom-gesprek").getByText("Studio Aurora Nails")).toBeVisible();
  await expect(card(page, "Studio Aurora Nails")).toContainText("Feedback op demo vragen · 2026-12-09");
  await expect(card(page, "Studio Aurora Nails").getByTestId("prio")).toHaveText("Prio A");
  await expect(page.getByTestId("kolom-prospect").getByText("Nagelstudio Kolibrie")).toBeVisible();

  // Nog een keer: niets nieuws
  await page.reload();
  panel = await preview(page, UPDATE);
  await expect(panel.getByTestId("aantal-nieuw")).toHaveText("0 nieuw");
  await expect(panel.getByText("Niets nieuws om te importeren.")).toBeVisible();
});

test("vandaag toegevoegd en vandaag gewonnen in pipeline en op Vandaag", async ({ page, request }) => {
  await reset(request, "empty");
  await page.goto("/pipeline");
  await expect(page.getByTestId("vandaag-toegevoegd")).toHaveText("Vandaag toegevoegd: 0");
  const panel = await preview(page, BASE);
  await panel.getByRole("button", { name: "5 prospects importeren" }).click();
  await expect(page.getByTestId("vandaag-toegevoegd")).toHaveText("Vandaag toegevoegd: 5");
  await expect(page.getByTestId("vandaag-gewonnen")).toHaveText("Vandaag gewonnen: 0");

  await page.getByLabel("Fase van Studio Aurora Nails").selectOption("gewonnen");
  await expect(page.getByTestId("vandaag-gewonnen")).toHaveText("Vandaag gewonnen: 1");
  await page.getByTestId("vandaag-gewonnen").click();
  await expect(page).toHaveURL(/\/pipeline\?vandaag=gewonnen$/);
  await expect(page.locator("article")).toHaveCount(1);
  await expect(page.locator("article")).toContainText("Studio Aurora Nails");

  await page.goto("/vandaag");
  await expect(page.getByTestId("deals-vandaag")).toContainText("5 nieuw vandaag");
  await expect(page.getByTestId("deals-vandaag")).toContainText("1 gewonnen vandaag");
});

test("Open in WhatsApp: bewerkbaar bericht, opent wa.me en registreert géén contactmoment", async ({ page, request }) => {
  await reset(request, "empty");
  await page.goto("/pipeline");
  const panel = await preview(page, BASE);
  await panel.getByRole("button", { name: "5 prospects importeren" }).click();
  await expect(panel.getByRole("status")).toContainText("5 nieuw toegevoegd");

  const kaart = card(page, "Kapsalon Morgenrood");
  await kaart.getByRole("button", { name: "WhatsApp-bericht klaarzetten" }).click();
  const box = kaart.getByLabel("Bericht aan Kapsalon Morgenrood");
  await expect(box).toHaveValue(/^Hallo Kapsalon Morgenrood! Met Bookingpage\.sr\./);
  await box.fill("Hoi! Korte vraag over online boeken?");
  const link = kaart.getByRole("link", { name: "Open in WhatsApp" });
  await expect(link).toHaveAttribute("href", "https://wa.me/5975550102?text=Hoi!%20Korte%20vraag%20over%20online%20boeken%3F");
  await expect(link).toHaveAttribute("target", "_blank");

  await page.context().route("https://wa.me/**", (r) => r.fulfill({ status: 200, contentType: "text/html", body: "<p>WhatsApp (test)</p>" }));
  const posts: string[] = [];
  page.on("request", (r) => { if (r.method() !== "GET") posts.push(r.url()); });
  const [popup] = await Promise.all([page.waitForEvent("popup"), link.click()]);
  expect(popup.url()).toBe("https://wa.me/5975550102?text=Hoi!%20Korte%20vraag%20over%20online%20boeken%3F");
  await popup.close();
  expect(posts).toEqual([]);

  await page.goto("/outreach");
  await expect(page.getByTestId("touchpoints")).toContainText("Nog niets gelogd.");
  await page.goto("/pipeline");
  await expect(page.getByTestId("kolom-prospect").getByText("Kapsalon Morgenrood")).toBeVisible();

  // Zelf vastleggen via de bestaande outreach-log, vanaf de kaart
  const k2 = card(page, "Kapsalon Morgenrood");
  await k2.getByRole("button", { name: "WhatsApp-bericht klaarzetten" }).click();
  await k2.getByRole("button", { name: "Verstuurd? Contactmoment vastleggen" }).click();
  await expect(page.getByLabel("Contact")).toHaveValue(/.+/);
  await expect(page.getByLabel("Kanaal")).toHaveValue("whatsapp");
  await page.getByRole("button", { name: "Opslaan", exact: true }).click();
  await expect(page.getByTestId("kolom-benaderd").getByText("Kapsalon Morgenrood")).toBeVisible();
  await page.goto("/outreach");
  await expect(page.getByTestId("touchpoints")).toContainText("Kapsalon Morgenrood · WhatsApp · uitgaand");
});

test("handmatige lead met een bekend nummer wordt herkend", async ({ page, request }) => {
  await reset(request, "empty");
  await page.goto("/pipeline");
  const panel = await preview(page, BASE);
  await panel.getByRole("button", { name: "5 prospects importeren" }).click();
  await expect(panel.getByRole("status")).toContainText("5 nieuw toegevoegd");
  await page.getByRole("button", { name: "Lead toevoegen", exact: true }).click();
  await page.getByLabel("Naam").fill("Morgenrood opnieuw");
  await page.getByRole("textbox", { name: "Telefoon" }).fill("0555-0102");
  await page.getByRole("button", { name: "Opslaan" }).click();
  await expect(page.getByText("Dit nummer hoort al bij Kapsalon Morgenrood. Zoek die kaart in de pipeline.")).toBeVisible();
  await expect(page.locator("article")).toHaveCount(5);
});

test("ongeldig bestand geeft een nette melding", async ({ page, request }) => {
  await reset(request, "empty");
  await page.goto("/pipeline");
  const panel = page.getByTestId("prospect-import");
  await panel.locator("summary").click();
  await panel.getByLabel("Excel-bestand (.xlsx)").setInputFiles({ name: "lijst.xlsx", mimeType: "application/octet-stream", buffer: Buffer.from("geen excel") });
  await panel.getByRole("button", { name: "Voorvertonen" }).click();
  await expect(panel.getByRole("alert")).toHaveText("Dit is geen geldig Excel-bestand (.xlsx).");
});

test("mobiel: import en WhatsApp-paneel passen binnen 375px", async ({ page, request }) => {
  await reset(request, "empty");
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/pipeline");
  const panel = await preview(page, BASE);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await panel.getByRole("button", { name: "5 prospects importeren" }).click();
  await expect(panel.getByRole("status")).toContainText("5 nieuw toegevoegd");
  const kaart = card(page, "Kapsalon Morgenrood");
  await kaart.getByRole("button", { name: "WhatsApp-bericht klaarzetten" }).click();
  await expect(kaart.getByRole("link", { name: "Open in WhatsApp" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});

test("Excel-import: salons met boekingssysteem → Prospects + tabje Heeft een systeem, met notitie per salon", async ({ page, request }) => {
  await reset(request, "empty");
  await page.goto("/pipeline");
  const panel = await preview(page, BASE);
  await panel.getByRole("button", { name: "5 prospects importeren" }).click();
  await expect(panel.getByRole("status")).toContainText("5 nieuw toegevoegd.");

  // Na de prospect-import herkent de voorvertoning van het salons-tabblad de bestaande contacten.
  const sys = panel.getByTestId("systeem-voorvertoning");
  await expect(sys.getByTestId("systeem-aantal-nieuw")).toHaveText("3 nieuw");
  await expect(sys.getByTestId("systeem-aantal-bestaand")).toHaveText("2 bestaand");
  await expect(sys.getByTestId("systeem-aantal-ongeldig")).toHaveText("2 ongeldig");
  await expect(sys.getByTestId("systeem-lijst-nieuw")).toContainText("Glanslab Fictief · Fresha");
  await expect(sys.getByTestId("systeem-lijst-ongeldig")).toContainText("Salon Zonder Systeem: Systeem ontbreekt");
  await sys.getByRole("button", { name: "5 salons met systeem verwerken" }).click();
  await expect(panel.getByRole("status")).toHaveText("3 salons met systeem toegevoegd. 2 stonden al in Cockpit; alleen ontbrekende systeemgegevens zijn aangevuld. 2 ongeldige rijen overgeslagen.");

  await page.getByTestId("tab-systeem").click();
  await expect(page).toHaveURL(/tab=systeem/);
  await expect(page.getByTestId("tab-systeem")).toContainText("5");
  await expect(page.locator("article")).toHaveCount(5);
  const glans = card(page, "Glanslab Fictief");
  await expect(glans).toHaveAttribute("data-stage", "prospect");
  await expect(glans.getByTestId("segment-badge")).toHaveText("Heeft al een systeem (Fresha)");
  await expect(glans.getByTestId("systeem-notitie")).toContainText("Notitie: Fresha — bewezen (eigen Fresha-profiel). Fresha-score 4,8 uit 12 reviews.");
  await expect(glans.getByTestId("systeem-notitie")).toContainText("Over het systeem: Fresha: vanaf $19,95/mnd");
  // Bestaande prospect: fase blijft, systeem en notitie zijn aangevuld.
  const kam = card(page, "Barbershop De Kam");
  await expect(kam.getByTestId("segment-badge")).toHaveText("Heeft al een systeem (Setmore)");
  await expect(kam.getByTestId("systeem-notitie")).toContainText("Setmore: gratis tot 4 gebruikers");
  await expect(card(page, "Kapsalon Morgenrood").getByTestId("bron")).toHaveAttribute("href", "https://gids.example/plaatsen/kapsalon-morgenrood/");
});
