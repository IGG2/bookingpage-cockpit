import { expect, test } from "@playwright/test";
import { reset } from "./helpers";

test("hoofdnavigatie, zoekfilters en vaste verkoopweergaven werken op mobiel", async ({ page, request }) => {
  await reset(request, "demo");
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/vandaag");
  const menu = page.getByRole("navigation", { name: "Hoofdmenu" });
  await expect(menu.getByRole("link")).toHaveText(["Vandaag", "Verkoop", "Uitvoering", "Financiën", "Offertes", "Pricing"]);
  await expect(page.getByRole("heading", { name: "AI-opvolgagent" })).toBeVisible();
  await menu.getByRole("link", { name: "Verkoop" }).click();
  await page.getByRole("searchbox", { name: "Zoek in de pipeline" }).fill("bestaat niet");
  await page.getByRole("button", { name: "Zoeken", exact: true }).click();
  await expect(page.getByText("Geen bedrijven voor deze selectie.")).toBeVisible();
  await page.getByRole("link", { name: "Warme leads" }).click();
  await expect(page.getByRole("link", { name: "Warme leads" })).toHaveAttribute("aria-current", "page");
  await page.getByRole("navigation", { name: "Verkoop", exact: true }).getByRole("link", { name: "Koude leads" }).click();
  await expect(page.getByRole("link", { name: /Te onderzoeken/ })).toHaveAttribute("aria-current", "page");
  await page.getByRole("link", { name: "Reactie-inbox", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Reactie-inbox" })).toBeVisible();
  await page.getByRole("link", { name: "Resultaten", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Pitchresultaten" })).toBeVisible();
});
