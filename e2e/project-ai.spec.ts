import { expect, test } from "@playwright/test";
import { reset } from "./helpers";

test("projectopdracht vanuit Cockpit delegeren, terugsturen en afronden", async ({ page, request }) => {
  await reset(request, "demo");
  await page.goto("/opdrachten");
  await page.getByRole("link", { name: "AI-uitvoering voor Mobiele boekingsflow testen" }).click();
  await expect(page.getByText("Barber Kev · Bouw")).toBeVisible();
  await page.getByLabel("Uitvoerder").selectOption("claude");
  await page.getByLabel("Uit te voeren opdracht").fill("Maak een testplan voor de mobiele boeking op een fictieve site.");
  await page.getByLabel("Ik gebruik fictieve gegevens").check();
  await page.getByRole("button", { name: "Opdracht starten" }).click();
  await expect(page.getByText("Klaar voor beoordeling")).toBeVisible();
  await expect(page.getByText(/Testresultaat/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Claude", exact: true })).toBeVisible();
  await page.screenshot({ path: "test-results/crm-ai-opdracht-desktop.png", fullPage: true, animations: "disabled" });
  await page.getByRole("button", { name: "Aanpassing vragen" }).click();
  await expect(page.getByText("Aanpassing gevraagd")).toBeVisible();

  await page.getByLabel("Uitvoerder").selectOption("openai");
  await page.getByLabel("Uit te voeren opdracht").fill("Werk het mobiele testplan uit met een extra controle op annuleren.");
  await page.getByLabel("Ik gebruik fictieve gegevens").check();
  await page.getByRole("button", { name: "Opdracht starten" }).click();
  await expect(page.getByRole("heading", { name: "ChatGPT", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Goedkeuren en taak afronden" }).click();
  await expect(page.getByText("Goedgekeurd", { exact: true })).toBeVisible();

  await page.reload();
  await expect(page.getByText("AI-uitvoering · Afgerond")).toBeVisible();
  await expect(page.getByText("Aanpassing gevraagd")).toBeVisible();
  await page.getByRole("link", { name: "Terug naar projectopdrachten" }).click();
  await expect(page.getByLabel("Status van Mobiele boekingsflow testen")).toHaveValue("afgerond");
  await expect(page.getByText("AI · Goedgekeurd")).toBeVisible();
});
