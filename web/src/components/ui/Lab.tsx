"use client";

/** Solo en la vista previa (`layout.tsx`): deja probar sobre la web entera lo que
 *  está por decidir. Se apunta en <html> y el CSS hace el resto. Se borra en
 *  cuanto Gaizka elija. */
import { useEffect, useState } from "react";

import { LAB_STORE as STORE } from "@/lib/lab";

const CHOICES: Array<{ key: string; title: string; options: Array<[value: string, name: string]> }> = [
  { key: "color", title: "Colores", options: [["", "Noche"], ["dia", "Día"], ["hielo", "Hielo"], ["prensa", "Prensa"], ["voltio", "Voltio"]] },
  { key: "mov", title: "Burbujas de la ficha", options: [["", "Las dos cosas"], ["burbujas", "Solo flotan"], ["aro", "Solo el aro"]] },
];

/** La barra del navegador del móvil va a juego con la paleta. */
function paintBar() {
  const color = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim();
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", color);
}

export default function Lab() {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<Record<string, string>>({});

  useEffect(() => {
    setPicked(JSON.parse(localStorage.getItem(STORE) ?? "{}"));
    paintBar();
  }, []);

  function choose(key: string, value: string) {
    const next = { ...picked, [key]: value };
    if (!value) delete next[key];
    setPicked(next);
    localStorage.setItem(STORE, JSON.stringify(next));
    if (value) document.documentElement.dataset[key] = value;
    else delete document.documentElement.dataset[key];
    paintBar();
  }

  return (
    <div className="lab">
      {open ? (
        <div className="lab-panel" role="group" aria-label="Pruebas">
          {CHOICES.map(({ key, title, options }) => (
            <fieldset key={key}>
              <legend>{title}</legend>
              {options.map(([value, name]) => (
                <button key={value} type="button" aria-pressed={(picked[key] ?? "") === value} onClick={() => choose(key, value)}>
                  {name}
                </button>
              ))}
            </fieldset>
          ))}
        </div>
      ) : null}
      <button type="button" className="lab-open" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? "Cerrar" : "Pruebas"}
      </button>
    </div>
  );
}
