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
