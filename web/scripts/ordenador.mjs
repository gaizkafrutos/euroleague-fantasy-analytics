/** La web en ordenador, con ratón y teclado, en varios tamaños. */
import { mkdirSync, writeFileSync } from "node:fs";
import * as pw from "@playwright/test";
const [, , OUT, NAME = "chromium"] = process.argv, BASE = process.env.BASE ?? "http://localhost:3100";
mkdirSync(OUT, { recursive: true });
const notes = [], total = { bien: 0, mal: 0 };
const say = (ok, ...w) => { total[ok ? "bien" : "mal"]++; const l = [ok ? "bien" : "MAL ", ...w.map((x) => typeof x === "string" ? x : JSON.stringify(x))].join(" "); notes.push(l); if (!ok) console.log(l); };
const PAGES = [["portada", "/"], ["mercado", "/mercado"], ["cromos", "/mercado?vista=cromos"], ["tabla", "/mercado?vista=tabla"], ["nube", "/mercado?vista=grafico"], ["equipo-vacio", "/mi-equipo"], ["equipos", "/equipos"], ["club", "/equipos/RED"], ["comparar", "/comparar"], ["duelo", "/comparar?ids=3766,3805"], ["ficha", "/jugador/3770"], ["ficha-entrenador", "/jugador/3961"], ["acierta", "/acierta"], ["metodologia", "/metodologia"]];
const SIZES = [[1024, 700], [1280, 720], [1366, 650], [1440, 900], [1920, 1080], [2560, 1300]];
const browser = await pw[NAME].launch();
const LOOK = () => {
  const out = [], over = [];
  for (const e of document.querySelectorAll("main *")) { const b = e.getBoundingClientRect(); if (!b.width || b.right <= innerWidth + 1) continue; let p = e.parentElement, cut = false; while (p) { if (/auto|scroll|hidden|clip/.test(getComputedStyle(p).overflowX)) { cut = true; break; } p = p.parentElement; } if (!cut) out.push(e.tagName + "." + e.className); }
  // textos que se pisan: cajas de texto hoja que se cruzan
  const leaf = [...document.querySelectorAll("main :is(p, h1, h2, h3, a, button, dt, dd, span, b, li, td, th, label)")].filter((e) => !e.children.length && e.textContent.trim() && !e.closest("svg, [aria-hidden=true], .sr-only, .mk-rail, .stage")).map((e) => { const r = document.createRange(); r.selectNodeContents(e); return [e, r.getBoundingClientRect()]; }).filter(([e, b]) => b.width > 2 && b.height > 2 && e.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) !== false);
  for (let i = 0; i < leaf.length && over.length < 6; i++) for (let j = i + 1; j < Math.min(leaf.length, i + 40); j++) { const a = leaf[i][1], b = leaf[j][1]; const w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top); if (w > 4 && h > 7) over.push(`«${leaf[i][0].textContent.slice(0, 24)}» con «${leaf[j][0].textContent.slice(0, 24)}» ${Math.round(w)}x${Math.round(h)}`); }
  const broken = [...document.images].filter((i) => i.complete && !i.naturalWidth && i.currentSrc).map((i) => i.currentSrc);
  return { doc: document.documentElement.scrollWidth, w: document.documentElement.clientWidth, out: out.slice(0, 5), broken, over: over.slice(0, 5) };
};
for (const [w, h] of SIZES) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h } });
  const page = await ctx.newPage(); const errors = [];
  page.on("pageerror", (e) => errors.push(e.message.slice(0, 200))); page.on("console", (m) => m.type() === "error" && errors.push(m.text().slice(0, 200)));
  for (const [name, path] of PAGES) {
    errors.length = 0; await page.goto(BASE + path, { waitUntil: "load" }); await page.waitForTimeout(1400);
    const look = await page.evaluate(LOOK);
    await page.screenshot({ path: `${OUT}/${name}-${w}.png` });
    if (w === 1280 || w === 1920) { const tall = await page.evaluate(() => document.documentElement.scrollHeight); for (let k = 1; k <= Math.min(5, Math.ceil(tall / h) - 1); k++) { await page.mouse.move(w / 2, h / 2); await page.mouse.wheel(0, h * 0.85); await page.waitForTimeout(600); await page.screenshot({ path: `${OUT}/${name}-${w}-b${k}.png` }); } }
    say(look.doc <= look.w && !look.out.length && !look.broken.length && !errors.length && !look.over.length, `${w}x${h}`, name, look, errors.slice(0, 2));
  }
  // uso
  const job = async (name, f) => { try { await f(); } catch (e) { say(false, `${w}x${h}`, name, e.message.slice(0, 300)); await page.screenshot({ path: `${OUT}/error-${name}-${w}.png` }); } };
  await job("baraja", async () => {
    await page.goto(BASE + "/mercado"); await page.waitForTimeout(1200);
    const see = () => page.evaluate(() => { const r = document.querySelector(".mk-rail"), b = r.getBoundingClientRect(), m = b.left + b.width / 2; const c = [...r.children].map((e, k) => { const x = e.getBoundingClientRect(); return { k, off: x.left + x.width / 2 - m, on: e.classList.contains("is-on") }; }).reduce((a, z) => Math.abs(a.off) < Math.abs(z.off) ? a : z); return { k: c.k, off: +c.off.toFixed(1), on: c.on, who: document.querySelector(".mk-who a").innerText }; });
    const ok = (s, k) => Math.abs(s.off) < 1.5 && s.on && s.k === k;
    const next = page.locator(".mk-arrows button").last();
    for (let k = 1; k <= 3; k++) { await next.click(); await page.waitForTimeout(900); } let s = await see(); say(ok(s, 3), `${w}x${h}`, "flechas", s);
    for (let k = 0; k < 5; k++) await next.click(); await page.waitForTimeout(1500); s = await see(); say(ok(s, 8), `${w}x${h}`, "flechas deprisa", s);
    const b = await page.locator(".mk-rail").boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.wheel(w * 0.5, 0); await page.waitForTimeout(1600); s = await see(); say(ok(s, s.k), `${w}x${h}`, "rueda de lado", s);
    await page.locator(".mk-strip button").nth(3).click(); await page.waitForTimeout(1500); s = await see(); say(ok(s, s.k), `${w}x${h}`, "tira", s);
    await page.screenshot({ path: `${OUT}/baraja-${w}.png` });
  });
  await job("lupa", async () => {
    await page.goto(BASE + "/equipos"); await page.waitForTimeout(900);
    await page.locator(".masthead .sb-trigger").click(); await page.keyboard.type("real", { delay: 30 }); await page.waitForTimeout(500);
    const n = await page.locator(".masthead [role=option]").count(); const v = await page.locator(".masthead input").first().inputValue(); await page.screenshot({ path: `${OUT}/lupa-${w}.png` });
    await page.keyboard.press("ArrowDown"); await page.keyboard.press("Enter"); await page.waitForURL(/jugador|equipos\/./); say(n > 0 && v === "real", `${w}x${h}`, "lupa", { n, v, url: page.url() });
  });
  await job("equipo", async () => {
    await page.goto(BASE + "/mi-equipo"); await page.waitForTimeout(900);
    await page.getByRole("button", { name: /Montar el mejor equipo/ }).click(); await page.waitForTimeout(3500);
    const n = await page.locator(".tok:not(.is-empty)").count(); const look = await page.evaluate(LOOK); await page.screenshot({ path: `${OUT}/equipo-lleno-${w}.png` });
    say(n === 11 && !look.out.length && !look.over.length, `${w}x${h}`, "equipo montado", { n, look });
    await page.locator(".court .tok").first().click(); await page.waitForTimeout(700); await page.screenshot({ path: `${OUT}/equipo-elegido-${w}.png` });
    await page.keyboard.press("Escape");
    for (const t of ["Cambios", "Análisis"]) { const b = page.getByRole("button", { name: t, exact: true }).or(page.getByRole("tab", { name: t })); if (await b.first().isVisible().catch(() => false)) { await b.first().click(); await page.waitForTimeout(900); await page.screenshot({ path: `${OUT}/equipo-${t}-${w}.png` }); } }
  });
  await job("menú", async () => {
    await page.goto(BASE + "/"); await page.waitForTimeout(600);
    for (const [label, path] of [["Mercado", "/mercado"], ["Mi equipo", "/mi-equipo"], ["Equipos", "/equipos"], ["Comparar", "/comparar"], ["Acierto", "/acierta"], ["Metodología", "/metodologia"]]) { await page.locator(".masthead nav a", { hasText: label }).click(); await page.waitForURL(BASE + path + "*"); await page.waitForTimeout(700); }
    for (let k = 0; k < 3; k++) { await page.goBack(); await page.waitForTimeout(700); } say(new URL(page.url()).pathname === "/equipos", `${w}x${h}`, "menú y atrás", page.url());
  });
  await ctx.close();
}
await browser.close(); notes.push("RESULTADO " + JSON.stringify(total)); console.log(NAME, "RESULTADO", JSON.stringify(total)); writeFileSync(`${OUT}/notas.txt`, notes.join("\n"));
