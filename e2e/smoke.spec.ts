import { expect, test } from "@playwright/test";

test("root opent Vandaag (demo-modus, geen login)", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/vandaag$/);
  await expect(page.getByRole("heading", { name: "Vandaag" })).toBeVisible();
});
