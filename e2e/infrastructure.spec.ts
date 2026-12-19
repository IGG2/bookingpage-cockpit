import { expect, test } from "@playwright/test";

test("desktop: infrastructuur toont demo-data, onbekende kosten en capaciteitsmeldingen", async ({ page }) => {
  await page.goto("/infrastructure");
  await expect(page.getByRole("heading", { name: "Infrastructure & Usage" })).toBeVisible();
  await expect(page.getByText("Demodata — geen echte accountgegevens")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Capaciteitsmeldingen" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "Voorbeeld booking" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "Voorbeeld cockpit" })).toBeVisible();
  await page.getByRole("link", { name: "intern", exact: true }).click();
  await expect(page.getByRole("cell", { name: "Voorbeeld cockpit" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "Voorbeeld booking" })).toHaveCount(0);
});
