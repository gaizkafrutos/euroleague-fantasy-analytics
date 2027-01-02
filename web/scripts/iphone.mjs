/** Pasa jugadores en Mercado con el dedo y mide si el elegido queda en el centro. */
import { writeFileSync } from "node:fs";

import { BASE, OUT, S, WEB, call, context, end, finger, js, wait } from "./iphone-safari.mjs";

const MEASURE = `
  const rail = document.querySelector(".mk-rail"); if (!rail) return { error: document.title };
  const box = rail.getBoundingClientRect(), middle = box.left + box.width / 2;
  const cards = [...rail.children].map((c, k) => { const b = c.getBoundingClientRect(); return { k, off: b.left + b.width / 2 - middle, on: c.classList.contains("is-on") }; });
  const near = cards.reduce((a, b) => Math.abs(a.off) < Math.abs(b.off) ? a : b);
  const on = cards.find((c) => c.on);
  const log = window.__log ?? []; window.__log = [];
  return { left: rail.scrollLeft, card: rail.firstElementChild.getBoundingClientRect().width, near: near.k, off: +near.off.toFixed(2), on: on?.k, onOff: on && +on.off.toFixed(2),
    y: scrollY, h: innerHeight, w: innerWidth, rail: [box.top, box.height], log };`;
const SPY = `
  const rail = document.querySelector(".mk-rail"); if (rail.__spied) return; rail.__spied = 1; window.__log = [];
  const t0 = performance.now(), put = (what) => window.__log.push([Math.round(performance.now() - t0), what, +rail.scrollLeft.toFixed(1)]);
  for (const name of ["scroll", "scrollend", "touchstart", "touchend", "touchcancel"]) rail.addEventListener(name, () => put(name), { passive: true });`;

const G = {
  rapido: [[300, 330], [90, 330, 90]],
  corto: [[260, 330], [190, 330, 60]],
  normal: [[310, 330], [110, 335, 220]],
  lento: [[300, 330], [150, 330, 700], [null, null, 250]],
  "lento a medias": [[300, 330], [165, 330, 900], [null, null, 400]],
  diagonal: [[300, 300], [120, 380, 160]],
  atras: [[90, 330], [300, 330, 120]],
};
const plan = ["rapido", "rapido", "corto", "corto", "normal", "normal", "lento", "lento a medias", "diagonal", "diagonal", "atras", "rapido", "dos", "dos", "frenar", "frenar", "tres", "atras", "corto"];

const report = [];
async function round(name, url) {
  await context(WEB);
  await call("POST", `${S}/url`, { url: BASE + url });
  await wait(5000);
  await js(SPY);
  const save = async (k, label) => {
    await context("NATIVE_APP");
    writeFileSync(`${OUT}/${name}-${String(k).padStart(2, "0")}-${label.replaceAll(" ", "_")}.png`, Buffer.from(await call("GET", `${S}/screenshot`), "base64"));
  };
  const first = await js(MEASURE);
  report.push({ name, k: 0, label: "inicio", ...first });
  console.log(name, 0, "inicio", JSON.stringify({ ...first, log: undefined }));
  await save(0, "inicio");
  for (const [k, label] of plan.entries()) {
    if (label === "dos") { await finger(G.rapido); await finger(G.rapido); }
    else if (label === "tres") { await finger(G.corto); await finger(G.rapido); await finger(G.corto); }
    else if (label === "frenar") { await finger(G.rapido); await finger([[200, 330], [null, null, 120], [203, 330, 40]]); }
    else await finger(G[label]);
    await wait(1800);
    await save(k + 1, label);
    await context(WEB);
    const now = await js(MEASURE);
    report.push({ name, k: k + 1, label, ...now });
    const bad = now.error || Math.abs(now.off) > 1.5 || now.on !== now.near;
    console.log(name, k + 1, label, bad ? "MAL" : "bien", JSON.stringify({ ...now, log: undefined, path: now.path }));
    if (now.error) { await call("POST", `${S}/url`, { url: BASE + url }); await wait(4000); await js(SPY); }
  }
}
try {
  await round("fichar", "/mercado");
  await round("capitan", "/mercado?ver=capitan");
} finally {
  writeFileSync(`${OUT}/informe.json`, JSON.stringify(report));
  await end();
}
