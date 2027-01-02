import { expect, test, type Page } from "@playwright/test";

/** Los cuatro buscadores en un móvil táctil.
 *
 *  Playwright no abre el teclado del iPhone. Lo que sí se puede comprobar es lo
 *  que fallaba: que la hoja se ajusta al trozo visible (aquí, encogiendo la
 *  ventana lo que ocupa el teclado), que los resultados se ven, que la página
 *  de detrás no se mueve y que deslizar el dedo no elige a nadie. */
const SCREEN = { width: 390, height: 844 };
const KEYBOARD = 346;

test.use({ viewport: SCREEN, hasTouch: true, isMobile: true });

const SEARCHES = [
  { name: "cabecera", path: "/equipos", label: "Buscar jugador o equipo" },
  { name: "mi equipo", path: "/mi-equipo", label: "Buscar a quién fichar" },
  { name: "comparar", path: "/comparar", label: "Añadir jugador a la comparación" },
  { name: "mercado", path: "/mercado?vista=tabla", label: "Filtrar por jugador o equipo" },
];

async function open(page: Page, label: string) {
  await page.getByRole("button", { name: label }).tap();
  const sheet = page.getByRole("dialog", { name: label });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole("combobox")).toBeFocused();
  return sheet;
}

/** Arrastra el dedo de verdad: `mouse` no genera gestos de desplazamiento. */
async function swipeUp(page: Page, x: number, y: number, distance: number) {
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", at?: number) =>
    cdp.send("Input.dispatchTouchEvent", { type, touchPoints: at === undefined ? [] : [{ x, y: at }] });
  await touch("touchStart", y);
  for (let step = 1; step <= 10; step += 1) {
    await touch("touchMove", y - (distance * step) / 10);
    await page.waitForTimeout(16);
  }
  await touch("touchEnd");
}

for (const { name, path, label } of SEARCHES) {
  test(`${name}: el campo queda arriba y los resultados caben sobre el teclado`, async ({ page }) => {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    const sheet = await open(page, label);
    await page.setViewportSize({ width: SCREEN.width, height: SCREEN.height - KEYBOARD });
    const before = await page.evaluate(() => ({ y: window.scrollY, height: document.body.offsetHeight }));
    await sheet.getByRole("combobox").fill("real");

    const rows = sheet.getByRole("option");
    await expect(rows.nth(2)).toBeInViewport({ ratio: 1 });
    const field = await sheet.getByRole("combobox").boundingBox();
    expect(field?.y, "el campo, arriba del todo").toBeLessThan(40);
    const after = await page.evaluate(() => ({ y: window.scrollY, height: document.body.offsetHeight }));
    if (name !== "mercado") expect(after.height, "la página de detrás no cambia de alto").toBe(before.height);
    expect(after.y, "ni se mueve").toBe(before.y);

    for (const box of await rows.evaluateAll((list) => list.map((row) => row.getBoundingClientRect().height))) {
      expect(box).toBeGreaterThanOrEqual(44);
    }

    await sheet.getByRole("button", { name: /^(Cerrar|Listo)$/ }).tap();
    await expect(sheet).toBeHidden();
    await expect(page.getByRole("button", { name: label })).toBeFocused();
  });
}

test("mi equipo: deslizar por la lista no ficha a nadie; tocar sí, y se sigue buscando", async ({ page }) => {
  await page.goto("/mi-equipo");
  const sheet = await open(page, "Buscar a quién fichar");
  await page.setViewportSize({ width: SCREEN.width, height: SCREEN.height - KEYBOARD });
  await sheet.getByRole("combobox").fill("real");
  const list = sheet.locator(".sb-scroll");
  await expect(sheet.getByRole("option").first()).toBeVisible();

  await swipeUp(page, 195, 380, 160);
  await expect.poll(() => list.evaluate((node) => node.scrollTop)).toBeGreaterThan(50);
  const signed = () => page.evaluate(() => JSON.parse(localStorage.getItem("efa-squad") ?? '{"ids":[]}').ids.length);
  expect(await signed()).toBe(0);

  await list.evaluate((node) => node.scrollTo({ top: 0, behavior: "instant" }));
  await sheet.getByRole("option").first().tap();
  await expect.poll(signed).toBe(1);
  await expect(sheet.getByText(/fichado · 9 plazas y/)).toBeVisible();
  await expect(sheet.getByRole("combobox")).toBeFocused();
  await expect(sheet.getByRole("combobox")).toHaveValue("");
});

