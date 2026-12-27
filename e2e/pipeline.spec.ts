import { expect, test } from "@playwright/test";
import { reset } from "./helpers";

test("lege staat", async ({ page, request }) => {
  await reset(request, "empty");
  await page.goto("/pipeline");
  await expect(page.getByText("Nog geen leads")).toBeVisible();
  await expect(page.getByRole("button", { name: "Eerste lead toevoegen" })).toBeVisible();
});

test("lead toevoegen op 375px", async ({ page, request }) => {
  await reset(request, "empty");
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/pipeline");
  await page.getByRole("button", { name: "Lead toevoegen", exact: true }).click();
  await page.getByLabel("Naam").fill("Salon Glow");
  await page.getByLabel("Kanaal").selectOption("whatsapp");
  await page.getByRole("button", { name: "Opslaan" }).click();
  const col = page.getByTestId("kolom-nieuw");
  await expect(col.getByText("Salon Glow")).toBeVisible();
});

test("fase wijzigen via dropdown blijft na reload", async ({ page, request }) => {
  await reset(request, "empty");
  await page.goto("/pipeline");
  await page.getByRole("button", { name: "Lead toevoegen", exact: true }).click();
  await page.getByLabel("Naam").fill("Nails by Joy");
  await page.getByRole("button", { name: "Opslaan" }).click();
  await page.getByTestId("kolom-nieuw").getByLabel("Fase van Nails by Joy").selectOption("benaderd");
  await expect(page.getByTestId("kolom-benaderd").getByText("Nails by Joy")).toBeVisible();
  await page.reload();
  await expect(page.getByTestId("kolom-benaderd").getByText("Nails by Joy")).toBeVisible();
});

test("deal zonder volgende stap staat rood", async ({ page, request }) => {
  await reset(request, "demo");
  await page.goto("/pipeline");
  await expect(page.getByTestId("kolom-benaderd").getByText("Geen volgende stap")).toHaveClass(/text-danger/);
});

test("bord schuift binnen de pagina, menu blijft heel", async ({ page, request }) => {
  await reset(request, "demo");
  await page.setViewportSize({ width: 1400, height: 800 });
  await page.goto("/pipeline");
  await expect(page.getByTestId("kolom-nieuw")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1400);
});

test("Bookingpage-offerte kiezen, berekenen en bewaren vanaf een klantkaart", async ({ page, request }) => {
  await reset(request, "empty");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/pipeline");
  await page.getByRole("button", { name: "Lead toevoegen", exact: true }).click();
  await page.getByLabel("Naam").fill("Studio Voorbeeld");
  await page.getByRole("button", { name: "Opslaan" }).click();
  await page.getByTestId("kolom-nieuw").getByRole("link", { name: "Klantkaart openen" }).click();
  await page.getByRole("link", { name: "Bookingpage-offerte" }).click();
  await page.getByRole("combobox", { name: "Pakket", exact: true }).selectOption("business");
  await page.getByRole("spinbutton", { name: /Aantal extra agenda/ }).fill("1");
  await page.getByRole("checkbox", { name: /Automatische WhatsApp/ }).check();
  await page.getByRole("checkbox", { name: "Eigen domein" }).check();
  await expect(page.getByTestId("quote-setup")).toHaveText("SRD 5.000,00");
  await expect(page.getByTestId("quote-monthly")).toHaveText("SRD 1.125,00");
  await page.getByRole("button", { name: "Concept opslaan" }).click();
  await expect(page.getByRole("status")).toHaveText("Concept opgeslagen bij deze klant.");
  await page.reload();
  await page.getByRole("button", { name: "Bekijk concept" }).click();
  await expect(page.locator("#booking-quote-print")).toContainText("Eigen domein");
  await expect(page.locator("#booking-quote-print")).toContainText("SRD 1.125,00 per maand");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.screenshot({ path: "test-results/booking-offerte-mobiel.png", fullPage: true });
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(page.getByRole("heading", { name: "Voorvertoning" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1440);
  await page.screenshot({ path: "test-results/booking-offerte-desktop.png", fullPage: true });
});
