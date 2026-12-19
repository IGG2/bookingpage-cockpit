import { expect, test, type Page } from "@playwright/test";
import { reset } from "./helpers";

// Demo-data (fictief): Coach Ray Fit benaderd 6 dagen geleden, Salon Glow offerte 4 dagen, Spa Serene demo 1 dag
// met aanbetaling, Studio Bloom prospect met eigen systeem.
const card = (page: Page, name: string) => page.locator("article", { hasText: name });

test("dashboard: kerncijfers, conversiebalk, tabs met aantallen en kleuren", async ({ page, request }) => {
  await reset(request, "demo");
  await page.goto("/pipeline");
  for (const k of ["kpi-open", "kpi-wacht", "kpi-aanbetaald", "kpi-saldo", "kpi-conversie"]) await expect(page.getByTestId(k)).toBeVisible();
  await expect(page.getByTestId("kpi-wacht")).toContainText("3");
  await expect(page.getByTestId("kpi-wacht")).toContainText("2 herinneringen klaar");
  await expect(page.getByLabel("Conversiebalk")).toBeVisible();
  await expect(page.getByTestId("tab-prospect")).toContainText("1");
  await expect(page.getByTestId("tab-demo")).toContainText("1");
  await expect(page.getByTestId("kolom-prospect").getByText("Studio Bloom")).toBeVisible();
  await expect(page.getByTestId("kolom-demo").getByText("Spa Serene")).toBeVisible();
  // Historische fase zonder bekende ingangsdatum: herkenbare benadering
  await expect(card(page, "Salon Glow").getByTestId("dagen-in-fase")).toHaveText(/^≈\d+d in fase$/);
  await expect(card(page, "Lux Lashes").getByTestId("dagen-in-fase")).toHaveText(/^\d+d in fase$/);
  // Benaderd met het kanaal erbij
  await expect(card(page, "Coach Ray Fit").getByTestId("benaderd-via")).toHaveText("via WhatsApp");
});

test("Wacht op reactie: oudste eerst, kleurcode, herinnering met één klik klaar en apart vastleggen", async ({ page, request }) => {
  await reset(request, "demo");
  await page.goto("/pipeline");
  await page.getByTestId("tab-wacht").click();
  const list = page.getByTestId("tablijst-wacht");
  await expect(list.locator("article")).toHaveCount(3);
  await expect(list.locator("article").first()).toContainText("Coach Ray Fit");
  await expect(card(page, "Spa Serene").getByTestId("wacht-badge")).toHaveText("Wacht 1 dag");
  await card(page, "Spa Serene").getByTestId("kaart-acties").click();
  await expect(card(page, "Spa Serene").getByTestId("herinnering")).toHaveCount(0); // pas na 2 dagen

  const glow = card(page, "Salon Glow");
  await expect(glow.getByTestId("wacht-badge")).toHaveText("Wacht 4 dagen");
  await glow.getByTestId("kaart-acties").click();
  await expect(glow.getByTestId("herinnering")).toContainText("4 dagen geen reactie");
  await expect(glow.getByRole("link", { name: "Concept openen in WhatsApp" })).toHaveAttribute("href", /^https:\/\/wa\.me\/5975550190\?text=.*offerte/);
  // Concept openen legt niets vast; pas "Verstuurd? Herinnering vastleggen" doet dat en start de wachttijd opnieuw.
  await expect(glow.getByTestId("herinnering")).toContainText("Opent alleen het concept");
  await glow.getByRole("button", { name: "Verstuurd? Herinnering vastleggen" }).click();
  const dlg = page.getByTestId("contactmoment-venster");
  await expect(dlg.getByLabel("Volgende actie")).toHaveValue("Offerte nabellen"); // concrete actie blijft staan
  await dlg.getByRole("button", { name: "Opslaan" }).click();
  await expect(dlg).toBeHidden();
  await expect(glow.getByTestId("wacht-badge")).toHaveText("Wacht op reactie · vandaag · 1× herinnerd");
  await expect(glow.getByTestId("herinnering")).toHaveCount(0);
  await page.goto("/outreach");
  await expect(page.getByTestId("touchpoints")).toContainText("Herinnering verstuurd (1)");
});

