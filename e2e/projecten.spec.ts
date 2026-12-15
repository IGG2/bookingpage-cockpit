import { expect, test } from "@playwright/test";
import { reset } from "./helpers";

test("lege staat projecten", async ({ page, request }) => {
  await reset(request, "empty");
  await page.goto("/projecten");
  await expect(page.getByText("Nog geen projecten")).toBeVisible();
});

test("project in juiste fase met koppelstatus", async ({ page, request }) => {
  await reset(request, "demo");
  await page.goto("/projecten");
  const card = page.getByTestId("fase-bouw").locator("article", { hasText: "Barber Kev" });
  await expect(card).toBeVisible();
  await card.getByText("Technische status", { exact: true }).click();
  await expect(card.getByText("GitHub: geen token ingesteld")).toBeVisible();
});

test("project toevoegen en fase wijzigen", async ({ page, request }) => {
  await reset(request, "empty");
  await page.goto("/projecten");
  await page.getByRole("button", { name: "Project toevoegen" }).click();
  await page.getByLabel("Projectnaam").fill("Lux Lashes booking");
  await page.getByRole("button", { name: "Opslaan" }).click();
  await page.getByTestId("fase-intake").getByLabel("Fase van Lux Lashes booking").selectOption("design");
  await expect(page.getByTestId("fase-design").getByText("Lux Lashes booking")).toBeVisible();
});

test("koppelingen toont status", async ({ page }) => {
  await page.goto("/koppelingen");
  await expect(page.getByTestId("koppeling-github")).toContainText("Geen token");
  await expect(page.getByTestId("koppeling-vercel")).toContainText("Geen token");
});

test("ongeldige live-URL geeft nette melding", async ({ page, request }) => {
  await reset(request, "empty");
  await page.goto("/projecten");
  await page.getByRole("button", { name: "Project toevoegen" }).click();
  await page.getByLabel("Projectnaam").fill("Test");
  await page.getByLabel("Live-URL").fill("javascript:alert(1)");
  await page.getByRole("button", { name: "Opslaan" }).click();
  await expect(page.getByText("Controleer de velden")).toBeVisible();
});
