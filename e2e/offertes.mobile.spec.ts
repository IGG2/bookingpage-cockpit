import { expect, test } from "@playwright/test";
import { reset } from "./helpers";

test("offertes en klantprijzen op een smal scherm", async ({ page, request }) => {
  await reset(request, "demo");
  await page.setViewportSize({ width: 320, height: 820 });
  await page.goto("/offertes");
  const nav = page.getByRole("navigation", { name: "Hoofdmenu" });
  for (const [label, slug] of [["Offertes", "offertes"], ["Pricing", "pricing"]]) {
    const link = nav.getByRole("link", { name: label, exact: true });
    await link.click();
    await expect(page.getByRole("heading", { name: label, level: 1 })).toBeVisible();
    await expect(link).toHaveAttribute("aria-current", "page");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    await page.screenshot({ path: `test-results/template-studio-${slug}-mobiel.png`, fullPage: true });
  }
});
