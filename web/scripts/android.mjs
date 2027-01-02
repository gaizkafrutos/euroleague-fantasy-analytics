/** El Chrome de un Android emulado: dedo, teclado y botón de atrás del sistema. */
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import playwright from "playwright-core";

const OUT = process.argv[2], BASE = process.env.BASE ?? "http://localhost:3100";
mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const adb = (...args) => execFileSync("adb", args, { maxBuffer: 64e6, timeout: 120000 });
const sh = (line) => adb("shell", line).toString().trim();
const notes = [];
const note = (...w) => { const l = w.map((x) => (typeof x === "string" ? x : JSON.stringify(x))).join(" "); notes.push(l); console.log(l); writeFileSync(`${OUT}/notas.txt`, notes.join("\n")); };
const total = { bien: 0, mal: 0 };
const verdict = (ok, ...w) => { total[ok ? "bien" : "mal"]++; note(ok ? "bien" : "MAL ", ...w); };
const shot = (name) => writeFileSync(`${OUT}/${name}.png`, adb("exec-out", "screencap", "-p"));
const attempt = async (name, job) => { try { await job(); } catch (e) { total.mal++; note("FALLO", name, String(e.message).slice(0, 400)); try { shot(`error-${name}`); } catch {} } };

if (process.env.SIZE) { sh(`wm size ${process.env.SIZE}`); sh(`wm density ${process.env.DENSITY}`); await wait(4000); }
sh("settings put system accelerometer_rotation 0; settings put system user_rotation 0; settings put secure show_ime_with_hard_keyboard 1");
adb("reverse", "tcp:3100", "tcp:3100");
note("Android", sh("getprop ro.build.version.release"), sh("wm size"), sh("wm density"), sh("dumpsys package com.android.chrome | grep versionName | head -1"));
const [device] = await playwright._android.devices();
const ctx = await device.launchBrowser({ viewport: null });
const page = ctx.pages()[0] ?? await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message.slice(0, 160)));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 160)); });
const open = async (path, ms = 2500) => { await page.goto(BASE + path, { waitUntil: "load", timeout: 90000 }); await wait(ms); };

// De puntos de la página a puntos de la pantalla: se toca un sitio y se mira dónde cae.
const [PW, PH] = sh("wm size").split("\n").at(-1).match(/(\d+)x(\d+)/).slice(1).map(Number);
let map;
async function calibrate() {
  for (let k = 0; k < 6; k++) {
    await page.bringToFront().catch(() => {});
    await page.evaluate(() => { window.__p = null; const stop = (e) => { e.preventDefault(); e.stopPropagation(); }; addEventListener("pointerdown", (e) => { __p = [e.clientX, e.clientY]; }, { capture: true, once: true }); addEventListener("click", stop, { capture: true, once: true }); });
    const x = Math.round(PW / 2), y = Math.round(PH / 2);
    shot(`medida-${k}`);
    sh(`input tap ${x} ${y}`); await wait(1500);
    const [got, w, h, path] = await page.evaluate(() => [window.__p, innerWidth, innerHeight, location.href]);
    note("medida", String(k), { got, w, h, path });
    if (got) { const s = PW / w; map = { k: s, top: y - got[1] * s, w, h }; note("medida", map); return; }
    note("encima", sh("dumpsys window | grep -E 'mCurrentFocus|mFocusedApp'"));
    sh("uiautomator dump /sdcard/u.xml > /dev/null 2>&1; true");
    const xml = adb("exec-out", "cat", "/sdcard/u.xml").toString(); writeFileSync(`${OUT}/medida-${k}.xml`, xml);
    // Avisos del sistema o de Chrome: se cierran por su botón.
    const hit = xml.match(/text="(Wait|Got it|No thanks|Not now|Use without an account|Close|No, thanks|Dismiss)"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/i);
    if (hit) { note("cierro", hit[1]); sh(`input tap ${(+hit[2] + +hit[4]) / 2} ${(+hit[3] + +hit[5]) / 2}`); await wait(1500); }
  }
  throw new Error("no se puede medir");
}
const X = (x) => Math.round(x * map.k), Y = (y) => Math.round(map.top + y * map.k);
const tapAt = (x, y) => sh(`input tap ${X(x)} ${Y(y)}`);
async function tap(locator) {
  await locator.evaluate((e) => { const b = e.getBoundingClientRect(); if (b.top < 70 || b.bottom > innerHeight - 90) e.scrollIntoView({ block: "center", behavior: "instant" }); });
  await wait(350);
  const b = await locator.boundingBox();
  tapAt(b.x + b.width / 2, b.y + b.height / 2);
}
const swipe = (x0, y0, x1, y1, ms) => `input swipe ${X(map.w * x0)} ${Y(y0)} ${X(map.w * x1)} ${Y(y1)} ${ms}`;
const up = () => sh(swipe(0.5, map.h * 0.72, 0.5, map.h * 0.2, 260));

