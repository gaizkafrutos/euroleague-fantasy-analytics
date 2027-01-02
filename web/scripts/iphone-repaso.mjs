/** Recorre toda la web en el iPhone simulado: cada página de arriba abajo, los
 *  buscadores con el teclado de verdad, fichar, cambiar de página y el icono. */
import { execFileSync, spawn } from "node:child_process";
import { writeFileSync } from "node:fs";

import { BASE, OUT, S, WEB, call, context, end, finger, js, native, open, phone, shot, tap, type, wait } from "./iphone-safari.mjs";

const notes = [];
const note = (...words) => { const line = words.map((w) => (typeof w === "string" ? w : JSON.stringify(w))).join(" "); notes.push(line); console.log(line); };
const attempt = async (name, job) => {
  try { await job(); } catch (error) {
    note("FALLO", name, String(error.message).slice(0, 300));
    await shot(`error-${name}`).catch(() => {});
    const source = await call("GET", `${S}/source`).catch(() => "");
    writeFileSync(`${OUT}/error-${name}.xml`, String(source));
  }
};

const LOOK = `
  const wide = innerWidth, out = [];
  for (const e of document.querySelectorAll("main *")) {
    const b = e.getBoundingClientRect(); if (!b.width || b.right <= wide + 1) continue;
    let p = e.parentElement, cut = false; while (p) { const o = getComputedStyle(p); if (/auto|scroll|hidden|clip/.test(o.overflowX)) { cut = true; break; } p = p.parentElement; }
    if (!cut) out.push(e.tagName + "." + e.className);
  }
  const broken = [...document.images].filter((i) => i.complete && !i.naturalWidth && i.currentSrc).map((i) => i.currentSrc);
  const s = getComputedStyle(document.documentElement);
  return { path: location.pathname + location.search, w: wide, h: innerHeight, doc: document.documentElement.scrollWidth, tall: document.documentElement.scrollHeight, out: out.slice(0, 6), broken: broken.slice(0, 5), y: scrollY, zoom: visualViewport.scale };`;

const PAGES = [
  ["portada", "/", 6], ["mercado", "/mercado", 1], ["cromos", "/mercado?vista=cromos", 3], ["tabla", "/mercado?vista=tabla", 3], ["nube", "/mercado?vista=grafico", 2],
  ["equipo-vacio", "/mi-equipo", 2], ["equipos", "/equipos", 2], ["club", "/equipos/RED", 6], ["comparar-vacio", "/comparar", 1], ["duelo", "/comparar?ids=3766,3805", 6],
  ["ficha", "/jugador/3770", 6], ["ficha-entrenador", "/jugador/3961", 3], ["acierta", "/acierta", 5], ["metodologia", "/metodologia", 2],
];
const size = { w: 0, h: 0 };
await context("NATIVE_APP");
Object.assign(size, await call("GET", `${S}/window/rect`).then((r) => ({ w: r.width, h: r.height })));
note(phone.name, size);
const up = () => finger([[size.w / 2, size.h * 0.72], [size.w / 2, size.h * 0.24, 260], [null, null, 120]]);

for (const [name, path, screens] of PAGES) await attempt(name, async () => {
  await open(path);
  await js(`window.__bad = []; addEventListener("error", (e) => __bad.push(e.message)); addEventListener("unhandledrejection", (e) => __bad.push(String(e.reason)));`);
  note(name, await js(LOOK));
  if (name === "portada") note("vídeo", await js(`const v = document.querySelector("video"); return v && { t: v.currentTime, paused: v.paused, ready: v.readyState, src: v.currentSrc }`));
  note("franja", name, await js(`return [document.querySelector('meta[name="theme-color"]').content, getComputedStyle(document.querySelector(".masthead")).backgroundColor]`));
  await shot(`${name}-0`);
  for (let k = 1; k <= (process.env.QUICK ? 0 : screens); k++) { await up(); await wait(900); await shot(`${name}-${k}`); }
  await context(WEB);
  note(name, "al final", await js(`return { y: scrollY, errores: window.__bad }`));
});

