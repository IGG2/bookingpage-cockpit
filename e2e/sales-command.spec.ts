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
