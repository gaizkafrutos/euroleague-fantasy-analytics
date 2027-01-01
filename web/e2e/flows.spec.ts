import { expect, test, type Locator } from "@playwright/test";

/** "99,8" o "1.234,5" → número. */
function parseEs(text: string) {
  return Number(text.replace(/\./g, "").replace(",", ".").replace(/[^\d.-]/g, ""));
}

/** La cifra principal de una de las tarjetas de la consola (`<dt>` + `<dd>`). */
function figure(root: Locator, label: string) {
  return root
    .locator("dl.cancha-figures > div")
    .filter({ has: root.page().locator("dt", { hasText: label }) })
    .locator("dd")
    .first();
}

/** "Gastado" se lee "99,8/100": lo gastado y el presupuesto. */
async function spending(root: Locator) {
  const [spent, budget] = (await figure(root, "Gastado").innerText()).split("/");
  return { spent: parseEs(spent), budget: parseEs(budget) };
}

test("mi equipo: montar el mejor equipo y vaciar", async ({ page }) => {
  await page.goto("/mi-equipo");
  const consola = page.locator(".cancha");
  const fichas = consola.locator(".tok:not(.is-empty)");

  await page.getByRole("button", { name: /^Montar el mejor equipo/ }).click();
  await expect(fichas).toHaveCount(11);

  const { spent, budget } = await spending(consola);
  expect(spent).toBeGreaterThan(0);
  expect(spent).toBeLessThanOrEqual(budget);

  await expect(page.getByRole("heading", { name: "Horquilla de la jornada" })).toBeVisible();
  expect(parseEs(await consola.locator(".once-score .sr-only").innerText())).toBeGreaterThan(0);

  await page.getByRole("button", { name: "Vaciar" }).click();
  await expect(fichas).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Horquilla de la jornada" })).toHaveCount(0);
  // Sin nadie no se enseñan ceros: ni cifras ni gasto, solo cómo empezar.
  await expect(consola.locator("dl.cancha-figures")).toHaveCount(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("efa-squad") ?? "null"))).toMatchObject({ ids: [], coach: null });
  await expect(page.getByRole("heading", { name: "Monta tu equipo" })).toBeVisible();
});

test("mercado: de la tabla a la nube y vuelta", async ({ page }) => {
  await page.goto("/mercado?vista=tabla");
  const tabla = page.getByRole("button", { name: "Tabla", exact: true });
  const nube = page.getByRole("button", { name: "Nube", exact: true });
  const region = page.getByRole("region", { name: "Tabla del mercado" });
  const grafico = page.getByText("Precio contra rendimiento esperado");

  await expect(tabla).toHaveAttribute("aria-pressed", "true");
  await expect(region).toBeVisible();

  await nube.click();
  await expect(nube).toHaveAttribute("aria-pressed", "true");
  await expect(grafico).toBeVisible();
  await expect(region).toHaveCount(0);
  await expect(page).toHaveURL(/vista=grafico/);

  await tabla.click();
  await expect(tabla).toHaveAttribute("aria-pressed", "true");
  await expect(region).toBeVisible();
  await expect(grafico).toHaveCount(0);
});

/* Con la plantilla vacía no aparece "En caja", y en un iPhone de 390 px ese
   campo llegó a ensanchar la página 31 px: se podía arrastrar de lado y se
   quedaba descuadrada. Se mira con la plantilla llena en los anchos de móvil
   más comunes. */
for (const width of [375, 390, 430]) {
  test(`mi equipo con la plantilla llena no se sale de ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/mi-equipo");
    await page.getByRole("button", { name: /^Montar el mejor equipo/ }).click();
    await expect(page.locator(".cancha .tok:not(.is-empty)")).toHaveCount(11);
    const overflow = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      client: document.documentElement.clientWidth,
    }));
    expect(overflow.scroll, "scroll horizontal").toBeLessThanOrEqual(overflow.client);
  });
}

test("equipo: probabilidad de ganar el próximo partido", async ({ page }) => {
  await page.goto("/equipos");
  await page.locator("a.eq-row").first().click();
  await page.waitForURL(/\/equipos\/[A-Z]+$/);
  const card = page.locator(".scene");
  await expect(card).toBeVisible();
  const [win, lose] = (await card.locator(".scene-prob").allInnerTexts()).map(parseEs);
  expect(win + lose).toBe(100);
});

test("móvil: las listas del mercado y las vistas de Mi equipo cambian al tocar", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/mercado");
  const stage = page.getByRole("region", { name: /^Para la jornada/ });
  await expect(stage.getByText("sobre lo normal")).toBeVisible();
  await page.getByRole("button", { name: "Entrenador", exact: true }).click();
  await expect(stage.getByText("de ganar")).toBeVisible();
  await expect(stage.getByText("sobre lo normal")).toHaveCount(0);

  await page.goto("/mi-equipo");
  await page.getByRole("button", { name: /^Montar el mejor equipo/ }).click();
  await expect(page.getByRole("heading", { name: "Quinteto" })).toBeVisible();
  await page.getByRole("button", { name: "Cambios", exact: true }).click();
  await expect(page.getByRole("heading", { name: /^Plan de cambios/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Quinteto" })).toBeHidden();
});

test("portada: el vídeo arranca solo, se puede parar y el final lleva a montar el equipo", async ({ page }) => {
  await page.goto("/");
  const clip = page.locator("video.stage-video");
  await expect.poll(() => clip.evaluate((node: HTMLVideoElement) => !node.paused && node.currentTime > 0)).toBe(true);
  await page.getByRole("button", { name: "Pausar el vídeo de fondo" }).click();
  await expect(page.getByRole("button", { name: "Reproducir el vídeo de fondo" })).toBeVisible();
  expect(await clip.evaluate((node: HTMLVideoElement) => node.paused)).toBe(true);

  for (const width of [375, 390, 430, 768, 1280]) {
    await page.setViewportSize({ width, height: 700 });
    const cut = await page.locator(".is-epic p span").evaluateAll((lines) => {
      const range = document.createRange();
      return lines.filter((line) => {
        range.selectNodeContents(line);
        return range.getBoundingClientRect().right > window.innerWidth - 12;
      }).length;
    });
    expect(cut, `frases cortadas a ${width} px`).toBe(0);
  }

  await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: "instant" }));
  await page.locator(".is-last").getByRole("link", { name: "Montar mi equipo" }).click();
  await page.waitForURL(/\/mi-equipo$/);
});

test.describe("con movimiento reducido", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });
  test("portada: no se descarga el vídeo y las frases se leen", async ({ page }) => {
    const videos: string[] = [];
    page.on("request", (request) => {
      if (/\.(webm|mp4)$/.test(request.url())) videos.push(request.url());
    });
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await expect(page.getByText("Conviértete")).toBeVisible();
    expect(videos).toEqual([]);
  });
});
