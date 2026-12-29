import { expect, test } from "@playwright/test";
import { reset } from "./helpers";

test("mobiel: het dagplan en het AI-advies blijven binnen de schermbreedte", async ({ page, request }) => {
  await reset(request, "demo");
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/assistent?tijd=60");
  await expect(page.getByRole("heading", { name: "Dagplan" })).toBeVisible();
  await page.getByRole("button", { name: "Maak een aanpak met AI" }).click();
  await expect(page.getByRole("region", { name: "AI-advies per actie" }).getByRole("listitem").first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  await page.screenshot({ path: "test-results/template-studio-assistent-mobiel.png", fullPage: true });
});

test("mobiel: klantnotitie invoeren en teruglezen op een smal scherm", async ({ page, request }) => {
  await reset(request, "demo");
  await page.setViewportSize({ width: 320, height: 790 });
  await page.goto("/pipeline?tab=wacht");
  await page.locator("article", { hasText: "Salon Glow" }).getByRole("link", { name: "Klantkaart openen" }).click();
  const tab = page.getByRole("button", { name: "Notities", exact: true });
  await tab.click();
  const panel = page.getByRole("region", { name: "Klantnotities" });
  await panel.getByRole("textbox", { name: "Nieuwe notitie" }).fill("Vrijdag de planning bevestigen.");
  await panel.getByRole("button", { name: "Notitie opslaan" }).click();
  await expect(panel.getByRole("status")).toHaveText("Notitie opgeslagen.");
  await expect(panel.getByRole("listitem")).toContainText("Vrijdag de planning bevestigen.");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  await page.screenshot({ path: "test-results/template-studio-klantnotities-mobiel.png", fullPage: true });
});

test("mobiel: hoofdmenu, instellingen en infrastructure zijn bereikbaar", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/vandaag$/);
  await expect(page.getByRole("heading", { level: 1, name: /^Vandaag:/ })).toBeVisible();
  const nav = page.getByRole("navigation", { name: "Hoofdmenu" });
  await expect(nav).toBeVisible();
  for (const label of ["Vandaag", "Verkoop", "Uitvoering", "Financiën", "Offertes", "Pricing"]) {
    await expect(nav.getByRole("link", { name: label, exact: true })).toBeVisible();
  }
  await page.getByRole("link", { name: "Instellingen en koppelingen" }).filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/koppelingen$/);
  await page.getByRole("link", { name: /Infrastructure & Usage/ }).click();
  await expect(page).toHaveURL(/\/infrastructure$/);
  await expect(page.getByRole("heading", { name: "Infrastructure & Usage" })).toBeVisible();
  await expect(page.getByText("Demodata — geen echte accountgegevens")).toBeVisible();
  await page.getByRole("link", { name: "demo", exact: true }).click();
  await expect(page).toHaveURL(/category=demo/);
  await expect(page.getByRole("cell", { name: "Voorbeeld booking" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "Voorbeeld cockpit" })).toHaveCount(0);
  await expect(page.getByRole("heading",{name:"Actuele projectcapaciteit"})).toBeVisible();
  await page.getByRole("navigation",{name:"Filter producttype"}).getByRole("link",{name:"Webshops"}).click();
  await expect(page.getByRole("cell",{name:"Voorbeeld winkel"})).toBeVisible();
  await expect(page.getByRole("cell",{name:"Voorbeeld booking"})).toHaveCount(0);
  const noGlobalOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  expect(noGlobalOverflow).toBe(true);
});

test("mobiele templatebibliotheek: navigatie, configuratie en preview zonder horizontale overflow", async ({ page }) => {
  await page.goto("/projecten");
  await page.getByRole("navigation", { name: "Uitvoering" }).getByRole("link", { name: "Templates" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Templates" })).toBeVisible();
  await page.getByRole("button", { name: /^Quotation/ }).click();
  await page.getByLabel("Bedrijfsnaam").fill("Fictieve dienstverlener");
  await page.getByLabel("Klantslug").fill("fictieve-dienstverlener");
  await expect(page.getByText("bp-demo-quotation-fictieve-dienstverlener", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Bereken indicatie" }).click();
  await expect(page.getByRole("status")).toContainText("SRD 275,00");
  await page.screenshot({ path: "test-results/template-studio-mobile.png", fullPage: true, animations: "disabled" });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
});
