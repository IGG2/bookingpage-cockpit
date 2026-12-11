import { expect, test } from "@playwright/test";
import { reset } from "./helpers";

test("briefing toont acties in vaste volgorde", async ({ page, request }) => {
  await reset(request, "demo");
  await page.goto("/vandaag");
  const b = page.getByTestId("dagbriefing");
  await expect(b.getByRole("heading", { name: "Dagbriefing" })).toBeVisible();
  await expect(b.getByTestId("briefing-samenvatting")).toHaveText("1 opdracht te laat, 1 geblokkeerd en 3 klanten om op te volgen.");
  await expect(b.getByTestId("briefing-actie").locator("[data-title]")).toHaveText([
    "Nieuwe salons opvolgen",
    "Salon Glow opvolgen",
    "Coach Ray Fit opvolgen",
    "Herinneringen testen",
    "Nails by Joy opvolgen",
  ]);
  await expect(b.getByTestId("briefing-actie").first()).toHaveAttribute("data-tone", "te_laat");
});

test("briefing is alleen-lezen: geen knoppen of formulieren", async ({ page, request }) => {
  await reset(request, "demo");
  await page.goto("/vandaag");
  const b = page.getByTestId("dagbriefing");
  await expect(b.getByTestId("briefing-actie").first()).toBeVisible();
  await expect(b.locator("button, form, input, select, textarea")).toHaveCount(0);
});

test("opdracht-link opent de opdracht", async ({ page, request }) => {
  await reset(request, "demo");
  await page.goto("/vandaag");
  await page.getByTestId("dagbriefing").getByRole("link", { name: /Nieuwe salons opvolgen/ }).click();
  await expect(page).toHaveURL(/\/opdrachten#taak-[\w-]+$/);
  const id = new URL(page.url()).hash.slice(1);
  await expect(page.locator(`[id="${id}"]`)).toContainText("Nieuwe salons opvolgen");
});

test("klant-link opent de deal in de pipeline", async ({ page, request }) => {
  await reset(request, "demo");
  await page.goto("/vandaag");
  await page.getByTestId("dagbriefing").getByRole("link", { name: /Salon Glow opvolgen/ }).click();
  await expect(page).toHaveURL(/\/pipeline#[\w-]+$/);
  const id = new URL(page.url()).hash.slice(1);
  await expect(page.locator(`[id="${id}"]`)).toContainText("Salon Glow");
});

test("samenvattingslinks filteren de opdrachten", async ({ page, request }) => {
  await reset(request, "demo");
  await page.goto("/vandaag");
  await page.getByTestId("dagbriefing").getByRole("link", { name: "1 te laat" }).click();
  await expect(page).toHaveURL(/\/opdrachten\?status=te_laat$/);
  await expect(page.getByText("Nieuwe salons opvolgen")).toBeVisible();
  await page.goto("/vandaag");
  await page.getByTestId("dagbriefing").getByRole("link", { name: "1 geblokkeerd" }).click();
  await expect(page).toHaveURL(/\/opdrachten\?status=geblokkeerd$/);
  await expect(page.getByText("Herinneringen testen")).toBeVisible();
  await page.goto("/vandaag");
  await page.getByTestId("dagbriefing").getByRole("link", { name: "3 klanten" }).click();
  await expect(page).toHaveURL(/\/pipeline$/);
});

test("lege werkruimte: briefing zonder acties en zonder fouten", async ({ page, request }) => {
  await reset(request, "empty");
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/vandaag");
  const b = page.getByTestId("dagbriefing");
  await expect(b.getByTestId("briefing-samenvatting")).toHaveText("Geen achterstand. Tijd voor nieuwe outreach.");
  await expect(b.getByTestId("briefing-actie")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("mobiel: briefing bovenaan, binnen de breedte, acties aanklikbaar", async ({ page, request }) => {
  await reset(request, "demo");
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/vandaag");
  const b = page.getByTestId("dagbriefing");
  const box = (await b.boundingBox())!;
  expect(box.y).toBeLessThan(120);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  const first = b.getByTestId("briefing-actie").first().getByRole("link");
  const fb = (await first.boundingBox())!;
  expect(fb.x + fb.width).toBeLessThanOrEqual(375);
  expect(fb.height).toBeGreaterThanOrEqual(40);
  await expect(first).toBeInViewport();
});
