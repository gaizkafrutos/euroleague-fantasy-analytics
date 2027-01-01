"use client";

/** La foto en el centro y sus medias flotando alrededor.
 *
 *  El aro de cada burbuja se llena según a cuántos de su puesto supera, y la bola
 *  lo recorre hasta ahí: el movimiento repite el dato. Al tocar una, se lee con
 *  palabras. Cómo se mueven lo decide `data-mov` en <html> (`18-ficha.css`); aquí
 *  solo se para: con el botón, y al salir de la pantalla. */
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

export interface Bubble {
  key: string;
  label: string;
  shown: string;
  /** Parte del aro llena, de 0 a 1; sin ella no hay aro. */
  fill: number | null;
  /** Lo mismo, con palabras. */
  say: string;
}

const STILL = "efa-quieto";

export default function Bubbles({ items, hint, children }: { items: Bubble[]; hint: string | null; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [still, setStill] = useState(false);
  const [seen, setSeen] = useState(true);

  useEffect(() => {
    setStill(localStorage.getItem(STILL) === "1");
    const watch = new IntersectionObserver(([entry]) => setSeen(entry.isIntersecting));
    if (root.current) watch.observe(root.current);
    return () => watch.disconnect();
  }, []);

  function toggle() {
    setStill(!still);
    if (still) localStorage.removeItem(STILL);
    else localStorage.setItem(STILL, "1");
  }

  const half = Math.ceil(items.length / 2);
  const said = items.find((item) => item.key === picked)?.say ?? hint;
  return (
    <div className={`orbit${still ? " is-still" : ""}${seen ? "" : " is-away"}`} ref={root}>
      {children}
      {[items.slice(0, half), items.slice(half)].map((side, right) =>
        side.length ? (
          <ul key={right} className={right ? "is-right" : "is-left"}>
            {side.map((item, row) => (
              <li key={item.key} style={{ "--n": right * half + row, "--lleno": item.fill ?? 0 } as CSSProperties}>
                <button
                  type="button"
                  className="bubble"
                  aria-pressed={picked === item.key}
                  aria-label={item.say}
                  onClick={() => setPicked(picked === item.key ? null : item.key)}
                >
                  {/* Flota lo de dentro; lo que se pulsa está quieto. */}
                  <span className="bubble-float">
                    {item.fill === null ? null : (
                      <>
                        <svg viewBox="0 0 100 100" aria-hidden>
                          <circle cx="50" cy="50" r="45" pathLength="100" />
                          <circle cx="50" cy="50" r="45" pathLength="100" className="is-full" />
                        </svg>
                        <i aria-hidden />
                      </>
                    )}
                    <b>{item.shown}</b>
                    <small>{item.label}</small>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : null,
      )}
      {items.length ? (
        <div className="orbit-foot">
          <p role="status">{said}</p>
          <button type="button" className="orbit-stop" onClick={toggle} aria-label={still ? "Mover las burbujas" : "Parar las burbujas"}>
            <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden>
              <path d={still ? "M4 2.5v11l9-5.5z" : "M4 2.5h3v11H4zM9 2.5h3v11H9z"} fill="currentColor" />
            </svg>
          </button>
        </div>
      ) : null}
    </div>
  );
}