const LOOK = () => {
  const out = [];
  for (const e of document.querySelectorAll("main *")) { const b = e.getBoundingClientRect(); if (!b.width || b.right <= innerWidth + 1) continue; let p = e.parentElement, cut = false; while (p) { if (/auto|scroll|hidden|clip/.test(getComputedStyle(p).overflowX)) { cut = true; break; } p = p.parentElement; } if (!cut) out.push(e.tagName + "." + e.className); }
  const broken = [...document.images].filter((i) => i.complete && !i.naturalWidth && i.currentSrc).map((i) => i.currentSrc);
  const bar = getComputedStyle(document.querySelector(".masthead")).backgroundColor;
  return { w: innerWidth, h: innerHeight, doc: document.documentElement.scrollWidth, out: out.slice(0, 5), broken, meta: document.querySelector('meta[name="theme-color"]')?.content, bar: bar === "rgba(0, 0, 0, 0)" ? getComputedStyle(document.body).backgroundColor : bar };
};
await open("/metodologia");
await calibrate();

const PAGES = [["portada", "/", 4], ["mercado", "/mercado", 1], ["cromos", "/mercado?vista=cromos", 2], ["tabla", "/mercado?vista=tabla", 2], ["nube", "/mercado?vista=grafico", 2], ["equipo-vacio", "/mi-equipo", 2], ["equipos", "/equipos", 2], ["club", "/equipos/RED", 5], ["comparar-vacio", "/comparar", 1], ["duelo", "/comparar?ids=3766,3805", 4], ["ficha", "/jugador/3770", 5], ["ficha-entrenador", "/jugador/3961", 2], ["acierta", "/acierta", 4], ["metodologia", "/metodologia", 1]];
for (const [name, path, n] of PAGES) await attempt(name, async () => {
  errors.length = 0; await open(path, 3000);
  const look = await page.evaluate(LOOK);
  shot(`${name}-0`);
  for (let k = 1; k <= n; k++) { up(); await wait(1000); shot(`${name}-${k}`); }
  verdict(look.doc <= look.w && !look.out.length && !look.broken.length && !errors.length && look.meta === look.bar, "página", name, look, errors.slice(0, 3));
  if (name === "portada") { const v = await page.evaluate(() => { const v = document.querySelector("video"); return v && { t: v.currentTime, paused: v.paused }; }); verdict(v && !v.paused && v.t > 0, "vídeo", v); }
});

