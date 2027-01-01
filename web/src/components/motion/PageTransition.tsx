import { ViewTransition, type ReactNode } from "react";

/** Cambio de página. Lo ponen las plantillas (`template.tsx`), que se montan de
 *  nuevo en cada navegación; en el `layout` no habría entrada ni salida.
 *
 *  Por defecto se avanza (entra por la derecha). Solo los enlaces que vuelven
 *  llevan `transitionTypes={["atras"]}`. Con el botón atrás del navegador React
 *  no anima, a propósito: así recupera al instante el scroll y los filtros.
 *  El movimiento está en `styles/14-movimiento.css`. */
const MOVE = { atras: "atras", default: "avanza" };

export default function PageTransition({ children }: { children: ReactNode }) {
  return (
    <ViewTransition enter={MOVE} exit={MOVE} default="none">
      <div className="pagina">{children}</div>
    </ViewTransition>
  );
}
