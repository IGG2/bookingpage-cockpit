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
  // The briefing itself is read-only; separate sales settings are interactive.
  const card = b.getByTestId("briefing-card");
  await expect(card.getByRole("heading", { name: "Dagbriefing" })).toBeVisible();
  await expect(card.locator("button, form, input, select, textarea")).toHaveCount(0);
  await expect(b.getByTestId("sales-command").getByRole("button", { name: "Dagdoelen instellen" })).toBeVisible();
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
  await expect(page).toHaveURL(/\/pipeline\?kaart=[\w-]+#[\w-]+$/);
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
  await first.scrollIntoViewIfNeeded();
  const fb = (await first.boundingBox())!;
  expect(fb.x + fb.width).toBeLessThanOrEqual(375);
  expect(fb.height).toBeGreaterThanOrEqual(40);
  await expect(first).toBeInViewport();
});

test.describe("werkvoorraad en deadlines", () => {
  test("deadlines-kaart toont alleen projecten; alle klantopvolging staat in de werkvoorraad", async ({ page, request }) => {
    await reset(request, "demo");
    await page.goto("/vandaag");
    const kaart = page.getByTestId("kaart-vandaag");
    await expect(kaart.getByTestId("vandaag-item").locator("span.font-medium")).toHaveText(["Deadline Barber Kev"]);
    await expect(kaart.getByRole("heading")).toContainText("1 project");
    const werk = page.getByTestId("werkvoorraad");
    for (const naam of ["Salon Glow", "Coach Ray Fit", "Nails by Joy"]) await expect(werk.getByTestId("werk-item").filter({ hasText: naam })).toHaveCount(1);
    await expect(werk.getByTestId("werk-item").filter({ hasText: "Nails by Joy" })).toContainText("Reactie beoordelen — niet benaderen");
  });

  test("klant buiten de eerste vijf van de briefing staat in de werkvoorraad en opent de juiste kaart", async ({ page, request }) => {
    await reset(request, "demo");
    await page.goto("/opdrachten");
    await page.getByRole("button", { name: "Opdracht toevoegen" }).click();
    const form = page.getByRole("dialog", { name: "Nieuwe opdracht" });
    await form.getByLabel("Titel").fill("Oude achterstand wegwerken");
    await form.getByLabel("Deadline").fill("2000-01-01");
    await form.getByRole("button", { name: "Opslaan", exact: true }).click();
    await expect(form).toBeHidden();

    await page.goto("/vandaag");
    const b = page.getByTestId("dagbriefing");
    await expect(b.getByTestId("briefing-actie")).toHaveCount(5);
    await expect(b.getByText("Nails by Joy opvolgen")).toHaveCount(0);
    await page.getByTestId("werkvoorraad").getByRole("link", { name: /Nails by Joy/ }).click();
    await expect(page).toHaveURL(/\/pipeline\?kaart=[\w-]+#[\w-]+$/);
    const id = new URL(page.url()).hash.slice(1);
    await expect(page.getByTestId("pipeline-focus").locator(`[id="${id}"]`)).toContainText("Nails by Joy");
  });

  test("nieuwe lead zonder deadlines: werkvoorraad toont hem vandaag, deadlines-kaart is leeg", async ({ page, request }) => {
    await reset(request, "empty");
    await page.goto("/pipeline");
    await page.getByRole("button", { name: "Lead toevoegen", exact: true }).click();
    await page.getByLabel("Naam").fill("Studio Nova");
    await page.getByRole("button", { name: "Opslaan" }).click();
    await expect(page.getByTestId("kolom-nieuw").getByText("Studio Nova")).toBeVisible();

    await page.goto("/vandaag");
    await expect(page.getByTestId("dagbriefing").getByTestId("briefing-actie").locator("[data-title]")).toHaveText(["Studio Nova opvolgen"]);
    await expect(page.getByTestId("werkvoorraad").getByTestId("werk-item")).toHaveText([/Studio Nova/]);
    await expect(page.getByTestId("werk-telling-vandaag")).toHaveText("1");
    const kaart = page.getByTestId("kaart-vandaag");
    await expect(kaart).toContainText("Geen projectdeadlines");
    await expect(kaart.getByTestId("vandaag-item")).toHaveCount(0);
  });
});
