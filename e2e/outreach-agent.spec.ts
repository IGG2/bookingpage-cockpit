import { expect, test } from "@playwright/test";
import { reset } from "./helpers";

test("opvolgagent is bereikbaar vanuit Outreach en vraagt om toestemming", async ({ page, request }) => {
  await reset(request,"demo");
  await page.goto("/outreach");
  await page.getByRole("link", { name: "AI-opvolgagent" }).click();
  await expect(page.getByRole("heading", { name: "AI-opvolgagent" })).toBeVisible();
  await expect(page.getByText(/WhatsApp Business moet nog worden gekoppeld/)).toBeVisible();
  await expect(page.getByRole("checkbox", { name: /De lead wil via WhatsApp/ }).filter({ visible: true })).toHaveAttribute("required", "");
  await expect(page.getByRole("button", { name: "Automatisch verzenden aanzetten" })).toHaveCount(0);
  expect((await request.get("/api/whatsapp/run")).status()).toBe(401);
  expect((await request.post("/api/whatsapp/webhook", { data: {} })).status()).toBe(403);
});
