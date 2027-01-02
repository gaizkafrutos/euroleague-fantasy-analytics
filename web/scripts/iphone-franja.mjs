/** Qué hace que Safari (iOS 18) no vuelva al blanco. */
import { writeFileSync } from "node:fs";
import { OUT, S, WEB, call, context, end, js, open, shot, tap, wait } from "./iphone-safari.mjs";
const notes = []; const note = (...w) => { notes.push(w.map((x) => typeof x === "string" ? x : JSON.stringify(x)).join(" ")); console.log(notes.at(-1)); writeFileSync(`${OUT}/notas.txt`, notes.join("\n")); };
const SET = `const set = (c, h = c) => { document.querySelector('meta[name="theme-color"]').setAttribute("content", c); (document.querySelector(".masthead") ?? document.querySelector("header")).style.background = h; }; const W = "rgb(255, 255, 255)", url = (q) => history.replaceState(null, "", "?" + q);`;
const SOLA = {
  "url-despues": `set(W); setTimeout(() => url("a"), 200)`, "url-a-la-vez": `set(W); url("b")`, "url-antes": `url("c"); setTimeout(() => set(W), 60)`, "url-antes-300": `url("d"); setTimeout(() => set(W), 300)`,
  "url-y-empujon": `set(W); setTimeout(() => url("e"), 200); setTimeout(() => set("rgb(254, 255, 255)"), 600); setTimeout(() => set(W), 900)`, "push": `set(W); history.pushState(null, "", "?f")`, "alto": `set(W); document.body.style.height = "900px"; scrollTo(0, 0)`,
};
for (const [name, way] of Object.entries(SOLA)) {
  await open("/franja.html", 1200);
  await js(`${SET} set("rgb(173, 15, 39)")`); await wait(1800);
  await context(WEB); await js(`${SET} ${way}`); await wait(2800); await shot(`sola-${name}`);
}
const GO = `[...document.querySelectorAll(".mk button")].find((x) => x.innerText.trim().startsWith("Todos")).click();`;
const WEBS = {
  "tal-cual": GO, "sin-url": `history.replaceState = () => {}; ${GO}`, "sin-url-proto": `History.prototype.replaceState = () => {}; ${GO}`,
  "empujon-600": `${GO} setTimeout(() => set("rgb(254, 254, 254)"), 600)`, "empujon-1500": `${GO} setTimeout(() => set("rgb(254, 254, 254)"), 1500)`,
  "cabecera-sin-transicion": `document.querySelector(".masthead").style.transition = "none"; ${GO} setTimeout(() => set(W), 500)`,
};
for (const [name, way] of Object.entries(WEBS)) {
  await open("/mercado", 2500);
  await js(`window.__log = []; const t0 = performance.now(); new MutationObserver((l) => l.forEach((m) => __log.push([Math.round(performance.now() - t0), m.type, m.target.content ?? m.target.nodeName]))).observe(document.head, { childList: true, subtree: true, attributes: true }); ${SET} ${way}`);
  await wait(3200); await shot(`web-${name}`); await context(WEB);
  note(name, await js(`return [document.querySelector('meta[name="theme-color"]').content, location.search, window.__log]`));
}
await open("/mercado", 2500); await tap("Comparar", "Link"); await wait(3000); await shot("menu-comparar");
await end();
