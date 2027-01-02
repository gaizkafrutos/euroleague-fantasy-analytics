/** Mide peso y rapidez de las seis páginas de referencia, como en un móvil.
 *
 *  Uso (con el build hecho):
 *    npx next start -p 3100 -H 127.0.0.1
 *    node scripts/medir.mjs [--base http://127.0.0.1:3100] [--json fichero] [--fotos carpeta]
 *
 *  Peso: HTML comprimido y JS + CSS comprimidos que pide el HTML de la página
 *  (`inicial`) y todo lo que acaba cargando sin tocar nada (`total`), sin
 *  imágenes, fuentes ni vídeo.
 *  Rapidez: Chromium a 390 px con la CPU cuatro veces más lenta y una red de
 *  1,6 Mb/s y 150 ms, los valores de Lighthouse para móvil. Mediana de varias
 *  cargas. El INP es el de unos toques simulados: sirve para comparar antes y
 *  después, no es el que mide Google con usuarios reales.
 */
import { chromium } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

const arg = (name, fallback) => {
  const at = process.argv.indexOf(`--${name}`);
  return at === -1 ? fallback : process.argv[at + 1];
};

const BASE = arg("base", "http://127.0.0.1:3100");
const RUNS = Number(arg("veces", "3"));
const SHOTS = arg("fotos", null);
const OUT = arg("json", null);

/** Página y lo que se toca para medir el INP (lo que exista de la lista). */
const PAGES = [
  { path: "/", taps: [] },
  { path: "/mercado", taps: [".mk-strip button:nth-child(2)", ".mk-tabs button:nth-child(2)", ".mk-all", ".mk-tabs button:nth-child(4)"] },
  { path: "/mi-equipo", taps: ["button:has-text('Montar el mejor equipo')", ".court .tok", "button:has-text('Mover')", ".once-row .tok"] },
  { path: "/comparar?ids=3766,3805", taps: [".duel-go .add-squad", ".duel-rivals li:nth-child(2) button", ".duel-who button"] },
  { path: "/equipos/RED", taps: [".coach .add-squad", ".profile-all summary"] },
  { path: "/jugador/3770", taps: [".bubble", ".profile-fold summary"] },
];

const median = (list) => {
  const sorted = [...list].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
};
const kb = (bytes) => Math.round(bytes / 1024);

async function weight(path) {
  const html = await (await fetch(BASE + path)).text();
  const urls = new Set();
  for (const match of html.matchAll(/<script[^>]+src="([^"]+)"/g)) {
    // Los `noModule` son para navegadores sin módulos: ninguno actual los baja.
    if (!/nomodule/i.test(match[0])) urls.add(match[1]);
  }
  for (const match of html.matchAll(/<link[^>]+rel="stylesheet"[^>]+href="([^"]+)"/g)) urls.add(match[1]);
  let assets = 0;
  for (const url of urls) {
    if (!url.startsWith("/")) continue;
    assets += gzipSync(Buffer.from(await (await fetch(BASE + url)).arrayBuffer())).length;
  }
  return { html: gzipSync(html).length, assets };
}

async function speed(browser, { path, taps }) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 150,
    downloadThroughput: (1.6 * 1024 * 1024) / 8,
    uploadThroughput: (750 * 1024) / 8,
  });
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  let total = 0;
  const kinds = new Map();
  cdp.on("Network.responseReceived", (event) => kinds.set(event.requestId, event.type));
  cdp.on("Network.loadingFinished", (event) => {
    const kind = kinds.get(event.requestId);
    if (kind === "Script" || kind === "Stylesheet" || kind === "Fetch") total += event.encodedDataLength;
  });
  await page.addInitScript(() => {
    window.__m = { lcp: 0, cls: 0, inp: 0, what: "" };
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        window.__m.lcp = entry.startTime;
        window.__m.what = entry.element
          ? `${entry.element.tagName.toLowerCase()}.${String(entry.element.className).split(" ")[0]}`
          : "";
      }
    }).observe({ type: "largest-contentful-paint", buffered: true });
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) if (!entry.hadRecentInput) window.__m.cls += entry.value;
    }).observe({ type: "layout-shift", buffered: true });
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        if (entry.interactionId) window.__m.inp = Math.max(window.__m.inp, entry.duration);
      }
    }).observe({ type: "event", durationThreshold: 16, buffered: true });
  });
  await page.goto(BASE + path, { waitUntil: "load" });
  await page.waitForTimeout(2500);
  const before = await page.evaluate(() => ({ ...window.__m }));
  for (const selector of taps) {
    const target = page.locator(selector).first();
    if (await target.isVisible().catch(() => false)) {
      await target.tap({ timeout: 3000 }).catch(() => {});
      await page.waitForTimeout(700);
    }
  }
  const after = await page.evaluate(() => ({ ...window.__m }));
  await context.close();
  return { lcp: before.lcp, cls: before.cls, inp: after.inp, what: before.what, total };
}

const browser = await chromium.launch();
const report = {};
for (const page of PAGES) {
  const size = await weight(page.path);
  const runs = [];
  for (let run = 0; run < RUNS; run += 1) runs.push(await speed(browser, page));
  report[page.path] = {
    htmlKB: kb(size.html),
    jsCssKB: kb(size.assets),
    totalKB: kb(median(runs.map((run) => run.total))),
    lcpMs: Math.round(median(runs.map((run) => run.lcp))),
    lcpElemento: runs[0].what,
    cls: Number(median(runs.map((run) => run.cls)).toFixed(3)),
    inpMs: Math.round(median(runs.map((run) => run.inp))),
  };
}
console.table(report);
if (OUT) writeFileSync(OUT, `${JSON.stringify(report, null, 2)}\n`);

if (SHOTS) {
  mkdirSync(SHOTS, { recursive: true });
  for (const [width, height] of [
    [390, 844],
    [1280, 800],
  ]) {
    const context = await browser.newContext({ viewport: { width, height } });
    const page = await context.newPage();
    for (const { path } of PAGES) {
      await page.goto(BASE + path, { waitUntil: "networkidle" });
      const name = path === "/" ? "portada" : path.slice(1).replace(/\//g, "-");
      await page.screenshot({ path: join(SHOTS, `${name}-${width}.png`), fullPage: path !== "/" });
    }
    await context.close();
  }
}
await browser.close();
