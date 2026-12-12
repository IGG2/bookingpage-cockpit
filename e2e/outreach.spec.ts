import { expect, test } from "@playwright/test";
import { reset } from "./helpers";

test("contactmoment loggen: fase, bevestigde vervolgactie en datum over 3 dagen", async ({ page, request }) => {
  await reset(request, "demo");
  await page.goto("/outreach");
  await page.getByRole("button", { name: "Contactmoment loggen" }).click();
  const dlg = page.getByTestId("contactmoment-venster");
  await dlg.getByLabel("Contact", { exact: true }).selectOption({ label: "Lux Lashes · Nieuw" });
  await dlg.getByLabel("Kanaal").selectOption("instagram");
  await dlg.getByLabel("Richting").selectOption("uit");
  await expect(dlg.getByLabel("Fase na dit contact")).toHaveValue("benaderd");
  await expect(dlg.getByLabel("Volgende actie")).toHaveValue("Reactie opvolgen");
  await dlg.getByRole("button", { name: "Over 3 dagen" }).click();
  await dlg.getByRole("button", { name: "Opslaan" }).click();
  await expect(dlg).toBeHidden();
  await expect(page.getByTestId("touchpoints").getByText("Lux Lashes").first()).toBeVisible();
  await page.goto("/pipeline");
  const card = page.getByTestId("kolom-benaderd").locator("article", { hasText: "Lux Lashes" });
  await expect(card).toBeVisible();
  const expected = await page.evaluate(() => {
    const d = new Date(new Date().toLocaleString("en-US", { timeZone: "America/Paramaribo" }));
    d.setDate(d.getDate() + 3);
    return d.toLocaleDateString("sv-SE");
  });
  await expect(card.getByText(`Reactie opvolgen · ${expected}`)).toBeVisible();
});

test("reactiepercentage per kanaal zichtbaar", async ({ page, request }) => {
  await reset(request, "demo");
  await page.goto("/outreach");
  await expect(page.getByTestId("rate-instagram")).toContainText("100%");
});