await attempt("vistas", async () => {
  await open("/mercado");
  for (const label of ["Todos 345", "Tabla", "Nube", "Uno a uno"]) {
    await js(`const b = [...document.querySelectorAll(".mk button")].find((x) => x.innerText.replace(/\\s+/g, " ").trim().startsWith("${label.split(" ")[0] === "Uno" ? "Uno a uno" : label.split(" ")[0]}")); b.click()`);
    await wait(1800); await shot(`vista-${label.split(" ")[0]}`); await context(WEB);
    note("vista", label, await js(`return [document.querySelector('meta[name="theme-color"]').content, getComputedStyle(document.querySelector(".masthead")).backgroundColor, location.search]`));
  }
});
const SEARCHES = [["cabecera", "/equipos", "Buscar jugador o equipo"], ["mi-equipo", "/mi-equipo", "Buscar a quién fichar"], ["comparar", "/comparar", "Añadir jugador a la comparación"], ["tabla", "/mercado?vista=tabla", "Filtrar por jugador o equipo"]];
const BOX = `const d = document.querySelector('[role="dialog"]'), l = d?.querySelector(".sb-scroll"), b = d?.getBoundingClientRect(), c = l?.getBoundingClientRect(); return { dialog: b && [b.top, b.bottom], list: c && [c.top, c.bottom], visible: [visualViewport.offsetTop, visualViewport.height], inner: innerHeight, zoom: visualViewport.scale, y: scrollY, options: d?.querySelectorAll('[role="option"]').length, focus: document.activeElement?.tagName };`;
const SPYKEYS = `window.__keys = []; for (const n of ["keydown", "beforeinput", "input"]) document.addEventListener(n, (e) => __keys.push([n, e.key ?? e.data, e.target.value, e.target.closest("dialog") ? "hoja" : "fuera"]), true);`;
const SHEET = `const d = document.querySelector("dialog.sb-sheet"), i = d?.querySelector("input"), l = d?.querySelector(".sb-scroll"), v = visualViewport, b = d?.getBoundingClientRect(); return { valor: i?.value, filas: d?.querySelectorAll("[role=option]").length, hoja: b && [Math.round(b.top), Math.round(b.height)], ve: [Math.round(v.offsetTop), Math.round(v.height)], lista: l && [Math.round(l.getBoundingClientRect().top), Math.round(l.getBoundingClientRect().bottom), Math.round(l.scrollTop)], y: Math.round(scrollY) }`;
for (const [name, path, label] of SEARCHES) await attempt(`buscador-${name}`, async () => {
  for (let k = 0; k < 5; k++) {
    await open(path, 2500);
    await js(SPYKEYS);
    await js(`document.querySelector('button[aria-label="${label}"]')?.scrollIntoView({ block: "center", behavior: "instant" })`);
    await wait(500);
    const y0 = await js("return Math.round(scrollY)");
    await tap(label); await wait(1400);
    const word = k === 4 ? "sako" : "real";
    await type(word); await wait(1200);
    await context(WEB);
    const seen = await js(SHEET);
    note(seen.valor?.toLowerCase() === word ? "bien" : "MAL ", "teclas", name, k, { y0 }, seen);
    if (seen.valor?.toLowerCase() !== word) note("   teclas", await js("return window.__keys.slice(0, 14)"));
    if (k < 3 && seen.valor?.toLowerCase() === word) continue;
    await shot(`buscador-${name}-${k}-escrito`);
    await finger([[size.w / 2, size.h * 0.42], [size.w / 2, size.h * 0.18, 200]]); await wait(1200);
    await shot(`buscador-${name}-${k}-deslizado`);
    await context(WEB); note("     deslizado", name, k, await js(SHEET));
    await tap(name === "mi-equipo" ? "Listo" : "Cerrar"); await wait(1500);
    await shot(`buscador-${name}-${k}-cerrado`);
    await context(WEB); const y = await js("return Math.round(scrollY)");
    note(Math.abs(y - y0) < 3 ? "bien" : "MAL ", "al cerrar", name, k, { y0, y });
  }
});

