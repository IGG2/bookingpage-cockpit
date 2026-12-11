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

test.describe("overlap met Vandaag doen", () => {
  const vandaagTitels = (page: import("@playwright/test").Page) =>
    page.getByTestId("kaart-vandaag").getByTestId("vandaag-item").locator("span.font-medium");

  test("klanten uit de briefing staan niet dubbel; projectdeadline blijft met juiste telling", async ({ page, request }) => {
    await reset(request, "demo");
    await page.goto("/vandaag");
    const kaart = page.getByTestId("kaart-vandaag");
    await expect(vandaagTitels(page)).toHaveText(["Deadline Barber Kev"]);
    await expect(kaart.getByRole("heading")).toContainText("1 items");
    for (const naam of ["Salon Glow", "Coach Ray Fit", "Nails by Joy"]) {
      await expect(page.getByTestId("dagbriefing").getByRole("link", { name: new RegExp(`${naam} opvolgen`) })).toHaveCount(1);
      await expect(kaart.getByText(`${naam} opvolgen`)).toHaveCount(0);
    }
  });

  test("klant buiten de eerste vijf blijft zichtbaar in Vandaag doen, vóór de deadline", async ({ page, request }) => {
    await reset(request, "demo");
    // Een extra achterstallige opdracht duwt "Nails by Joy opvolgen" (vandaag) naar plek 6 van de briefing.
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
    await expect(b.getByTestId("briefing-actie").first().locator("[data-title]")).toHaveText("Oude achterstand wegwerken");
    await expect(b.getByText("Nails by Joy opvolgen")).toHaveCount(0);
    await expect(vandaagTitels(page)).toHaveText(["Nails by Joy opvolgen", "Deadline Barber Kev"]);
    await expect(page.getByTestId("kaart-vandaag").getByRole("heading")).toContainText("2 items");
    await page.getByTestId("kaart-vandaag").getByRole("link", { name: /Nails by Joy opvolgen/ }).click();
    await expect(page).toHaveURL(/\/pipeline#[\w-]+$/);
    const id = new URL(page.url()).hash.slice(1);
    await expect(page.locator(`[id="${id}"]`)).toContainText("Nails by Joy");
  });

  test("alles voor vandaag staat al in de briefing: Vandaag doen zegt dat", async ({ page, request }) => {
    await reset(request, "empty");
    await page.goto("/pipeline");
    await page.getByRole("button", { name: "Lead toevoegen", exact: true }).click();
    await page.getByLabel("Naam").fill("Studio Nova");
    await page.getByRole("button", { name: "Opslaan" }).click();
    await expect(page.getByTestId("kolom-nieuw").getByText("Studio Nova")).toBeVisible();

    await page.goto("/vandaag");
    await expect(page.getByTestId("dagbriefing").getByTestId("briefing-actie").locator("[data-title]")).toHaveText(["Studio Nova opvolgen"]);
    const kaart = page.getByTestId("kaart-vandaag");
    await expect(kaart).toContainText("Alles voor vandaag staat al in de dagbriefing hierboven.");
    await expect(kaart.getByRole("heading")).toContainText("0 items");
    await expect(kaart.getByTestId("vandaag-item")).toHaveCount(0);
  });
});
