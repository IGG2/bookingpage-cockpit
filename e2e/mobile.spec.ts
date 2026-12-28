import { expect, test } from "@playwright/test";

test("mobiel: hoofdmenu, instellingen en infrastructure zijn bereikbaar", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/vandaag$/);
  await expect(page.getByRole("heading", { level: 1, name: /^Vandaag:/ })).toBeVisible();
  const nav = page.getByRole("navigation", { name: "Hoofdmenu" });
  await expect(nav).toBeVisible();
  for (const label of ["Vandaag", "Verkoop", "Uitvoering", "Financiën"]) {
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
