import { expect, test, type Page } from "@playwright/test";

/** El mercado nuevo: de cerca, de lejos, y la dirección que lo recuerda todo.
 *  Corre en Chrome y, con `iphone`, en el motor de Safari. */
test.use({ viewport: { width: 390, height: 844 } });

const name = (page: Page) => page.locator(".mk-who a");

test("mercado: pasar de jugador cambia nombre y dirección, y volver de su ficha lo conserva", async ({ page }) => {
  await page.goto("/mercado");
  const first = await name(page).innerText();
  await page.locator(".mk-strip button").nth(1).click();
  await expect(name(page)).not.toHaveText(first);
  await expect(page).toHaveURL(/j=\d+/);
  const chosen = await name(page).innerText();

  await name(page).click();
  await page.waitForURL(/\/jugador\/\d+$/);
  await page.goBack();
  await page.waitForURL(/\/mercado\?j=\d+$/);
  await expect(name(page)).toHaveText(chosen);
  const offCenter = () =>
    page.locator(".mk-player.is-on").evaluate((node) => {
      const box = node.getBoundingClientRect();
      return Math.abs(box.left + box.width / 2 - window.innerWidth / 2);
    });
  await expect.poll(offCenter, "el elegido está en el centro").toBeLessThan(3);
});

test("mercado: una necesidad reduce la baraja, se ve de cerca y viaja en el enlace", async ({ page, context }) => {
  await page.goto("/mercado");
  await page.getByRole("button", { name: /^Todos/ }).click();
  await page.getByLabel("Puesto").selectOption("C");
  await page.getByLabel("Precio máximo").selectOption("9");
  await expect(page).toHaveURL(/vista=cromos/);
  await expect(page).toHaveURL(/pos=C/);
  await expect(page).toHaveURL(/max=9/);
  const prices = await page.locator(".mk-name small").allInnerTexts();
  expect(prices.length).toBeGreaterThan(3);
  for (const price of prices) expect(Number.parseFloat(price.replace(",", "."))).toBeLessThanOrEqual(9);

  const other = await context.newPage();
  await other.goto(page.url());
  await expect(other.locator(".mk-name small").first()).toHaveText(prices[0]);

  const card = page.locator(".mk-card").nth(2);
  const surname = await card.locator("b").innerText();
  await card.getByRole("button").click();
  await expect(name(page)).toContainText(surname);
  await expect(page.locator(".mk-need")).toContainText("Pívots, hasta 9 cr");
});

test("mercado: fichar responde al momento y dice cuánto queda", async ({ page }) => {
  await page.goto("/mercado");
  const line = page.locator(".mk-squad");
  await expect(line).toContainText("0 de 10 · te quedan 110,0 cr");
  await page.getByRole("button", { name: /^Fichar a/ }).click();
  await expect(line).toContainText("1 de 10");
  await expect(line).not.toContainText("110,0");
  await page.getByRole("button", { name: /^Quitar a/ }).click();
  await expect(line).toContainText("te quedan 110,0 cr");
});

test("mercado: sin resultados se dice, y se sale de un toque", async ({ page }) => {
  await page.goto("/mercado?vista=cromos&q=zzzz");
  await expect(page.getByText("Nadie cumple eso")).toBeVisible();
  await page.getByRole("button", { name: "Quitar los filtros" }).click();
  await expect(page.locator(".mk-card").first()).toBeVisible();
});
