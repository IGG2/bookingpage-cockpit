import { expect, test, type Page } from "@playwright/test";
import { reset } from "./helpers";

async function addPayment(page: Page, amount: string, currency: string) {
  await page.getByRole("button", { name: "Betaling toevoegen" }).click();
  await page.getByLabel("Bedrag", { exact: true }).fill(amount);
  await page.getByLabel("Valuta", { exact: true }).selectOption(currency);
  await page.getByLabel("Status", { exact: true }).selectOption("ontvangen");
  await page.getByRole("button", { name: "Opslaan", exact: true }).click();
  await expect(page.getByRole("button", { name: "Opslaan", exact: true })).toHaveCount(0);
}

test("gemengde valuta zonder koers → melding, daarna één totaal", async ({ page, request }) => {
  await reset(request, "empty");
  await page.goto("/financien");
  await addPayment(page, "100", "USD");
  await addPayment(page, "500", "SRD");
  const tile = page.getByTestId("ontvangen-maand");
  await expect(page.getByText("Stel een wisselkoers in")).toBeVisible();
  await expect(tile).toContainText("USD 100,00");
  await expect(tile).toContainText("SRD 500,00");
  await page.getByText("Wisselkoers instellen", { exact: true }).click();
  await page.getByLabel("Koers USD → SRD").fill("36");
  await page.getByRole("button", { name: "Koers opslaan" }).click();
  await expect(tile).toContainText("SRD 4.100,00");
  await expect(page.getByText("Stel een wisselkoers in")).toHaveCount(0);
});

test("abonnement pauzeren laat MRR dalen", async ({ page, request }) => {
  await reset(request, "demo");
  await page.goto("/financien?valuta=SRD");
  const mrr = page.getByTestId("mrr");
  await expect(mrr).toContainText("SRD 750,00");
  await page.getByRole("button", { name: "Pauzeer Hosting + onderhoud" }).first().click();
  await expect(mrr).toContainText("SRD 0,00");
});