const film = async (name, job) => {
  const file = `${OUT}/${name}.mp4`;
  const rec = spawn("xcrun", ["simctl", "io", phone.udid, "recordVideo", "--codec", "h264", "--force", file], { stdio: "ignore" });
  await wait(1500);
  try { await job(); } finally { await wait(1500); const gone = new Promise((done) => rec.on("exit", done)); rec.kill("SIGINT"); await Promise.race([gone, wait(10000)]); rec.kill("SIGKILL"); }
  try { execFileSync("ffmpeg", ["-loglevel", "error", "-i", file, "-vf", "fps=12,scale=201:-1,tile=10x6", `${OUT}/${name}-%d.png`]); } catch { note("sin vídeo", name); }
};
await attempt("fichar", async () => {
  await open("/mercado");
  await shot("fichar-0");
  await context(WEB);
  const buttons = await js(`return [...document.querySelectorAll(".mk-sign button")].map((b) => b.getAttribute("aria-label") || b.innerText)`);
  note("botón de fichar", buttons);
  await film("video-fichar", async () => { await tap(buttons[0]); });
  await shot("fichar-1"); await context(WEB); note("fichado", await js(`return [document.querySelector(".mk-sign button").innerText, document.querySelector(".mk-squad").innerText]`));
});
await attempt("tira", async () => {
  await open("/mercado");
  await js(`const b = document.querySelectorAll(".mk-strip button")[4]; window.__ir = b.getAttribute("aria-label")`);
  await tap(await js(`return window.__ir`));
  for (const ms of [300, 1200, 3000]) { await wait(ms); await shot(`tira-${ms}`); }
  await context(WEB); note("tira", await js(`const r = document.querySelector(".mk-rail"), on = r.querySelector(".is-on"), b = on.getBoundingClientRect(); return { ir: window.__ir, on: on.innerText, off: b.left + b.width / 2 - innerWidth / 2, name: document.querySelector(".mk-who a").innerText }`));
});
await attempt("menu", async () => {
  await open("/mercado");
  await film("video-menu", async () => {
    for (const label of ["Mi equipo", "Equipos", "Comparar"]) { await tap(label, "Link"); await wait(1300); }
  });
  await shot("menu-fin");
  for (const label of ["Mercado", "Acierto", "Mi equipo", "Equipos"]) { await tap(label, "Link"); await wait(2600); await shot(`menu-${label.replace(" ", "-")}`); }
});
await attempt("mejor-equipo", async () => {
  await open("/mi-equipo");
  const label = await js(`const b = [...document.querySelectorAll("button")].find((x) => /Montar el mejor|Completar|Te faltan/.test(x.innerText)); return b?.innerText.trim()`);
  note("botón de montar", label);
  await film("video-montar", async () => { await tap(label, "Button"); await wait(3500); });
  await shot("equipo-lleno-0");
  for (let k = 1; k <= 5; k++) { await up(); await wait(900); await shot(`equipo-lleno-${k}`); }
  await context(WEB); note("equipo lleno", await js(LOOK));
  await js(`scrollTo({ top: 0, behavior: "instant" })`);
  await wait(600);
  await finger([[size.w / 2, size.h * 0.55], [null, null, 60]]);
  await wait(1200);
  await shot("equipo-jugador");
});
await attempt("atras", async () => {
  await open("/mercado");
  await finger([[size.w * 0.75, size.h * 0.38], [size.w * 0.25, size.h * 0.38, 120]]); await wait(1600);
  await finger([[size.w * 0.75, size.h * 0.38], [size.w * 0.25, size.h * 0.38, 120]]); await wait(1600);
  await shot("atras-0-mercado");
  await finger([[size.w / 2, size.h * 0.38], [null, null, 50]]); await wait(2500);
  await shot("atras-1-ficha");
  // El gesto de volver de iOS: desde el borde izquierdo.
  await film("video-atras", async () => { await finger([[1, size.h * 0.5], [size.w * 0.85, size.h * 0.5, 260]]); await wait(1500); });
  await shot("atras-2-vuelta");
});
await attempt("apaisado", async () => {
  for (const [name, path] of [["portada", "/"], ["mercado", "/mercado"], ["ficha", "/jugador/3770"], ["equipo", "/mi-equipo"]]) {
    await open(path, 3000);
    await context("NATIVE_APP");
    await call("POST", `${S}/orientation`, { orientation: "LANDSCAPE" });
    await wait(1800);
    await shot(`apaisado-${name}`);
    await context(WEB); note("apaisado", name, await js(LOOK));
    await context("NATIVE_APP");
    await call("POST", `${S}/orientation`, { orientation: "PORTRAIT" });
    await wait(1200);
    await shot(`apaisado-${name}-vuelta`);
  }
});
// Como app: compartir → añadir a pantalla de inicio → abrir desde el icono.
await attempt("icono", async () => {
  await open("/mercado");
  await context("NATIVE_APP");
  for (const options of [["Share", "Compartir"], null]) {
    if (options) { try { await tap("Share", "Button"); } catch { await tap("More", "Button"); await wait(1200); await shot("icono-0"); await tap("Share", "Button"); } }
  }
  await wait(6000); await shot("icono-1-compartir");
  writeFileSync(`${OUT}/icono-1.xml`, String(await call("GET", `${S}/source`)));
  const hit = async (...labels) => { for (const label of labels) { try { await tap(label); return label; } catch {} } return null; };
  for (let k = 0; k < 6; k++) {
    const got = await hit("Add to Home Screen", "View More", "More Actions");
    note("compartir", k, got); await wait(2500); await shot(`icono-1-${k}`);
    if (got === "Add to Home Screen") break;
    if (!got) { await finger([[size.w / 2, size.h * 0.8], [size.w / 2, size.h * 0.55, 500]]); await wait(1500); }
  }
  await wait(2500); await shot("icono-2-nombre");
  await tap("Add", "Button"); await wait(3000);
  await call("POST", `${S}/execute/sync`, { script: "mobile: pressButton", args: [{ name: "home" }] });
  await wait(2000); await shot("icono-3-inicio");
  await call("POST", `${S}/appium/settings`, { settings: { defaultActiveApplication: "com.apple.springboard" } });
  try { await tap("HoopIQ", "Icon"); } catch { await finger([[size.w * 0.85, size.h * 0.6], [size.w * 0.15, size.h * 0.6, 150]]); await wait(1800); await shot("icono-3b"); await tap("HoopIQ", "Icon"); } await wait(6000);
  await shot("icono-4-abierta");
  const swipe = (x, y, ms) => finger([[size.w * x, size.h * 0.38], [size.w * y, size.h * 0.38, ms]]);
  for (const [k, move] of [[0.75, 0.25, 90], [0.7, 0.4, 300], [0.7, 0.45, 60], [0.25, 0.75, 120]].entries()) { await swipe(...move); await wait(1800); await shot(`icono-5-pase-${k}`); }
  for (const [k, x] of [0.3, 0.5, 0.7, 0.9].entries()) { await finger([[size.w * x, size.h - 52], [null, null, 50]]); await wait(3000); await shot(`icono-6-pagina-${k}`); }
  await finger([[size.w * 0.1, size.h - 52], [null, null, 50]]); await wait(1500);
});
writeFileSync(`${OUT}/notas.txt`, notes.join("\n"));
await end();
