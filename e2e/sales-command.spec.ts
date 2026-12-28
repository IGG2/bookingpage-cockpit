import { test, expect } from "@playwright/test";
import { reset } from "./helpers";

test("daily goals, compact card and focused tabs stay usable on desktop and mobile",async({page,request})=>{
  await reset(request,"demo");
  for(const width of [1440,375]){
    await page.setViewportSize({width,height:900});
    await page.goto("/vandaag");
    const command=page.getByTestId("sales-command");
    await expect(command).toContainText("Eerste pitches bezorgd");
    await expect(command).toContainText("0 / 5–10");
    await expect(command.getByTestId("sales-priority").first()).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.screenshot({path:`test-results/template-studio-sales-command-${width}.png`,fullPage:true});
    await page.goto("/pipeline?tab=wacht");
    const compact=page.locator("article",{hasText:"Salon Glow"});
    await expect(compact.getByTestId("volgende-actie")).toContainText("Offerte nabellen");
    await expect(compact.getByTestId("contactaanpak")).toHaveCount(0);
    await compact.getByRole("link",{name:"Klantkaart openen"}).click();
    const focus=page.getByTestId("pipeline-focus");
    await expect(focus.getByTestId("klant-overzicht")).toBeVisible();
    await expect(focus.getByRole("button",{name:"Overzicht",exact:true})).toHaveAttribute("aria-pressed","true");
    await focus.getByRole("button",{name:"Communicatie",exact:true}).click();
    await expect(focus.getByText("Contacthistorie")).toBeVisible();
    await expect(focus.getByRole("button",{name:"Communicatie",exact:true})).toHaveAttribute("aria-pressed","true");
    await expect(focus.getByTestId("contactaanpak")).toBeVisible();
    await focus.getByRole("button",{name:"Product",exact:true}).click();
    await expect(focus.getByTestId("kaart-product")).toContainText("Demo gedeeld");
    await focus.getByRole("button",{name:"Automatisering",exact:true}).click();
    await expect(focus.getByTestId("kaart-automatisering")).toContainText("Een concept verstuurt niets");
    await focus.getByRole("button",{name:"Financiën",exact:true}).click();
    await expect(focus.getByTestId("kaart-financien")).toContainText("Dealwaarde");
    await focus.getByRole("button",{name:"Overzicht",exact:true}).click();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.screenshot({path:`test-results/template-studio-sales-card-${width}.png`,fullPage:true});
  }
});

test("a fixture customer card link survives an independent demo reset", async ({page,request})=>{
  await reset(request,"demo");
  await page.goto("/pipeline?tab=wacht");
  const link=page.locator("article",{hasText:"Salon Glow"}).getByRole("link",{name:"Klantkaart openen"});
  const href=await link.getAttribute("href");
  expect(href).toMatch(/kaart=/);
  await reset(request,"demo");
  await page.goto(href!);
  await expect(page.getByTestId("pipeline-focus").getByTestId("klant-overzicht")).toBeVisible();
  await expect(page.getByTestId("pipeline-focus")).toContainText("Salon Glow");
  await page.reload();
  await expect(page.getByTestId("pipeline-focus")).toContainText("Salon Glow");
});

test("klantnotities blijven opgeslagen bij de juiste klant", async ({ page, request }) => {
  await reset(request, "demo");
  await page.goto("/pipeline?tab=wacht");
  const otherCard = await page.locator("article", { hasText: "Spa Serene" })
    .getByRole("link", { name: "Klantkaart openen" }).getAttribute("href");
  await page.locator("article", { hasText: "Salon Glow" }).getByRole("link", { name: "Klantkaart openen" }).click();
  const tab = page.getByRole("button", { name: "Notities", exact: true });
  await tab.click();
  const panel = page.getByRole("region", { name: "Klantnotities" });
  const field = panel.getByRole("textbox", { name: "Nieuwe notitie" });
  const save = panel.getByRole("button", { name: "Notitie opslaan" });
  await expect(panel).toContainText("Nog geen notities bij deze klant.");
  await expect(save).toBeDisabled();
  await field.fill("Wil een extra agenda.\nPlanning vrijdag bespreken.");
  await page.getByRole("button", { name: "Overzicht", exact: true }).click();
  await tab.click();
  await expect(field).toHaveValue("Wil een extra agenda.\nPlanning vrijdag bespreken.");
  await save.click();
  await expect(panel.getByRole("status")).toHaveText("Notitie opgeslagen.");
  await expect(field).toBeEmpty();
  await expect(panel.locator("li").first()).toContainText("Wil een extra agenda.");

  await field.fill("Dinsdag bellen over de inrichting.");
  await save.click();
  await expect(panel.locator("li").first()).toContainText("Dinsdag bellen over de inrichting.");
  await page.reload();
  await tab.click();
  await expect(panel.locator("li")).toHaveCount(2);
  await expect(panel.locator("li").last()).toContainText("Planning vrijdag bespreken.");
  await expect(panel.locator("time")).toHaveCount(2);
  await page.screenshot({ path: "test-results/template-studio-klantnotities-desktop.png", fullPage: true });

  expect(otherCard).toBeTruthy();
  await page.goto(otherCard!);
  await tab.click();
  await expect(panel).toContainText("Nog geen notities bij deze klant.");
  await page.goto("/vandaag");
  await expect(page.getByTestId("kaart-vastleggen")).not.toContainText("Dinsdag bellen over de inrichting.");
});

test("reply suggestion requires a separate explicit save", async ({page,request})=>{
  await reset(request,"demo");
  await page.goto("/verkoop/reacties");
  const item=page.locator("li",{hasText:"Nails by Joy"});
  await expect(item.getByTestId("reactie-voorstel")).toContainText("Voorstel:");
  await item.getByRole("button",{name:"Gebruik voorstel"}).click();
  await expect(item.getByLabel("Reactielabel")).toHaveValue("interesse");
  await page.reload();
  await expect(item.getByLabel("Reactielabel")).toHaveValue("");
  await item.getByRole("button",{name:"Gebruik voorstel"}).click();
  await item.getByRole("button",{name:"Reactie opslaan"}).click();
  await expect(item).toHaveCount(0);
  await page.getByRole("link",{name:/^Interesse ·/}).click();
  await expect(item.getByLabel("Reactielabel")).toHaveValue("interesse");
});
