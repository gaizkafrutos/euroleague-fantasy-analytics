import { expect, test, type Page } from "@playwright/test";

/** Mi equipo: fichar desde un hueco, mover, quitar y aplicar los cambios.
 *  Corre en Chrome y, con `iphone`, en el motor de Safari. */
test.use({ viewport: { width: 390, height: 760 } });

const es = (text: string) => Number(text.replace(",", "."));
const score = async (page: Page) => es(await page.locator(".once-score .sr-only").innerText());
const signed = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem("efa-squad") ?? '{"ids":[]}').ids as number[]);

async function mount(page: Page, budget = "110") {
  await page.goto("/mi-equipo");
  await page.getByLabel("Presupuesto en créditos").fill(budget);
  await page.getByRole("button", { name: /^Montar el mejor equipo/ }).click();
  await expect(page.locator(".cancha .tok:not(.is-empty)")).toHaveCount(11);
}

test("mi equipo: un hueco abre a los de su puesto y el elegido ocupa su sitio", async ({ page }) => {
  await page.goto("/mi-equipo");
  await page.getByRole("button", { name: "Fichar pívot" }).first().click();
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByRole("button", { name: /^Pívots/ })).toHaveAttribute("aria-pressed", "true");
  for (const option of await sheet.getByRole("option").all()) await expect(option).toContainText("Pívot");
  await sheet.getByRole("option").first().click();
  await expect(sheet).toBeHidden();
  await expect(page.locator(".court .tok:not(.is-empty)")).toHaveCount(1);
  expect(await signed(page)).toHaveLength(1);
  expect(await score(page)).toBeGreaterThan(0);

  // Y la próxima vez el buscador vuelve a enseñar a todos.
  await page.getByRole("button", { name: "Buscar a quién fichar" }).click();
  await expect(sheet.getByRole("button", { name: "Todos" })).toHaveAttribute("aria-pressed", "true");
});

test("mi equipo: el total es la suma de lo que se ve en cada sitio", async ({ page }) => {
  await mount(page);
  const shown = (await page.locator(".cancha .tok .tok-proj").allInnerTexts()).map(es);
  expect(shown).toHaveLength(11);
  const total = shown.reduce((sum, value) => sum + value, 0);
  // Cada cifra va redondeada a una décima.
  expect(Math.abs(total - (await score(page)))).toBeLessThan(0.6);
});

test("mi equipo: mover, quitar y deshacer", async ({ page }) => {
  await mount(page);
  const before = await score(page);
  const starter = page.locator(".court .tok.is-starter").first();
  const id = await starter.getAttribute("data-id");

  await starter.click();
  const panel = page.locator(".once-panel");
  await expect(panel).toBeVisible();
  await panel.getByRole("button", { name: "Mover" }).click();
  // Con cualquiera del banquillo que lo permita: no todos valen en un quinteto.
  for (const other of await page.locator(".once-row.is-half .tok").all()) {
    await other.click();
    if (!(await panel.isVisible())) break;
  }
  await expect(panel).toBeHidden();
  await expect(page.locator(`.once-row.is-half .tok[data-id="${id}"]`)).toHaveCount(1);
  await expect.poll(() => score(page)).toBeLessThan(before);

  await page.getByRole("button", { name: "Deshacer" }).click();
  await expect.poll(() => score(page)).toBe(before);

  await page.locator(`.court .tok[data-id="${id}"]`).click();
  await panel.getByRole("button", { name: "Quitar" }).click();
  await expect(page.locator(".cancha .tok:not(.is-empty)")).toHaveCount(10);
  expect(await signed(page)).not.toContain(Number(id));
});

test("mi equipo: aplicar el plan da los puntos prometidos", async ({ page }) => {
  await mount(page, "85");
  await page.getByLabel("Presupuesto en créditos").fill("112");
  const offer = page.getByRole("button", { name: /^Gana .* puntos con/ });
  await expect(offer).toBeVisible({ timeout: 15_000 });
  const gain = es((await offer.innerText()).match(/[\d,]+/)![0]);
  const before = await score(page);
  await offer.click();
  await page.getByRole("button", { name: "Aplicar el plan" }).click();
  await expect(page.getByRole("heading", { name: "Quinteto" })).toBeVisible();
  await expect.poll(async () => Math.abs((await score(page)) - before - gain)).toBeLessThan(0.11);
});
