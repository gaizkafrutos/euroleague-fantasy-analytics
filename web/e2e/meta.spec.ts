import { expect, test } from "@playwright/test";

import players from "../src/data/players.json";

const player = players.find((row) => !row.isCoach && row.price)?.id ?? players[0].id;
const coach = players.find((row) => row.isCoach)?.id ?? player;

const PAGES = [
  "/",
  "/mercado",
  "/mi-equipo",
  "/equipos",
  "/equipos/RED",
  `/jugador/${player}`,
  `/jugador/${coach}`,
  "/comparar",
  "/metodologia",
  "/acierta",
];

test("cada página tiene título, descripción y tarjeta propios, y se señala a sí misma", async ({ page }) => {
  const titles = new Set<string>();
  for (const path of PAGES) {
    await page.goto(`${path}?utm_source=prueba`);
    const content = (selector: string) => page.locator(selector).first().getAttribute("content");
    const title = await page.title();
    titles.add(title);
    expect(await content('meta[property="og:title"]'), `${path}: tarjeta`).toBe(title);
    expect((await content('meta[name="description"]'))?.length, `${path}: descripción`).toBeGreaterThan(50);
    expect(await content('meta[property="og:image"]'), `${path}: imagen`).toMatch(/\/opengraph-image/);
    const canonical = await page.locator('link[rel="canonical"]').getAttribute("href");
    expect(new URL(canonical ?? "").pathname, `${path}: canónica`).toBe(path);
    expect(canonical).not.toContain("utm_source");
    // La barra del navegador va con la cabecera; donde es transparente, con el fondo.
    const top = await page.evaluate(() => {
      const color = (selector: string) => getComputedStyle(document.querySelector(selector)!).backgroundColor;
      return color(".masthead") === "rgba(0, 0, 0, 0)" ? color("body") : color(".masthead");
    });
    // Un punto menos en cada canal: Header.tsx dice por qué.
    const bar = top.replace(/\d+/g, (part) => String(Math.max(0, Number(part) - 1)));
    await expect.poll(() => content('meta[name="theme-color"]'), `${path}: barra`).toBe(bar);
  }
  expect(titles.size, "títulos repetidos").toBe(PAGES.length);
});

test("el manifiesto y el favicon sirven imágenes del tamaño que dicen", async ({ page, request }) => {
  const manifest = await (await request.get("/manifest.webmanifest")).json();
  const png = manifest.icons.filter((icon: { type: string }) => icon.type === "image/png");
  expect(png.map((icon: { sizes: string }) => icon.sizes)).toEqual(["192x192", "512x512", "512x512"]);
  expect(png.some((icon: { purpose: string }) => icon.purpose === "maskable")).toBe(true);
  await page.goto("/metodologia");
  // El de la pantalla de inicio del iPhone, que Safari busca en el HTML.
  const apple = await page.locator('link[rel="apple-touch-icon"]').getAttribute("href");
  for (const { src, sizes } of [...png, { src: "/favicon.ico", sizes: "48x48" }, { src: apple!, sizes: "180x180" }]) {
    const real = await page.evaluate(async (url) => {
      const image = new Image();
      image.src = url;
      await image.decode();
      return `${image.naturalWidth}x${image.naturalHeight}`;
    }, src);
    expect(real, src).toBe(sizes);
  }
});

test("los enlaces internos no recargan la web entera", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/mercado?vista=tabla");
  await page.evaluate(() => Object.assign(window, { mismaCarga: true }));
  await page.locator("a.market-row").first().click();
  await page.waitForURL(/\/jugador\/\d+$/);
  await page.locator("footer").getByRole("link", { name: "¿Acierta HoopIQ?" }).click();
  await page.waitForURL(/\/acierta$/);
  expect(await page.evaluate(() => "mismaCarga" in window)).toBe(true);
});
