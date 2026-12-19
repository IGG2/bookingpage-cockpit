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

test("shared daily targets save, survive reload and reject invalid combinations",async({page,request})=>{
  await reset(request,"demo");
  for(const width of [375,1440]){
    await page.setViewportSize({width,height:900});
    await page.goto("/vandaag");
    await page.getByRole("button",{name:"Dagdoelen instellen"}).click();
    await page.getByLabel("Eerste pitches (minimum)").fill("8");
    await page.getByLabel("Eerste pitches (streefmaximum)").fill("5");
    await page.getByRole("button",{name:"Doelen opslaan"}).click();
    await expect(page.getByRole("alert").filter({hasText:"minimum"})).toBeVisible();
    await page.getByLabel("Eerste pitches (minimum)").fill("3");
    await page.getByLabel("Eerste pitches (streefmaximum)").fill("8");
    await page.getByLabel("Opvolgingen",{exact:true}).fill("7");
    await page.getByLabel("Warme leads",{exact:true}).fill("4");
    await page.getByRole("button",{name:"Doelen opslaan"}).click();
    await expect(page.getByText("Dagdoelen opgeslagen.",{exact:true})).toBeVisible();
    await page.reload();
    await expect(page.getByTestId("sales-command")).toContainText("0 / 3–8");
    await expect(page.getByTestId("sales-command").getByRole("link",{name:/Opvolgingen vastgelegd/})).toContainText("/ 7");
    await expect(page.getByTestId("sales-command").getByRole("link",{name:/Warme leads benaderd/})).toContainText("/ 4");
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.getByRole("button",{name:"Dagdoelen instellen"}).click();
    await page.screenshot({path:`test-results/template-studio-daily-goals-${width}.png`,fullPage:true});
  }
});
