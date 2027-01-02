/** Pasa jugadores en Mercado con el dedo, deprisa y sin esperar a que frene, y
 *  mide si el elegido queda en el centro. */
import { writeFileSync } from "node:fs";

import { BASE, OUT, S, WEB, call, context, end, js, native, open, shot, wait } from "./iphone-safari.mjs";

const SPY = `
  const rail = document.querySelector(".mk-rail"); if (rail.__log) return; const log = rail.__log = [], t0 = performance.now();
  const put = (what) => log.push([Math.round(performance.now() - t0), what, Math.round(rail.scrollLeft)]);
  for (const name of ["scroll", "scrollend", "touchstart", "touchend", "touchcancel"]) rail.addEventListener(name, () => put(name), { passive: true });`;
const MEASURE = `
  const rail = document.querySelector(".mk-rail"); if (!rail) return { error: location.pathname };
  const box = rail.getBoundingClientRect(), middle = box.left + box.width / 2;
  const at = (e) => { const b = e.getBoundingClientRect(); return b.left + b.width / 2 - middle; };
  const cards = [...rail.children].map((c, k) => ({ k, off: at(c), on: c.classList.contains("is-on") }));
  const near = cards.reduce((a, b) => Math.abs(a.off) < Math.abs(b.off) ? a : b);
  const photo = rail.querySelector(".is-on img"), others = [...rail.querySelectorAll(".mk-player:not(.is-on) img")].map((i) => i.getBoundingClientRect());
  const peek = Math.max(0, ...others.map((b) => Math.min(b.right, box.right) - Math.max(b.left, box.left)));
  const log = (rail.__log ?? []).splice(0);
  return { k: near.k, off: +near.off.toFixed(1), on: cards.find((c) => c.on)?.k, photo: photo && +at(photo).toFixed(1), peek: Math.round(peek), h: innerHeight, log };`;

await context(WEB);
await open("/mercado");
// De puntos de la página a puntos de la pantalla: por una pestaña que se ve en los dos sitios.
const web = await js(`const b = document.querySelector('.mk-tabs button').getBoundingClientRect(), r = document.querySelector(".mk-rail").getBoundingClientRect(); return { tab: b.top, rail: [r.top, r.height], w: innerWidth }`);
const tabRect = await call("GET", `${S}/element/${await native("Fichar")}/rect`);
const Y = Math.round(tabRect.y - web.tab + web.rail[0] + web.rail[1] * 0.55), W = web.w;
console.log("altura del dedo", Y, JSON.stringify(web), JSON.stringify(tabRect));

/** Varios toques seguidos en una sola orden: [x0, x1, ms, pausa después, ms quieto antes de soltar]. */
async function touches(list, y = Y) {
  const actions = [];
  for (const [from, to, ms, after, hold = 0] of list) {
    actions.push({ type: "pointerMove", duration: 0, x: Math.round(W * from), y }, { type: "pointerDown", button: 0 });
    if (to !== from) actions.push({ type: "pointerMove", duration: ms, x: Math.round(W * to), y });
    else actions.push({ type: "pause", duration: ms });
    if (hold) actions.push({ type: "pause", duration: hold });
    actions.push({ type: "pointerUp", button: 0 });
    if (after) actions.push({ type: "pause", duration: after });
  }
  await call("POST", `${S}/actions`, { actions: [{ type: "pointer", id: "dedo", parameters: { pointerType: "touch" }, actions }] });
}
const PLAN = {
  "uno": [[0.75, 0.3, 90, 0]],
  "lento": [[0.75, 0.35, 500, 0, 200]],
  "lento corto": [[0.7, 0.45, 500, 0, 200]],
  "parar con el dedo 60": [[0.75, 0.3, 90, 60], [0.5, 0.5, 90, 0]],
  "parar con el dedo 120": [[0.75, 0.3, 90, 120], [0.5, 0.5, 90, 0]],
  "parar con el dedo 200": [[0.75, 0.3, 90, 200], [0.5, 0.5, 90, 0]],
  "parar con el dedo 300": [[0.75, 0.3, 90, 300], [0.5, 0.5, 90, 0]],
  "parar y mantener": [[0.75, 0.3, 90, 120], [0.5, 0.5, 700, 0]],
  "parar y mover poco": [[0.75, 0.3, 90, 120], [0.5, 0.47, 120, 0, 100]],
  "tres seguidos": [[0.75, 0.3, 90, 80], [0.75, 0.3, 90, 80], [0.75, 0.3, 90, 0]],
  "cinco seguidos": [[0.8, 0.3, 70, 50], [0.8, 0.3, 70, 50], [0.8, 0.3, 70, 50], [0.8, 0.3, 70, 50], [0.8, 0.3, 70, 0]],
  "ida y vuelta": [[0.75, 0.3, 90, 100], [0.3, 0.7, 90, 0]],
  "ida, vuelta y parar": [[0.75, 0.3, 90, 100], [0.3, 0.7, 90, 100], [0.5, 0.5, 80, 0]],
};
// Los lentos son los que se quedaban a medias: diez seguidos, para pasar por nombres largos.
for (let k = 0; k < 10; k++) PLAN[`lento seguido ${k}`] = [[0.85, 0.2, 450, 0, 120]];
const report = [];
const total = { bien: 0, mal: 0 };
for (let turn = 0; turn < 2; turn++) {
  for (const [label, list] of Object.entries(PLAN)) {
    await context(WEB);
    await js(SPY).catch(() => {});
    await js(MEASURE);
    await context("NATIVE_APP");
    await touches(list);
    await wait(1800);
    const name = `${turn}-${label.replaceAll(/[ ,]+/g, "_")}`;
    await shot(name);
    await context(WEB);
    const now = await js(MEASURE);
    const bad = Boolean(now.error) || Math.abs(now.off) > 1.5 || Math.abs(now.photo ?? 0) > 1.5 || now.on !== now.k || now.peek > 0;
    total[bad ? "mal" : "bien"]++;
    report.push({ turn, label, ...now });
    console.log(bad ? "MAL " : "bien", name, JSON.stringify({ ...now, log: undefined }), now.log ? JSON.stringify(now.log.filter((x) => x[1] !== "scroll").slice(-8)) + JSON.stringify(now.log.slice(-2)) : "");
    if (now.error) await open("/mercado");
  }
}
console.log("RESULTADO", JSON.stringify(total), BASE);
writeFileSync(`${OUT}/informe.json`, JSON.stringify(report));
await end();