test("kerncijfers blijven binnen hun kolom op een smal scherm", async ({ page, request }) => {
  await reset(request, "demo");
  for (const width of [320, 820]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/pipeline");
    const values = page.getByTestId("kpi-waarde");
    await expect(values).toHaveCount(5);
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    const overflowingValues = await values.evaluateAll((nodes) =>
      nodes.filter((node) => node.scrollWidth > node.clientWidth + 1).map((node) => node.textContent),
    );
    expect(overflowingValues, `Overlopende kerncijfers bij ${width} px`).toEqual([]);
  }
});

test("aanbetaling en openstaand saldo per deal; betaling vastleggen werkt het saldo bij", async ({ page, request }) => {
  await reset(request, "demo");
  await page.goto("/pipeline?tab=saldo");
  const serene = card(page, "Spa Serene");
  await serene.getByTestId("kaart-acties").click();
  await expect(serene.getByTestId("aanbetaling")).toHaveText(/SRD\s?1[.,]500/);
  await expect(serene.getByTestId("saldo")).toHaveText(/SRD\s?4[.,]500/);
  await serene.getByRole("button", { name: "Betaling vastleggen" }).click();
  await serene.getByLabel("Bedrag ontvangen").fill("1000");
  await serene.getByRole("button", { name: "Opslaan" }).click();
  await expect(serene.getByTestId("saldo")).toHaveText(/SRD\s?3[.,]500/);
  await expect(serene.getByTestId("aanbetaling")).toHaveText(/SRD\s?2[.,]500/);
});

test("segment: filter op boekingssysteem en andere pitch; segment instellen per prospect", async ({ page, request }) => {
  await reset(request, "demo");
  await page.goto("/pipeline");
  await page.getByTestId("segment-heeft").click();
  await expect(page.locator("article")).toHaveCount(1);
  const bloom = card(page, "Studio Bloom");
  await expect(bloom.getByTestId("segment-badge")).toHaveText("Heeft al een systeem (eigen app)");
  await bloom.getByTestId("kaart-acties").click();
  await expect(bloom.getByTestId("segment-aanpak")).toContainText("Pitch: overstappen of aanvullen");

  await page.getByTestId("segment-alle").click();
  const lux = card(page, "Lux Lashes");
  await lux.getByTestId("kaart-acties").click();
  await expect(lux.getByTestId("segment-aanpak")).toContainText("Eerst uitzoeken");
  await lux.getByTestId("segment-aanpak").locator("summary").click();
  await lux.getByLabel("Boekingssysteem Lux Lashes").selectOption("geen");
  await expect(lux.getByTestId("segment-badge")).toHaveText("Nog geen systeem");
  await expect(lux.getByTestId("segment-aanpak")).toContainText("van DM's naar een eigen boekingspagina");
  await page.getByTestId("segment-geen").click();
  await expect(page.locator("article", { hasText: "Lux Lashes" })).toBeVisible();
  await expect(page.locator("article", { hasText: "Studio Bloom" })).toHaveCount(0);
});

test("active booking systems heeft een eigen bord, fasetabs en invoer", async ({ page, request }) => {
  await reset(request, "demo");
  await page.goto("/pipeline");
  await page.getByRole("link", { name: "active booking systems", exact: true }).click();
  await expect(page.getByRole("heading", { name: "active booking systems" })).toBeVisible();
  await expect(page.locator("article")).toHaveCount(1);
  await expect(card(page, "Studio Bloom")).toBeVisible();
  await page.getByTestId("tab-prospect").click();
  await expect(page).toHaveURL(/pipeline=active-booking-systems/);
  await expect(card(page, "Studio Bloom")).toBeVisible();
  await page.getByRole("button", { name: "Lead toevoegen" }).click();
  await page.getByRole("textbox", { name: "Naam", exact: true }).fill("Testsalon eigen systeem");
  await page.getByRole("button", { name: "Opslaan", exact: true }).click();
  await page.getByTestId("tab-nieuw").click();
  await expect(card(page, "Testsalon eigen systeem")).toBeVisible();
  await page.reload();
  await expect(card(page, "Testsalon eigen systeem")).toBeVisible();
});