// ---- la baraja
await attempt("baraja", async () => {
  await open("/mercado");
  const rail = await page.locator(".mk-rail").boundingBox(), y = rail.y + rail.height * 0.55;
  const s = (a, b, ms) => swipe(a, y, b, y, ms), at = (x) => `${X(map.w * x)} ${Y(y)}`;
  const PLAN = {
    uno: s(0.75, 0.3, 90), lento: s(0.75, 0.35, 700), "lento corto": s(0.7, 0.45, 700), "muy corto": s(0.6, 0.5, 120),
    "parar con el dedo": `${s(0.75, 0.3, 90)}; input tap ${at(0.5)}`,
    "muy lento": s(0.75, 0.35, 2200),
    "tres seguidos": Array(3).fill(s(0.75, 0.3, 90)).join("; "), "cinco seguidos": Array(5).fill(s(0.8, 0.3, 70)).join("; "),
    "ida y vuelta": `${s(0.75, 0.3, 90)}; ${s(0.3, 0.7, 90)}`, "en diagonal": swipe(0.75, y, 0.3, y - 60, 200),
  };
  for (let k = 0; k < 10; k++) PLAN[`lento seguido ${k}`] = s(0.85, 0.2, 600);
  for (let turn = 0; turn < 2; turn++) for (const [label, line] of Object.entries(PLAN)) {
    sh(line); await wait(900);
    const quieta = await page.evaluate(async () => { const r = document.querySelector(".mk-rail"); if (!r) return null; const t = performance.now(); let last = r.scrollLeft, since = t; while (performance.now() - since < 900 && performance.now() - t < 12000) { await new Promise((d) => setTimeout(d, 60)); if (Math.abs(r.scrollLeft - last) > 0.2) { last = r.scrollLeft; since = performance.now(); } } return Math.round(since - t); });
    const now = await page.evaluate(() => {
      const rail = document.querySelector(".mk-rail"); if (!rail) return { error: location.pathname };
      const box = rail.getBoundingClientRect(), middle = box.left + box.width / 2, off = (e) => { const b = e.getBoundingClientRect(); return b.left + b.width / 2 - middle; };
      const near = [...rail.children].map((c, k) => ({ k, off: off(c), on: c.classList.contains("is-on") })).reduce((a, b) => (Math.abs(a.off) < Math.abs(b.off) ? a : b));
      const peek = Math.max(0, ...[...rail.querySelectorAll(".mk-player:not(.is-on) img")].map((i) => i.getBoundingClientRect()).map((b) => Math.min(b.right, box.right) - Math.max(b.left, box.left)));
      return { k: near.k, off: +near.off.toFixed(1), on: near.on, peek: Math.round(peek), alto: Math.round(box.height), y: Math.round(scrollY) };
    });
    const ok = !now.error && Math.abs(now.off) <= 1.5 && now.on && now.peek <= 0;
    if (now.error?.startsWith("/jugador/") && label === "parar con el dedo") note("tocó ya parada: abre la ficha"); else verdict(ok, "baraja", String(turn), label, { ...now, quieta });
    if (!ok || turn === 0) shot(`baraja-${turn}-${label.replaceAll(" ", "_")}`);
    if (now.error) await open("/mercado");
  }
});

// ---- buscadores, con el teclado de Android
const SHEET = () => { const d = document.querySelector("dialog.sb-sheet"), i = d?.querySelector("input"), l = d?.querySelector(".sb-scroll")?.getBoundingClientRect(), v = visualViewport; return { valor: i?.value, filas: d?.querySelectorAll("[role=option]").length, ve: [Math.round(v.offsetTop), Math.round(v.height)], lista: l && [Math.round(l.top), Math.round(l.bottom)], y: Math.round(scrollY) }; };
const SEARCHES = [["cabecera", "/equipos", "Buscar jugador o equipo", "Cerrar"], ["mi-equipo", "/mi-equipo", "Buscar a quién fichar", "Listo"], ["comparar", "/comparar", "Añadir jugador a la comparación", "Cerrar"], ["tabla", "/mercado?vista=tabla", "Filtrar por jugador o equipo", "Cerrar"]];
for (const [name, path, label, close] of SEARCHES) await attempt(`buscador-${name}`, async () => {
  for (const [k, word] of ["real", "sako"].entries()) {
    await open(path);
    const trigger = page.locator(`button.sb-trigger[aria-label="${label}"]`);
    await trigger.evaluate((e) => { const b = e.getBoundingClientRect(); if (b.top < 0 || b.bottom > innerHeight - 90) e.scrollIntoView({ block: "center", behavior: "instant" }); });
    await wait(400);
    const y0 = await page.evaluate(() => Math.round(scrollY));
    await tap(trigger); await wait(1800);
    if (!k) shot(`buscador-${name}-0-abierto`);
    sh(`input text ${word}`); await wait(1500);
    const seen = await page.evaluate(SHEET);
    shot(`buscador-${name}-${k}-escrito`);
    verdict(seen.valor?.toLowerCase() === word && seen.filas > 0 && seen.lista?.[1] <= seen.ve[0] + seen.ve[1] + 2, "buscador", name, word, { y0 }, seen);
    sh(swipe(0.5, seen.ve[1] * 0.8, 0.5, seen.ve[1] * 0.35, 200)); await wait(1000);
    shot(`buscador-${name}-${k}-deslizado`);
    if (k === 0) await tap(page.locator("dialog.sb-sheet .sb-close", { hasText: close }));
    else { sh("input keyevent 4"); await wait(900); if (await page.locator("dialog.sb-sheet").count()) sh("input keyevent 4"); }
    await wait(1200);
    const after = await page.evaluate(() => ({ y: Math.round(scrollY), abierta: Boolean(document.querySelector("dialog.sb-sheet")), path: location.pathname }));
    verdict(!after.abierta && after.path === path.split("?")[0] && Math.abs(after.y - y0) < 3, k ? "cerrar con atrás" : "cerrar", name, { y0 }, after);
    shot(`buscador-${name}-${k}-cerrado`);
  }
});

