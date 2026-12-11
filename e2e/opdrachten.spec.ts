import { expect, test } from "@playwright/test";
import { reset } from "./helpers";

test("maak een opdracht voor een project, rond die af en zie de voortgang terug", async ({ page, request }) => {
  await reset(request, "demo");
  await page.goto("/projecten");
  const project = page.getByRole("article").filter({ hasText: "Barber Kev" });
  await project.getByRole("link", { name: "1 van 2 opdrachten afgerond" }).click();
  await expect(page.getByRole("heading", { name: "2 opdrachten", exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Opdracht toevoegen" }).click();
  const form = page.getByRole("dialog", { name: "Nieuwe opdracht" });
  await expect(form.getByLabel("Project", { exact: true }).locator("option:checked")).toHaveText("Barber Kev");
  await form.getByLabel("Titel").fill("Agenda controleren");
  await form.getByLabel("Deadline").fill("2000-01-01");
  await form.getByLabel("Volgende stap").fill("Boek een testsessie");
  await form.getByRole("button", { name: "Opslaan", exact: true }).click();
  await expect(form).toBeHidden();
  await expect(page.getByRole("heading", { name: "Agenda controleren" })).toBeVisible();
  await page.getByRole("link", { name: "Vandaag", exact: true }).click();
  await page.getByTestId("kaart-opdrachten").getByRole("link", { name: /Agenda controleren/ }).click();

  await page.getByLabel("Status van Agenda controleren").selectOption("afgerond");
  await expect(page.getByLabel("Status van Agenda controleren")).toHaveValue("afgerond");
  await page.getByRole("link", { name: "Projecten", exact: true }).click();
  await expect(project.getByRole("link", { name: "2 van 3 opdrachten afgerond" })).toBeVisible();
});

test("filter opdrachten en importeer een bestand tweemaal op mobiel", async ({ page, request }) => {
  await reset(request, "empty");
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/opdrachten");
  await expect(page.getByText("Nog geen opdrachten")).toBeVisible();
  await page.getByText("Opdrachten importeren", { exact: true }).click();
  const file = {
    name: "opdrachten.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ version: 1, tasks: [
      { import_key: "demo/test", title: "Demo testen", workstream: "demos" },
      { import_key: "platform/test", title: "Agenda testen", workstream: "platform", status: "bezig" },
    ] })),
  };
  for (const message of ["2 toegevoegd. 0 stonden al in je overzicht.", "0 toegevoegd. 2 stonden al in je overzicht."]) {
    await page.getByLabel("Cockpit-importbestand").setInputFiles(file);
    await page.getByRole("button", { name: "Importeren", exact: true }).click();
    await expect(page.getByRole("status")).toContainText(message);
  }
  await page.getByLabel("Zoeken", { exact: true }).fill("agenda");
  await page.getByRole("button", { name: "Filteren", exact: true }).click();
  await expect(page.getByRole("heading", { name: "1 opdracht", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Agenda testen" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Demo testen" })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});
