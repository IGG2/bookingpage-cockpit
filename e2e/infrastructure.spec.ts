import { expect, test } from "@playwright/test";

test("desktop: infrastructuur toont demo-data, onbekende kosten en capaciteitsmeldingen", async ({ page }) => {
  await page.goto("/infrastructure");
  await expect(page.getByRole("heading", { name: "Infrastructure & Usage" })).toBeVisible();
  await expect(page.getByText("Demodata — geen echte accountgegevens")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Capaciteitsmeldingen" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Actuele projectcapaciteit" })).toBeVisible();
  await expect(page.getByText("Staging:", {exact:false})).toBeVisible();
  await expect(page.getByText("Fictieve gegevens; geen providerverbinding.")).toBeVisible();
  await expect(page.getByRole("cell", { name: "Voorbeeld booking" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "Voorbeeld cockpit" })).toBeVisible();
  await page.getByRole("link", { name: "intern", exact: true }).click();
  await expect(page.getByRole("cell", { name: "Voorbeeld cockpit" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "Voorbeeld booking" })).toHaveCount(0);
});

test("productgroepen en omgevingsfilter werken samen", async ({ page })=>{
  await page.goto("/infrastructure");
  await expect(page.getByRole("table",{name:"Webshops"})).toBeVisible();
  await expect(page.getByRole("table",{name:"Bookingpages"})).toBeVisible();
  await expect(page.getByRole("table",{name:"Websites"})).toBeVisible();
  await page.getByRole("navigation",{name:"Filter producttype"}).getByRole("link",{name:"Webshops"}).click();
  await expect(page.getByRole("cell",{name:"Voorbeeld winkel"})).toBeVisible();
  await expect(page.getByRole("cell",{name:"Voorbeeld booking"})).toHaveCount(0);
  await page.getByRole("navigation",{name:"Filter projecttype"}).getByRole("link",{name:"intern",exact:true}).click();
  await expect(page.getByText("Geen projecten in deze selectie.")).toBeVisible();
});

test("account en staging filters isoleren fictieve projectgroepen",async({page})=>{
  await page.goto("/infrastructure");
  await page.getByRole("navigation",{name:"Filter account"}).getByRole("link",{name:"Voorbeeld A"}).click();
  await page.getByRole("navigation",{name:"Filter projecttype"}).getByRole("link",{name:"staging",exact:true}).click();
  await expect(page.getByRole("cell",{name:"Voorbeeld staging"})).toBeVisible();
  await expect(page.getByRole("cell",{name:"Voorbeeld productie"})).toHaveCount(0);
});