// ---- fichar, cambiar de sección, montar equipo, volver
await attempt("fichar", async () => {
  await open("/mercado"); await tap(page.locator(".mk-sign button")); await wait(1200); shot("fichar");
  const text = await page.locator(".mk-sign").innerText(); verdict(/En tu equipo/.test(text), "fichar", text);
  await tap(page.locator(".mk-sign button")); await wait(800);
});
await attempt("menu", async () => {
  for (const [label, path] of [["Mi equipo", "/mi-equipo"], ["Equipos", "/equipos"], ["Comparar", "/comparar"], ["Acierto", "/acierta"], ["Mercado", "/mercado"]]) {
    const b = await page.locator("nav a:visible", { hasText: new RegExp(`^${label}$`) }).first().boundingBox(); tapAt(b.x + b.width / 2, b.y + b.height / 2); await wait(2200);
    verdict(new URL(page.url()).pathname === path, "menú", label, page.url()); shot(`menu-${path.slice(1)}`);
  }
});
await attempt("atras", async () => {
  await open("/mercado"); const rail = await page.locator(".mk-rail").boundingBox(), y = rail.y + rail.height * 0.55;
  sh(swipe(0.75, y, 0.3, y, 90)); await wait(1500);
  await page.locator(".mk-who a").waitFor();
  const who = await page.locator(".mk-who a").innerText(); tapAt(map.w / 2, y); await wait(2500);
  shot("atras-ficha"); const there = new URL(page.url()).pathname;
  sh("input keyevent 4"); await wait(2200); shot("atras-vuelta");
  const back = await page.locator(".mk-who a").innerText(); verdict(there.startsWith("/jugador/") && back === who, "atrás", { who, there, back, url: page.url() });
});
await attempt("equipo", async () => {
  await open("/mi-equipo"); await tap(page.getByRole("button", { name: /Montar el mejor equipo/ })); await wait(6000);
  shot("equipo-0"); const n = await page.locator(".tok:not(.is-empty)").count(); verdict(n === 11, "equipo montado", String(n));
  for (let k = 1; k <= 4; k++) { up(); await wait(900); shot(`equipo-${k}`); }
  await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" })); await wait(500);
  await tap(page.locator(".court .tok").first()); await wait(1200); shot("equipo-elegido");
});

// ---- tumbado
await attempt("apaisado", async () => {
  sh("settings put system user_rotation 1"); await wait(3000);
  for (const [name, path] of [["portada", "/"], ["mercado", "/mercado"], ["tabla", "/mercado?vista=tabla"], ["ficha", "/jugador/3770"], ["equipo", "/mi-equipo"], ["duelo", "/comparar?ids=3766,3805"], ["club", "/equipos/RED"]]) {
    await open(path); const look = await page.evaluate(LOOK); shot(`apaisado-${name}`);
    verdict(look.doc <= look.w && !look.out.length, "apaisado", name, look);
  }
  sh("settings put system user_rotation 0");
});
note("RESULTADO", total);
await ctx.close().catch(() => {}); await device.close().catch(() => {});
