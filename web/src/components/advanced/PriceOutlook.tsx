/** ¿Sube o baja de precio?
 *
 *  Una sola línea de puntos fantasy con tres marcas encima: el rango probable
 *  de su puntuación (percentiles 25–75), su proyección y el umbral con el que
 *  el precio no se mueve. Si el punto queda a la derecha del umbral, sube.
 *
 *  Es una gráfica de bala (Few) en horizontal: se lee en un segundo y cabe en
 *  un móvil. HTML y no SVG a propósito: el texto conserva su tamaño real a
 *  cualquier ancho, en vez de encogerse con un viewBox.
 */
import type { CSSProperties } from "react";

import Arrow from "@/components/ui/Arrow";
import { credits, num, percent, signed } from "@/lib/format";
import type { Outlook } from "@/lib/types";

interface Props {
  outlook: Outlook;
  projection: number;
  price: number;
  /** De baja: la proyección no se va a cumplir esta jornada. */
  out?: boolean;
}

/** El letrero va centrado en su marca; cerca de un extremo se corre hacia dentro,
 *  que en el móvil se salía de la pantalla. */
function labelShift(place: string) {
  const x = parseFloat(place);
  return `${x > 80 || x < 20 ? -x : -50}% 0`;
}

export default function PriceOutlook({ outlook, projection, price, out = false }: Props) {
  const { breakEven, floor, ceiling, riseProb, expectedChange } = outlook;
  const lo = Math.min(0, floor, breakEven) - 2;
  const hi = Math.max(ceiling, breakEven, projection) * 1.12 + 2;
  const at = (value: number) => `${((value - lo) / (hi - lo)) * 100}%`;
  const rises = expectedChange >= 0.05;
  const falls = expectedChange <= -0.05;
  const change = Math.round(expectedChange * 10) / 10;

  const summary =
    `Proyecta ${num(projection)} puntos (rango probable ${num(floor)}–${num(ceiling)}); ` +
    `necesita ${num(breakEven)} para mantener sus ${credits(price)}. ` +
    `Probabilidad de superarlo: ${percent(riseProb)}.`;

  return (
    <div className={`outlook${rises && !out ? " is-up" : falls || out ? " is-down" : ""}`}>
      {out ? (
        <p className="outlook-headline">De baja: no puntúa y su precio lo notará.</p>
      ) : (
        <dl className="cifras">
          <div>
            <dt>créditos, si cumple</dt>
            <dd>
              {rises || falls ? <Arrow up={rises} /> : null} {change ? signed(change) : "0"}
            </dd>
          </div>
          <div>
            <dt>de subir</dt>
            <dd>{percent(riseProb)}</dd>
          </div>
        </dl>
      )}

      <figure className="outlook-figure" aria-label={summary}>
        <div className="outlook-track" aria-hidden>
          <span className="outlook-side is-down" style={{ width: at(breakEven) }} />
          <span
            className="outlook-band"
            style={{ left: at(floor), width: `calc(${at(ceiling)} - ${at(floor)})` } as CSSProperties}
            title={`Rango probable: ${num(floor)}–${num(ceiling)} puntos`}
          />
          <span className="outlook-threshold" style={{ left: at(breakEven) }}>
            <b className="num">{num(breakEven)}</b>
            <i style={{ translate: labelShift(at(breakEven)) }}>para no bajar</i>
          </span>
          <span
            className={`outlook-dot${out ? " is-out" : ""}`}
            style={{ left: at(projection) }}
            title={`Proyección: ${num(projection)} puntos`}
          >
            <b className="num">{num(projection)}</b>
          </span>
        </div>
        <div className="outlook-scale" aria-hidden>
          <span>← baja</span>
          <span>sube →</span>
        </div>
      </figure>

    </div>
  );
}
