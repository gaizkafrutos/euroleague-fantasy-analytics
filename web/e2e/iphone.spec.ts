import { expect, test, type Page } from "@playwright/test";

/** Lo que solo falla en el iPhone, con el motor de Safari (WebKit).
 *
 *  El teclado se imita como lo hace el iPhone: la página no encoge, solo lo
 *  cuenta `visualViewport`. Lo que aquí no se ve: el teclado de verdad, las
 *  barras de Safari y el modo de ahorro de batería. */
const KEYBOARD = 336;

const SEARCHES = [
  { name: "cabecera", path: "/equipos", label: "Buscar jugador o equipo" },
  { name: "mi equipo", path: "/mi-equipo", label: "Buscar a quién fichar" },
  { name: "comparar", path: "/comparar", label: "Añadir jugador a la comparación" },
  { name: "mercado", path: "/mercado?vista=tabla", label: "Filtrar por jugador o equipo" },
];

async function fakeKeyboard(page: Page) {
  await page.addInitScript((taken) => {
    const viewport = new EventTarget();
    let open = false;
    Object.defineProperties(viewport, {
      height: { get: () => window.innerHeight - (open ? taken : 0) },
      width: { get: () => window.innerWidth },
      offsetTop: { get: () => 0 },
      offsetLeft: { get: () => 0 },
      scale: { get: () => 1 },
    });
    Object.defineProperty(window, "visualViewport", { get: () => viewport });
    document.addEventListener("focusin", (event) => {
      open = event.target instanceof HTMLInputElement;
      viewport.dispatchEvent(new Event("resize"));
    });
  }, KEYBOARD);
}

for (const { name, path, label } of SEARCHES) {
  test(`${name}: nada hasta escribir; con resultados, ni rastro de la página`, async ({ page }) => {
    await fakeKeyboard(page);
    await page.goto(path);
    await page.getByRole("button", { name: label }).tap();
    const sheet = page.getByRole("dialog", { name: label });
    await expect(sheet.getByRole("combobox")).toBeFocused();

    await expect(sheet.getByRole("option")).toHaveCount(0);
    await expect(sheet).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await expect(page.locator("main")).toBeVisible();

    await sheet.getByRole("combobox").fill("real");
    await expect(sheet.getByRole("option").nth(2)).toBeVisible();
    const at = await sheet.evaluate(async (node) => {
      // La lista entra subiendo 10 px: se mide donde se queda.
      await Promise.all(node.querySelector(".sb-scroll")!.getAnimations().map((move) => move.finished));
      const box = node.getBoundingClientRect();
      const list = node.querySelector(".sb-scroll")!.getBoundingClientRect();
      return { top: box.top, bottom: box.bottom, list: list.bottom, screen: window.innerHeight };
    });
    expect(at.top).toBe(0);
    expect(at.bottom, "la hoja llega al final de la pantalla").toBeGreaterThanOrEqual(at.screen);
    expect(at.list, "la lista acaba donde empieza el teclado").toBeLessThanOrEqual(at.screen - KEYBOARD + 1);
    await expect(page.locator("main")).toBeHidden();

    await sheet.getByRole("combobox").fill("");
    await expect(page.locator("main")).toBeVisible();
    await page.touchscreen.tap(200, 380);
    await expect(sheet).toBeHidden();
  });
}

test("portada: el vídeo carga y se mueve", async ({ page }) => {
  await page.goto("/");
  const clip = page.locator("video.stage-video");
  await expect.poll(() => clip.evaluate((node: HTMLVideoElement) => node.readyState >= 2 && node.currentTime > 0)).toBe(true);
});

test("al cambiar de página, la nueva tapa a la vieja: nunca se leen dos textos a la vez", async ({ page }) => {
  await page.goto("/mercado");
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => document.documentElement.style.setProperty("--pasa", "4s"));
  await page.locator('.tabbar-item[href="/mi-equipo"]').tap();
  await expect(page.locator(".pagina.entra")).toBeAttached();
  await page.waitForTimeout(500);

  const seen = await page.evaluate(() => {
    const sheet = document.querySelector<HTMLElement>(".pagina.entra")!;
    const edge = sheet.getBoundingClientRect().left;
    const owner = (x: number) =>
      [150, 300, 450].map((y) => {
        // La vieja es inerte y no sale en elementFromPoint: fuera de la hoja no hay nada suyo.
        return Boolean(document.elementFromPoint(x, y)?.closest(".pagina.entra"));
      });
    return {
      edge,
      background: getComputedStyle(sheet).backgroundColor,
      over: Number(getComputedStyle(sheet).zIndex) > Number(getComputedStyle(document.querySelector(".pagina-vieja")!).zIndex),
      inside: edge < window.innerWidth - 12 ? owner(window.innerWidth - 6) : [true],
      title: sheet.querySelector("h1")!.getBoundingClientRect().left >= edge,
    };
  });
  expect(seen.edge, "la hoja está a medio camino").toBeGreaterThan(0);
  expect(seen.background, "y es opaca").toMatch(/^rgb\(/);
  expect(seen.over).toBe(true);
  expect(seen.inside.every(Boolean)).toBe(true);
  expect(seen.title, "el texto va con su hoja").toBe(true);

  await expect(page.locator(".pagina-vieja")).toHaveCount(0);
  await expect(page.locator(".pagina")).toHaveCount(1);
});

test("volver atrás conserva el filtro y el sitio", async ({ page }) => {
  await page.goto("/mercado?vista=tabla&pos=C");
  await page.waitForLoadState("networkidle");
  // Hasta que la lista no está filtrada, su alto cambia y mueve el sitio.
  await expect(page.getByRole("button", { name: "Pívots" }).first()).toHaveAttribute("aria-pressed", "true");
  await page.evaluate(() => window.scrollTo({ top: 1500, behavior: "instant" }));
  await page.locator('main a[href^="/jugador/"]:visible').last().evaluate((node: HTMLElement) => node.click());
  await page.waitForURL(/jugador/);
  await page.goBack();
  await page.waitForURL(/pos=C/);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(1400);
});

test("el logo se guarda para siempre y se pinta también en la segunda página", async ({ page }) => {
  const logos: string[] = [];
  page.on("response", (response) => {
    if (/mark-(ring|bars)/.test(response.url())) logos.push(response.headers()["cache-control"] ?? "");
  });
  // Desde `public/` Safari lo revalidaba en cada página y dejaba el hueco vacío.
  await page.goto("/mi-equipo");
  await expect.poll(() => logos.length).toBeGreaterThanOrEqual(2);
  for (const cache of logos) expect(cache).toContain("immutable");

  await page.goto("/mercado");
  const mark = page.locator(".masthead .wordmark-mark");
  const colors = async () => {
    const shot = (await mark.screenshot()).toString("base64");
    return page.evaluate(async (data) => {
      const image = new Image();
      image.src = `data:image/png;base64,${data}`;
      await image.decode();
      const canvas = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height });
      const context = canvas.getContext("2d")!;
      context.drawImage(image, 0, 0);
      return new Set(new Uint32Array(context.getImageData(0, 0, image.width, image.height).data.buffer)).size;
    }, shot);
  };
  await expect.poll(colors).toBeGreaterThan(5);
});
