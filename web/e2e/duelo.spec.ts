/** Comparar: del jugador suelto al veredicto y de ahí a la plantilla. */
import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

test("un duelo propuesto lleva al veredicto y se puede fichar", async ({ page }) => {
  await page.goto("/comparar");
  await page.getByRole("list", { name: "Duelos de la jornada" }).getByRole("link").first().tap();
  await expect(page).toHaveURL(/ids=\d+(,|%2C)\d+/);
  await expect(page.locator(".duel-rounds li")).toHaveCount(5);
  await expect(page.locator(".duel-verdict h2")).not.toBeEmpty();
  await page.locator(".duel-go").getByRole("button", { name: /^Fichar a/ }).first().tap();
  await expect(page.locator(".duel-go").getByRole("button", { name: /^Quitar a/ })).toHaveCount(1);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("efa-squad") ?? "{}").ids?.length ?? 0)).toBe(1);
});

test("con uno solo se propone rival, y tocarlo monta el duelo", async ({ page }) => {
  await page.goto("/comparar?ids=3766");
  await expect(page.getByRole("heading", { name: /^Rivales para/ })).toBeVisible();
  await page.locator(".duel-rivals button").first().tap();
  await expect(page.locator(".duel-verdict")).toBeVisible();
  // Atrás queda el que había: se ha cambiado al segundo, no al primero.
  await expect(page).toHaveURL(/ids=3766/);
});

test("«Cambiar» abre el buscador y sustituye a ese jugador", async ({ page }) => {
  await page.goto("/comparar?ids=3766,3805");
  const sheet = page.getByRole("dialog", { name: "Añadir jugador a la comparación" });
  // Con las pruebas a la vez, el toque puede llegar antes que el JavaScript.
  await expect(async () => {
    await page.getByRole("button", { name: /^Cambiar a/ }).first().tap({ timeout: 2000 });
    await expect(sheet).toBeVisible({ timeout: 2000 });
  }).toPass();
  await sheet.getByRole("combobox").fill("real madrid");
  await sheet.getByRole("option").first().tap();
  await expect(page).toHaveURL(/ids=(?!3766)\d+(,|%2C)3805$/);
});

test("los enlaces antiguos con tres o cuatro enseñan la tabla", async ({ page }) => {
  await page.goto("/comparar?ids=3766,3805,3936");
  await expect(page.locator(".compare-mobile .compare-head")).toHaveCount(3);
  await page.locator(".compare-head-remove").first().tap();
  await expect(page.locator(".duel-verdict")).toBeVisible();
});
