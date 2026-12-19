import { expect, test } from "@playwright/test";
import { reset } from "./helpers";
import { readFile } from "node:fs/promises";

test("templates: configureer, exporteer en koppel opdrachten één keer", async ({ page, request }) => {
  await reset(request, "empty");
  await page.goto("/projecten");
  await page.getByRole("navigation", { name: "Uitvoering" }).getByRole("link", { name: "Templates" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Templates" })).toBeVisible();
  await page.getByRole("button", { name: "Project toevoegen" }).click();
  await page.getByLabel("Projectnaam").fill("Fictief templateproject");
  await page.getByLabel("Type", { exact: true }).selectOption("booking");
  await page.getByRole("button", { name: "Opslaan", exact: true }).click();
  await page.getByLabel("Bedrijfsnaam").fill("Fictieve Salon");
  await page.getByLabel("Klantslug").fill("../ongeldig");
  await expect(page.getByRole("button", { name: "Download plan (JSON)" })).toBeDisabled();
  await page.getByLabel("Klantslug").fill("fictieve-salon");
  await expect(page.getByText("bp-demo-booking-fictieve-salon", { exact: true })).toBeVisible();
  await page.screenshot({ path: "test-results/template-studio-desktop.png", fullPage: true, animations: "disabled" });
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download plan (JSON)" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("bp-demo-booking-fictieve-salon-plan.json");
  const exported = JSON.parse(await readFile((await download.path())!, "utf-8"));
  expect(exported.mode).toBe("preview-plan");
  expect(exported.config.businessName).toBe("Fictieve Salon");
  const count = exported.tasks.length;
  await page.getByLabel("Kies project").selectOption({ label: "Fictief templateproject · Bookingpage" });
  await expect(page.getByRole("button", { name: "Voeg ontbrekende opdrachten toe" })).toBeDisabled();
  await page.getByLabel("Ik bevestig dat de ontwikkelopdrachten aan dit project worden toegevoegd.").check();
  await page.getByRole("button", { name: "Voeg ontbrekende opdrachten toe" }).click();
  await expect(page.getByText(`${count} opdrachten toegevoegd, 0 al aanwezig.`)).toBeVisible();
  await page.getByRole("button", { name: "Voeg ontbrekende opdrachten toe" }).click();
  await expect(page.getByText(`0 opdrachten toegevoegd, ${count} al aanwezig.`)).toBeVisible();
  await page.getByRole("link", { name: "Bekijk projectopdrachten" }).click();
  await expect(page.getByRole("heading", { name: `${count} opdrachten`, exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Automatische kwaliteitscontrole" })).toBeVisible();
});

test("booking-preview verwijdert gereserveerde tijd uit beschikbare slots", async ({ page }) => {
  await page.goto("/templates");
  const preview = page.getByRole("region", { name: "Interactieve voorbeeldflow" });
  await expect(preview.getByRole("button", { name: "10:00", exact: true })).toHaveCount(0);
  await preview.getByRole("button", { name: "09:00", exact: true }).click();
  await preview.getByRole("button", { name: "Simuleer boeking" }).click();
  await expect(preview.getByRole("status")).toContainText("Voorbeeldafspraak om 09:00 bevestigd");
  await expect(preview.getByRole("button", { name: "09:00", exact: true })).toHaveCount(0);
  await preview.getByRole("button", { name: "Herstel demo" }).click();
  await expect(preview.getByRole("button", { name: "09:00", exact: true })).toBeVisible();
});

test("webshop-preview telt bezorging, begrenst voorraad en registreert geen betaling", async ({ page }) => {
  await page.goto("/templates");
  await page.getByRole("button", { name: /^Webshop/ }).click();
  await page.getByRole("button", { name: "Voeg Verzorgingsproduct toe" }).click();
  await page.getByRole("button", { name: "Voeg Verzorgingsproduct toe" }).click();
  await expect(page.getByRole("button", { name: "Voeg Verzorgingsproduct toe" })).toBeDisabled();
  await page.getByLabel("Leverwijze").selectOption("delivery");
  await expect(page.getByTestId("demo-shop-total")).toHaveText("SRD 500,00");
  await page.getByLabel("Ik begrijp dat dit een simulatie zonder betaling is.").check();
  await page.getByRole("button", { name: "Simuleer bestelling" }).click();
  await expect(page.getByRole("status")).toContainText("wacht op betaling");
  await expect(page.getByRole("button", { name: "Voeg Verzorgingsproduct toe" })).toBeDisabled();
});

test("quotation-preview geeft een indicatie, geen definitieve offerte", async ({ page }) => {
  await page.goto("/templates");
  await page.getByRole("button", { name: /^Quotation/ }).click();
  await page.getByRole("button", { name: "Bereken indicatie" }).click();
  await expect(page.getByRole("status")).toContainText("SRD 275,00");
  await page.getByLabel("Extra materiaal (voorbeeld)").check();
  await page.getByRole("button", { name: "Bereken indicatie" }).click();
  await expect(page.getByRole("status")).toContainText("SRD 350,00");
  await expect(page.getByRole("status")).toContainText("geen definitieve of verzonden offerte");
});
