import { expect, test } from "@playwright/test";
import { reset } from "./helpers";

test("lege workspace: elke kaart toont lege staat", async ({ page, request }) => {
  await reset(request, "empty");
  await page.goto("/vandaag");
  await expect(page.getByTestId("kaart-vandaag")).toContainText("Geen projectdeadlines");
  await expect(page.getByTestId("werkvoorraad")).toContainText("Geen achterstand in de pipeline");
  await expect(page.getByTestId("intake-runs")).toContainText("Nog geen run ontvangen");
  await expect(page.getByTestId("kaart-omzet")).toContainText("Stel een omzetdoel in");
  await expect(page.getByTestId("kaart-funnel")).toBeVisible();
  await expect(page.getByTestId("kaart-doelen")).toContainText("Nog geen doelen");
  await expect(page.getByTestId("kaart-deals")).toContainText("0");
});

// Bewust verplaatst: achterstallige klantopvolging staat nu als actie in de dagbriefing, niet meer in "Vandaag doen".
test("overdue deal staat in de dagbriefing als te laat", async ({ page, request }) => {
  await reset(request, "demo");
  await page.goto("/vandaag");
  const actie = page.getByTestId("dagbriefing").getByTestId("briefing-actie").filter({ hasText: "Salon Glow opvolgen" });
  await expect(actie).toHaveAttribute("data-tone", "te_laat");
  await expect(page.getByTestId("kaart-vandaag").getByText("Salon Glow opvolgen")).toHaveCount(0);
});

test("weekritme vandaag afvinken blijft na reload", async ({ page, request }) => {
  await reset(request, "empty");
  await page.goto("/vandaag");
  const btn = page.getByRole("button", { name: /Vandaag afvinken/ });
  await btn.click();
  await expect(btn).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(page.getByRole("button", { name: /Vandaag afvinken/ })).toHaveAttribute("aria-pressed", "true");
});

test("notitie vastleggen verschijnt in lijst", async ({ page, request }) => {
  await reset(request, "empty");
  await page.goto("/vandaag");
  await page.getByLabel("Leg iets vast").fill("Salon Glow wil ook een webshop");
  await page.getByLabel("Leg iets vast").press("Enter");
  await expect(page.getByTestId("kaart-vastleggen")).toContainText("Salon Glow wil ook een webshop");
});

test("doel toevoegen", async ({ page, request }) => {
  await reset(request, "empty");
  await page.goto("/vandaag");
  await page.getByRole("button", { name: "Doel toevoegen" }).click();
  await page.getByLabel("Doel", { exact: true }).fill("Nieuwe klanten");
  await page.getByLabel("Streefwaarde").fill("12");
  await page.getByRole("button", { name: "Opslaan", exact: true }).click();
  await expect(page.getByTestId("kaart-doelen")).toContainText("Nieuwe klanten");
});
