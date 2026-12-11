import { expect, test } from "@playwright/test";
import { reset } from "./helpers";

for (const path of ["/vandaag", "/pipeline", "/outreach", "/projecten", "/financien", "/koppelingen"]) {
  test(`geen console-fouten op ${path}`, async ({ page, request }) => {
    await reset(request, "demo");
    const errors: string[] = [];
    page.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 200)); });
    page.on("pageerror", (e) => errors.push(e.message.slice(0, 200)));
    await page.goto(path);
    await page.waitForTimeout(1000);
    expect(errors).toEqual([]);
  });
}
