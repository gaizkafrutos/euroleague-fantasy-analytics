/** Ficha de jugador: burbujas, fichar y paso al duelo. */
import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

/** El que más cuesta del mercado: juega, tiene medias y tiene foto. */
async function open(page: import("@playwright/test").Page) {
  await page.goto("/mercado?vista=tabla&orden=price");
  const href = await page.locator('main a[href^="/jugador/"]').first().getAttribute("href");
  await page.goto(href ?? "/");
  await expect(page.locator(".bubble").first()).toBeVisible();
}

test("tocar una burbuja la explica con palabras", async ({ page }) => {
  await open(page);
  const bubble = page.locator(".bubble").nth(1);
  const said = await bubble.getAttribute("aria-label");
  await bubble.tap();
  await expect(page.locator(".orbit-foot p")).toHaveText(said ?? "");
  await expect(bubble).toHaveAttribute("aria-pressed", "true");
});

test("el movimiento se para con el botón y se recuerda", async ({ page }) => {
  await open(page);
  const moving = () =>
    page.locator(".orbit").evaluate((node) => node.getAnimations({ subtree: true }).filter((item) => item.playState === "running").length);
  expect(await moving()).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Parar las burbujas" }).tap();
  await expect.poll(moving).toBe(0);
  await page.reload();
  await expect(page.getByRole("button", { name: "Mover las burbujas" })).toBeVisible();
});

test("fuera de la pantalla no se mueve nada", async ({ page }) => {
  await open(page);
  await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: "instant" }));
  await expect
    .poll(() => page.locator(".orbit").evaluate((node) => node.getAnimations({ subtree: true }).filter((item) => item.playState === "running").length))
    .toBe(0);
});

test("con movimiento reducido, las burbujas están quietas desde el principio", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  expect(await page.locator(".orbit").evaluate((node) => node.getAnimations({ subtree: true }).length)).toBe(0);
  await expect(page.locator(".orbit-stop")).toBeHidden();
});

test("se ficha arriba y el rival sugerido abre el duelo entre los dos", async ({ page }) => {
  await open(page);
  const id = page.url().split("/").pop();
  await page.locator(".ficha-call .add-squad").tap();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("efa-squad") ?? "{}").ids)).toContain(Number(id));
  await page.locator(".versus").tap();
  await expect(page).toHaveURL(new RegExp(`/comparar\\?ids=${id},\\d+$`));
  await expect(page.locator(".duel-rounds li").first()).toBeVisible();
});

test("con las barras de Safari puestas, las burbujas no tapan la frase y fichar no ensancha la página", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  // Apellido corto: es el que sale más grande y deja menos sitio.
  await page.goto("/jugador/3805");
  const gap = await page.evaluate(() => {
    const lowest = Math.max(...[...document.querySelectorAll(".bubble")].map((bubble) => bubble.getBoundingClientRect().bottom));
    return document.querySelector(".orbit-foot")!.getBoundingClientRect().top - lowest;
  });
  expect(gap).toBeGreaterThanOrEqual(0);

  await page.locator(".ficha-call .add-squad").click();
  await expect(page.locator(".ficha-call .add-squad.is-in")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
});

test("la cascada de la proyección acaba en la cifra de arriba", async ({ page }) => {
  await open(page);
  const shown = await page.locator(".ficha-call dd").first().innerText();
  await page.getByText("Cómo sale su proyección").tap();
  await expect(page.locator(".cascade li").last().locator("b")).toHaveText(shown);
  const parts = (await page.locator(".cascade li b").allInnerTexts()).map((text) => Number(text.replace("−", "-").replace(",", ".")));
  const total = parts.pop() ?? 0;
  // Cada paso va redondeado a la décima.
  expect(Math.abs(parts.reduce((sum, part) => sum + part, 0) - total)).toBeLessThan(0.3);
});
