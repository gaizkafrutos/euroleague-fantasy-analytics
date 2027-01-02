/** Qué hace Safari con cada manera de volver al blanco, y si el teclado pierde letras en un campo sin nada. */
import { writeFileSync } from "node:fs";
import { OUT, WEB, context, end, js, open, shot, tap, type, wait } from "./iphone-safari.mjs";
const notes = []; const note = (...w) => { notes.push(w.map((x) => typeof x === "string" ? x : JSON.stringify(x)).join(" ")); console.log(notes.at(-1)); writeFileSync(`${OUT}/notas.txt`, notes.join("\n")); };
const SET = `const set = (c, h = c) => { const m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute("content", c); document.querySelector("header").style.background = h; };`;
const WAYS = {
  hex: `${SET} set("#ffffff")`, rgb: `${SET} set("rgb(255, 255, 255)")`, fefefe: `${SET} set("#fefefe")`, fdfdfd: `${SET} set("#fdfdfd")`, f8: `${SET} set("#f8f8f8")`,
  quitar: `document.querySelector('meta[name="theme-color"]').remove(); document.querySelector("header").style.background = "#fff"`,
  nueva: `const m = document.querySelector('meta[name="theme-color"]'), n = m.cloneNode(); n.content = "#ffffff"; m.replaceWith(n); document.querySelector("header").style.background = "#fff"`,
  paso: `${SET} set("#fefefe"); setTimeout(() => set("#ffffff"), 600)`,
  solometa: `${SET} set("#ffffff", "rgb(173, 15, 39)")`, verde: `${SET} set("rgb(0, 100, 60)")`,
};
if (process.env.IOS === "18") for (const [name, way] of Object.entries(WAYS)) {
  await open("/franja.html", 1200);
  await js(`${SET} set("rgb(173, 15, 39)")`); await wait(1800); await shot(`${name}-a`);
  await context(WEB); await js(way); await wait(2500); await shot(`${name}-b`);
  note("hecho", name);
}
let lost = 0;
for (let k = 0; k < 20; k++) { await open("/franja.html", 700); await tap("campo"); await wait(1200); await type("real"); await wait(700); await context(WEB); const v = await js(`return document.querySelector("input").value`); if (v.toLowerCase() !== "real") lost++; note("campo solo", String(k), v); }
note("PERDIDAS campo solo", String(lost));
let slow = 0;
for (let k = 0; k < 12; k++) { await open(k % 2 ? "/mi-equipo" : "/equipos", 1500); const l = k % 2 ? "Buscar a quién fichar" : "Buscar jugador o equipo"; await js(`document.querySelector('button[aria-label="${l}"]').scrollIntoView({ block: "center", behavior: "instant" })`); await wait(400); await tap(l); await wait(1300); for (const c of "real") { await type(c); await wait(60); } await wait(700); await context(WEB); const v = await js(`return document.querySelector("dialog.sb-sheet input").value`); if (v.toLowerCase() !== "real") slow++; note("web, letra a letra", String(k), v); }
note("PERDIDAS web letra a letra", String(slow));
await end();
