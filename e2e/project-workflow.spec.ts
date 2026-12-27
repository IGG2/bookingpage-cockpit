import { expect, test } from "@playwright/test";
import { reset } from "./helpers";

test("van klantkaart naar bouwplan, projectbewijs en verkoopinstellingen", async ({ page, request }) => {
  await reset(request, "demo");
  await page.goto("/pipeline?tab=wacht");
  await page.locator("article", { hasText: "Salon Glow" }).getByRole("link", { name: "Klantkaart openen" }).click();
  await expect(page).toHaveURL(/\/pipeline\?kaart=/);
  const dealUrl = page.url();
  await page.getByRole("button", { name: "Product", exact: true }).click();
  await page.getByLabel("Projecttype").selectOption("booking");
  await page.getByRole("button", { name: "Start bouwproject" }).click();
  await expect(page).toHaveURL(/\/templates\?project=/);
  await expect(page.getByLabel("Bedrijfsnaam")).toHaveValue("Salon Glow");
  await page.getByLabel(/Ik bevestig dat de ontwikkelopdrachten/).check();
  await page.getByRole("button", { name: "Voeg ontbrekende opdrachten toe" }).click();
  await expect(page.getByText("11 opdrachten toegevoegd, 0 al aanwezig.")).toBeVisible();

  await page.goto(dealUrl);
  await page.getByRole("button", { name: "Product", exact: true }).click();
  await page.getByRole("link", { name: "Open bouwproject" }).click();
  const card = page.locator("article", { hasText: "Salon Glow" });
  await card.getByText("Bouwopdracht en tests", { exact: true }).click();
  await card.getByLabel("Bouwopdracht", { exact: true }).fill("Test beschikbaarheid en slotconflicten.");
  await card.getByLabel("Vercel-preview", { exact: true }).fill("https://sb-fictieve-bouwpreview.vercel.run");
  await card.getByLabel("Testbewijs").fill("Synthetische reserveringscontrole.");
  await card.getByRole("button", { name: "Bewaar bouwgegevens" }).click();
  await expect(card.getByText("Bouwgegevens opgeslagen.")).toBeVisible();
  await expect(card.getByRole("link", { name: "Bouwpreview ↗" })).toHaveAttribute("href", "https://sb-fictieve-bouwpreview.vercel.run");
  await page.screenshot({ path: "test-results/project-workflow.png", fullPage: true });

  await page.goto("/vandaag");
  await page.getByText("Dagdoelen en opvolgtermijn aanpassen", { exact: true }).click();
  await page.getByLabel("Opvolgingen per dag").fill("7");
  await page.getByLabel("Dagen tot regulier herinneringsconcept").fill("4");
  await page.getByRole("button", { name: "Bewaar instellingen" }).click();
  await expect(page.getByText("Instellingen opgeslagen.")).toBeVisible();
  await page.reload();
  await page.getByText("Dagdoelen en opvolgtermijn aanpassen", { exact: true }).click();
  await expect(page.getByLabel("Opvolgingen per dag")).toHaveValue("7");
});
