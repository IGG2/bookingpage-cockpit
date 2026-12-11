import { expect, test } from "@playwright/test";
import { reset } from "./helpers";

test("contactmoment loggen zet volgende actie over 3 dagen", async ({ page, request }) => {
  await reset(request, "demo");
  await page.goto("/outreach");
  await page.getByRole("button", { name: "Contactmoment loggen" }).click();
  await page.getByLabel("Contact").selectOption({ label: "Lux Lashes" });
  await page.getByLabel("Kanaal").selectOption("instagram");
  await page.getByLabel("Richting").selectOption("uit");
  await page.getByLabel("Volgende actie over").selectOption("3");
  await page.getByRole("button", { name: "Opslaan" }).click();
  await expect(page.getByTestId("touchpoints").getByText("Lux Lashes").first()).toBeVisible();
  await page.goto("/pipeline");
  const card = page.getByTestId("kolom-benaderd").locator("article", { hasText: "Lux Lashes" });
  await expect(card).toBeVisible();
  const expected = await page.evaluate(() => {
    const d = new Date(new Date().toLocaleString("en-US", { timeZone: "America/Paramaribo" }));
    d.setDate(d.getDate() + 3);
    return d.toLocaleDateString("sv-SE");
  });
  await expect(card.getByText(expected)).toBeVisible();
});

test("reactiepercentage per kanaal zichtbaar", async ({ page, request }) => {
  await reset(request, "demo");
  await page.goto("/outreach");
  await expect(page.getByTestId("rate-instagram")).toContainText("100%");
});
