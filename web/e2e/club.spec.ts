/** Ficha de club: del próximo partido al entrenador y a la plantilla. */
import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

test("los partidos de la jornada llevan a la ficha de cada club", async ({ page }) => {
  await page.goto("/equipos");
  await expect(page.locator(".matches li")).toHaveCount(10);
  await page.locator(".matches").getByRole("link", { name: /Crvena Zvezda/ }).tap();
  await expect(page).toHaveURL(/\/equipos\/RED$/);
  await expect(page.getByRole("heading", { level: 1, name: "Crvena Zvezda" })).toBeVisible();
});

test("la escena suma 100 % y el entrenador se ficha desde ahí", async ({ page }) => {
  await page.goto("/equipos/RED");
  const odds = (await page.locator(".scene-prob").allInnerTexts()).map((text) => parseInt(text, 10));
  expect(odds[0] + odds[1]).toBe(100);
  await page.locator(".coach").getByRole("button", { name: /^(Fichar|Poner)/ }).tap();
  expect(await page.evaluate(() => Boolean(JSON.parse(localStorage.getItem("efa-squad") ?? "{}").coach))).toBe(true);
});

test("cada jugador sale una vez y abre su ficha", async ({ page }) => {
  await page.goto("/equipos/RED");
  const links = page.locator(".crew li a:visible");
  const hrefs = await links.evaluateAll((nodes) => nodes.map((node) => node.getAttribute("href")));
  expect(new Set(hrefs).size).toBe(hrefs.length);
  expect(hrefs.length).toBeGreaterThan(10);
  await links.first().tap();
  await expect(page).toHaveURL(/\/jugador\/\d+$/);
});
