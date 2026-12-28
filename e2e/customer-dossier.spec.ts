import { expect, test } from "@playwright/test";
import { reset } from "./helpers";

test("klantdossier toont zes gekoppelde onderdelen en houdt andere klanten apart", async ({ page, request }) => {
  await reset(request, "klantdossier");
  await page.goto("/pipeline");
  await page.getByRole("link", { name: "Klantdossier", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Voorbeeld Nagelstudio" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Gesprekken" })).toContainText("Bedankt, ik wil de demo bekijken.");
  const quotes = page.getByRole("region", { name: "Offertes" });
  await quotes.getByText("Conceptofferte · Basis").click();
  await expect(quotes.getByText(/Totaal inrichting/)).toBeVisible();
  await quotes.getByText("Conceptofferte · Basis").click();
  await expect(page.getByRole("region", { name: "Projecten" }).getByRole("link", { name: "Bookingpage · proefproject" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Opdrachten" })).toContainText("Controleer de proefboeking");
  const payments = page.getByRole("region", { name: "Betalingen" });
  await expect(payments.getByText("SRD 1.000,00")).toHaveCount(1);
  await expect(payments).toContainText("Verwacht");
  const appointments = page.getByRole("region", { name: "Afspraken" });
  await expect(appointments).toContainText("Demo bespreken");
  await expect(appointments).toContainText("Demo geboekt");
  await page.screenshot({ path: "test-results/klantdossier-desktop.png", fullPage: true, animations: "disabled" });

  await appointments.getByText("Afspraak vastleggen").click();
  await appointments.getByLabel("Onderwerp").fill("Intake vervolg");
  await appointments.getByLabel("Datum").fill("2027-02-15");
  await appointments.getByLabel("Tijd").fill("14:00");
  await appointments.getByRole("button", { name: "Afspraak opslaan" }).click();
  await expect(appointments.getByRole("status")).toHaveText("Afspraak opgeslagen.");
  await appointments.getByRole("combobox", { name: "Status van Intake vervolg" }).selectOption("afgerond");
  await expect(appointments.getByRole("combobox", { name: "Status van Intake vervolg" })).toHaveValue("afgerond");
  await page.reload();
  await expect(appointments.getByRole("combobox", { name: "Status van Intake vervolg" })).toHaveValue("afgerond");

  await page.getByRole("link", { name: "← Klanten" }).click();
  await page.getByRole("link", { name: "Ander voorbeeldcontact" }).click();
  await expect(page.getByRole("region", { name: "Afspraken" })).not.toContainText("Intake vervolg");
  await expect(page.getByText("Nog geen gesprekken vastgelegd.")).toBeVisible();
});