test("mi equipo: al fichar al último se cierra la hoja y se ve la cancha", async ({ page }) => {
  await page.goto("/mi-equipo");
  await page.getByRole("button", { name: /^Montar el mejor equipo/ }).tap();
  await expect(page.locator(".cancha .tok:not(.is-empty)")).toHaveCount(11);
  await page.evaluate(() => {
    const squad = JSON.parse(localStorage.getItem("efa-squad") ?? "{}");
    localStorage.setItem("efa-squad", JSON.stringify({ ...squad, coach: null }));
  });
  await page.reload();
  const sheet = await open(page, "Buscar a quién fichar");
  await sheet.getByRole("button", { name: /^Entrenador/ }).tap();
  await sheet.getByRole("option").first().tap();
  await expect(sheet).toBeHidden();
  await expect(page.getByText("Equipo completo")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Quinteto" })).toBeInViewport();
});

test("al cerrar la hoja la página queda donde estaba, aunque Safari la mueva al guardar el teclado", async ({ page }) => {
  await page.goto("/equipos");
  await page.evaluate(() => window.scrollTo({ top: 300, behavior: "instant" }));
  const sheet = await open(page, "Buscar jugador o equipo");
  const y = await page.evaluate(() => Math.round(window.scrollY));
  await sheet.getByRole("combobox").fill("real");
  await sheet.getByRole("button", { name: "Cerrar" }).tap();
  await expect(sheet).toBeHidden();
  // Lo que hace el iPhone: 40 px de más mientras baja el teclado.
  await page.evaluate(() => window.scrollBy({ top: 40, behavior: "instant" }));
  await expect.poll(() => page.evaluate(() => Math.round(window.scrollY))).toBe(y);
  // Y después se puede bajar con normalidad.
  await page.waitForTimeout(1100);
  await page.evaluate(() => window.scrollBy({ top: 200, behavior: "instant" }));
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => Math.round(window.scrollY))).toBe(y + 200);
});

test("la hoja se cierra con Escape a la primera, aunque haya texto", async ({ page }) => {
  await page.goto("/equipos");
  const sheet = await open(page, "Buscar jugador o equipo");
  await sheet.getByRole("combobox").fill("real");
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  await expect(page.getByRole("button", { name: "Buscar jugador o equipo", exact: true })).toBeFocused();
});

test("cabecera: tocar un resultado lleva a su ficha", async ({ page }) => {
  await page.goto("/mercado");
  const sheet = await open(page, "Buscar jugador o equipo");
  await sheet.getByRole("combobox").fill("olympiacos");
  await sheet.getByRole("option").first().tap();
  await page.waitForURL(/\/equipos\/OLY$/);
});

test("comparar: tocar un resultado lo añade", async ({ page }) => {
  await page.goto("/comparar");
  const sheet = await open(page, "Añadir jugador a la comparación");
  await sheet.getByRole("combobox").fill("real madrid");
  await sheet.getByRole("option").first().tap();
  await expect(sheet).toBeHidden();
  await expect(page).toHaveURL(/ids=\d+/);
});

test("mercado: «ver en la lista» deja el filtro puesto", async ({ page }) => {
  await page.goto("/mercado?vista=tabla");
  const sheet = await open(page, "Filtrar por jugador o equipo");
  await sheet.getByRole("combobox").fill("baskonia");
  await sheet.getByRole("button", { name: /^Ver los \d+ en la lista$/ }).tap();
  await expect(sheet).toBeHidden();
  await expect(page).toHaveURL(/q=baskonia/);
  await expect(page.getByRole("button", { name: "Filtrar por jugador o equipo: baskonia" })).toBeVisible();
});
