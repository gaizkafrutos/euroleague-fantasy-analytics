"use client";

/** Las listas cortas del mercado. En escritorio se ven todas; en el móvil, una
 *  a la vez con pestañas: seguidas ocupaban tres pantallas antes del explorador.
 *  El servidor pinta todas y el CSS esconde las demás en estrecho, así que
 *  siguen ahí para buscadores y sin JavaScript. */
import { useState, type ReactNode } from "react";

export interface Signal {
  key: string;
  /** Lo que dice la pestaña. */
  tab: string;
  content: ReactNode;
}

export default function Signals({ items }: { items: Signal[] }) {
  const [active, setActive] = useState(items[0]?.key);
  return (
    <>
      <div className="signal-tabs only-narrow" role="group" aria-label="Qué lista ver">
        {items.map((item) => (
          <button
            key={item.key}
            type="button"
            className="chip"
            aria-pressed={item.key === active}
            onClick={() => setActive(item.key)}
          >
            {item.tab}
          </button>
        ))}
      </div>
      <div className="signals">
        {items.map((item) => (
          <div key={item.key} className={`signal${item.key === active ? " is-active" : ""}`}>
            {item.content}
          </div>
        ))}
      </div>
    </>
  );
}
