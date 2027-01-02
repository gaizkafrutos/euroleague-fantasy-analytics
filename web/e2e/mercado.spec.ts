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

/** El vecino que más se mete en la pantalla: positivo, lo que le falta para asomar. */
const clearance = (page: Page) =>
  page.locator(".mk-rail").evaluate((rail) => {
    const box = rail.getBoundingClientRect();
    const others = [...rail.querySelectorAll(".mk-player:not(.is-on) img")].map((photo) => photo.getBoundingClientRect());
    return Math.min(...others.map((photo) => Math.max(box.left - photo.right, photo.left - box.right)));
  });

for (const [width, height] of [[375, 547], [393, 852], [402, 874], [430, 932], [440, 956]]) {
  test(`mercado: a ${width}×${height} no asoma el siguiente`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/mercado");
    await page.locator(".mk-strip button").nth(1).click();
    await expect.poll(() => clearance(page)).toBeGreaterThan(0);
  });
}

test("mercado: si el navegador deja la baraja a medias, se termina de colocar", async ({ page }) => {
  await page.goto("/mercado");
  // Como la deja Safari al pasar deprisa: parada entre dos, sin dedo encima.
  const off = () =>
    page.locator(".mk-player.is-on").evaluate((node) => {
      const box = node.getBoundingClientRect();
      return Math.abs(box.left + box.width / 2 - window.innerWidth / 2);
    });
  const touch = (kind: string, fingers: number) =>
    page.locator(".mk-rail").evaluate(
      (rail, [name, length]) => {
        const event = new Event(name as string);
        Object.defineProperty(event, "touches", { value: { length } });
        rail.dispatchEvent(event);
      },
      [kind, fingers] as const,
    );
  await touch("touchstart", 1);
  await page.locator(".mk-rail").evaluate((rail: HTMLElement) => {
    rail.style.scrollSnapType = "none";
    rail.scrollTo({ left: rail.clientWidth * 2.6, behavior: "instant" });
  });
  await page.waitForTimeout(400);
  expect(await off(), "con el dedo encima no se mueve sola").toBeGreaterThan(20);
  await touch("touchend", 0);
  await expect.poll(off).toBeLessThan(2);
});

test("mercado: la foto mide lo mismo con todos, también con nombres largos", async ({ page }) => {
  // Si cambia de alto a mitad del gesto, Safari en el iPhone deja la baraja a medias.
  await page.setViewportSize({ width: 375, height: 547 });
  await page.goto("/mercado");
  const heights = await page.locator(".mk-rail").evaluate(async (rail) => {
    const [first, second] = rail.children;
    const step = second.getBoundingClientRect().left - first.getBoundingClientRect().left;
    const seen = new Set<number>();
    const names = new Set<string>();
    for (let k = 0; k < 40; k++) {
      rail.scrollTo({ left: step * k, behavior: "instant" });
      for (let f = 0; f < 3; f++) await new Promise(requestAnimationFrame);
      seen.add(Math.round(rail.getBoundingClientRect().height));
      names.add(document.querySelector<HTMLElement>(".mk-who a")!.innerText);
    }
    return { seen: [...seen], names: names.size };
  });
  expect(heights.names).toBeGreaterThan(20);
  expect(heights.seen).toHaveLength(1);
});

test("mercado: pulsar la flecha varias veces seguidas avanza otras tantas", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/mercado");
  const on = () => page.evaluate(() => [...document.querySelectorAll(".mk-rail > *")].findIndex((card) => card.classList.contains("is-on")));
  await expect.poll(on).toBe(0);
  const next = page.getByRole("button", { name: "Jugador siguiente" });
  for (let k = 0; k < 5; k++) await next.click();
  await expect.poll(on).toBe(5);
});

test("un enlace a otra vista no enseña antes la baraja ni su color", async ({ page }) => {
  await page.addInitScript(() => {
    const seen = new Set<string>();
    Object.assign(window, { __seen: seen });
    const look = () => {
      const head = document.querySelector(".masthead");
      const stage = document.querySelector(".mk-stage");
      if (head) seen.add(getComputedStyle(head).backgroundColor);
      if (stage && getComputedStyle(stage).visibility === "visible") seen.add("baraja");
      requestAnimationFrame(look);
    };
    look();
  });
  for (const query of ["vista=cromos", "vista=tabla", "vista=grafico", "club=RED"]) {
    await page.goto(`/mercado?${query}`);
    await expect(page.locator(".mk-stage")).toHaveCount(0);
    await page.waitForTimeout(400);
    const seen = await page.evaluate(() => [...(window as unknown as { __seen: Set<string> }).__seen]);
    expect(seen, query).toEqual(["rgb(255, 255, 255)"]);
  }
  // Y de vuelta a la baraja, se ve.
  await page.getByRole("button", { name: "Uno a uno" }).click();
  await expect(page.locator(".mk-stage")).toBeVisible();
});

test("la franja de la hora lleva el color de la cabecera en cada página", async ({ page }) => {
  const bar = () => page.evaluate(() => document.querySelector('meta[name="theme-color"]')?.getAttribute("content"));
  const head = () => page.locator(".masthead").evaluate((node) => getComputedStyle(node).backgroundColor);
  // Un punto menos en cada canal: Header.tsx dice por qué.
  const less = (color: string) => color.replace(/\d+/g, (part) => String(Math.max(0, Number(part) - 1)));
  const same = async () => {
    await expect.poll(async () => (await bar()) === less(await head())).toBe(true);
    return (await bar())!;
  };
  await page.goto("/mercado");
  const first = await same();
  expect(first).not.toBe("rgb(254, 254, 254)");
  const other = page.locator(".mk-strip button").nth(1);
  await other.click();
  await expect.poll(async () => less(await head())).not.toBe(first);
  await page.waitForTimeout(600);
  await same();
  await page.getByRole("button", { name: /^Todos/ }).click();
  await expect.poll(bar).toBe("rgb(254, 254, 254)");
  await page.goto("/mercado");
  await page.locator(".tabbar").getByRole("link", { name: "Comparar" }).click();
  await expect.poll(bar).toBe("rgb(254, 254, 254)");
  await page.locator(".tabbar").getByRole("link", { name: "Mercado" }).click();
  await expect.poll(bar).toBe(first);
  await page.locator(".mk-who a").click();
  await page.waitForURL(/\/jugador\//);
  await page.waitForTimeout(600);
  expect(await same()).toBe(first);
  await page.locator(".wordmark").click();
  // La portada en el móvil es oscura, por el vídeo.
  await expect.poll(bar).toBe("rgb(9, 24, 55)");
});
