import { expect, test } from "@playwright/test";
import { reset } from "./helpers";

test("de assistent maakt een tijdgebonden dagplan en gebruikt bestaande opdrachtstatussen", async ({ page, request }) => {
  await reset(request, "demo");
  await page.goto("/vandaag");
  await page.getByRole("link", { name: "AI-assistent", exact: true }).click();
  await expect(page.getByRole("heading", { name: "AI-assistent" })).toBeVisible();
  await page.getByRole("link", { name: "30 min", exact: true }).click();
  const dagplan = page.getByRole("region", { name: "Dagplan" });
  await expect(dagplan).toContainText("30 minuten ingepland");
  const actionTitle = "Nieuwe salons opvolgen";
  await expect(dagplan.getByRole("link", { name: actionTitle })).toBeVisible();
  await expect(page.getByRole("region", { name: "Geblokkeerd en wacht op feedback" })).toContainText("Herinneringen testen");
  await page.getByRole("button", { name: "Maak een aanpak met AI" }).click();
  await expect(page.getByRole("region", { name: "AI-advies per actie" })).toContainText("Open de opdracht");
  await page.screenshot({ path: "test-results/template-studio-assistent-desktop.png", fullPage: true });
  await dagplan.getByRole("combobox", { name: `Status van ${actionTitle}` }).selectOption("afgerond");
  await expect(dagplan.getByRole("link", { name: actionTitle })).toHaveCount(0);
});
