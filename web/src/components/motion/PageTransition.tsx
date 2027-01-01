"use client";

/** Cambio de página. Lo ponen las plantillas (`template.tsx`), que se montan de
 *  nuevo en cada navegación; en el `layout` no habría entrada ni salida. El
 *  movimiento está en `page-move.ts`. */
import { useLayoutEffect, useRef, type ReactNode } from "react";

import { pageEnters, pageLeaves } from "./page-move";

export default function PageTransition({ children }: { children: ReactNode }) {
  const page = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = page.current;
    if (!node) return;
    pageEnters(node);
    return () => pageLeaves(node);
  }, []);
  return (
    <div className="pagina" ref={page}>
      {children}
    </div>
  );
}
