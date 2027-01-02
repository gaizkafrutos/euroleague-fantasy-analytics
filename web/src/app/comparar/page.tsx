/** Comparar: dos jugadores frente a frente y un veredicto.
 *
 *  La pregunta que más se hace en un fantasy no es "¿es bueno?", es "¿este o
 *  aquel?". La ficha contesta la primera; esto, la segunda. La selección vive
 *  en la URL (`?ids=1,2`) para poder compartir el duelo.
 */
import { Suspense } from "react";

import Comparator from "@/components/compare/Comparator";
import { clubColor } from "@/lib/club-colors";
import { compareIndex, roundDuels } from "@/lib/compare";
import { pageMeta } from "@/lib/page-meta";
import { POSTER_LETTER, POSTER_WIDTHS } from "@/lib/poster";

export const metadata = pageMeta(
  "Comparar jugadores",
  "Dos jugadores del EuroLeague Fantasy Challenge frente a frente: quién proyecta más, quién rinde más por crédito y a cuál fichar.",
);

const index = compareIndex();

/** La página es estática y no sabe a quién se compara hasta que arranca React.
 *  Este guion lo mira antes: pinta el escenario en el hueco de espera con el
 *  mismo marcado que `Corner` y pide los datos. Sin él, en un móvil lento la
 *  foto tardaba tres segundos. */
const roster = index.map((entry) => [entry.id, entry.surname, entry.code, entry.photo ? 1 : 0].join(":")).join("|");
const colors = Object.fromEntries([...new Set(index.map((entry) => entry.code))].map((code) => [code, Object.values(clubColor(code))]));
const EARLY = `(function(){var ids=(new URLSearchParams(location.search).get("ids")||"").split(",").filter(function(id){return /^\\d+$/.test(id)});
if(!ids.length)return;var l=document.createElement("link");l.rel="preload";l.as="fetch";l.crossOrigin="anonymous";l.fetchPriority="low";l.href="/comparar/datos";document.head.appendChild(l);
if(ids.length>2)return;var who={},C=${JSON.stringify(colors)},W=${JSON.stringify(POSTER_WIDTHS)},halves=document.querySelectorAll(".duel-wait .corner");
${JSON.stringify(roster)}.split("|").forEach(function(r){r=r.split(":");who[r[0]]=r});
ids.forEach(function(id,i){var r=who[id],h=halves[i];if(!r||!h)return;var c=C[r[2]],w=0;r[1].toUpperCase().split("").forEach(function(x){w+=W[x]||${POSTER_LETTER}});
h.style.setProperty("--a",c[0]);h.style.setProperty("--tinta",c[1]);h.style.setProperty("--ancho",w.toFixed(2));
var b=document.createElement("b");b.className="corner-name";b.textContent=r[1];h.appendChild(b);
if(r[3]==="1"){var m=new Image();m.alt="";m.fetchPriority="high";m.src="/carteles/"+id+".webp";h.appendChild(m)}});
document.documentElement.classList.add("duelo-pintado")})()`.replace(/<\//g, "<\\/");

export default function ComparePage() {
  return (
    <>
      {/* useSearchParams necesita un límite de Suspense en una página estática. */}
      <Suspense
        fallback={
          <div className="duel-wait" suppressHydrationWarning>
            <h1 className="sr-only">Comparar jugadores</h1>
            <span className="corner is-a" suppressHydrationWarning />
            <span className="corner is-b" suppressHydrationWarning />
          </div>
        }
      >
        <Comparator index={index} duels={roundDuels()} />
      </Suspense>
      <script dangerouslySetInnerHTML={{ __html: EARLY }} />
      <noscript>
        <p className="duel-noscript">Para comparar jugadores hace falta JavaScript, y este navegador lo tiene apagado.</p>
      </noscript>
    </>
  );
}
