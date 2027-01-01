/** Las secciones, en un solo sitio: las usan la cabecera y la barra inferior
 *  del móvil, y tienen que decir exactamente lo mismo. */

export interface NavItem {
  href: string;
  label: string;
  /** Etiqueta corta para la barra del móvil. */
  short: string;
  icon?: "market" | "squad" | "compare" | "teams" | "accuracy";
}

export const NAV_ITEMS: NavItem[] = [
  { href: "/mercado", label: "Mercado", short: "Mercado", icon: "market" },
  { href: "/mi-equipo", label: "Mi equipo", short: "Mi equipo", icon: "squad" },
  { href: "/equipos", label: "Equipos", short: "Equipos", icon: "teams" },
  { href: "/comparar", label: "Comparar", short: "Comparar", icon: "compare" },
  // Lo publicado frente a lo que pasó: la prueba de que las cifras valen algo.
  { href: "/acierta", label: "Acierto", short: "Acierto", icon: "accuracy" },
  { href: "/metodologia", label: "Metodología", short: "Método" },
];

/** La barra del móvil lleva cinco: con seis, cada zona táctil medía 62 px y las
 *  etiquetas se tocaban. A Metodología se llega desde Acierto (que se marca
 *  como sección actual) y desde el pie. */
export const TAB_ITEMS = NAV_ITEMS.filter((item) => item.icon);

export function NavIcon({ name }: { name: NavItem["icon"] }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {name === "market" ? (
        <>
          <path d="M4 20V13.5" />
          <path d="M10 20V8.5" />
          <path d="M16 20V4.5" />
          <path d="M21 20H3" />
        </>
      ) : null}
      {name === "squad" ? (
        <>
          <circle cx="12" cy="8.2" r="3.4" />
          <path d="M5 20c0-3.6 3.1-5.8 7-5.8s7 2.2 7 5.8" />
        </>
      ) : null}
      {name === "compare" ? (
        <>
          <path d="M12 4v16M7 20h10M5 7h14" />
          <path d="M5 7l-2.6 5.4a2.6 2.6 0 0 0 5.2 0z" />
          <path d="M19 7l-2.6 5.4a2.6 2.6 0 0 0 5.2 0z" />
        </>
      ) : null}
      {name === "teams" ? (
        <>
          <path d="M12 3.2 19 6v5.4c0 4.1-2.8 7.5-7 9.4-4.2-1.9-7-5.3-7-9.4V6z" />
          <path d="M9.4 12.1l1.8 1.8 3.4-3.6" />
        </>
      ) : null}
      {name === "accuracy" ? (
        <>
          <circle cx="12" cy="12" r="8.4" />
          <circle cx="12" cy="12" r="4.2" />
          <path d="M12 12h.01" />
        </>
      ) : null}
    </svg>
  );
}

/** Las secciones van en fila: ir a una que queda a la izquierda es volver. Desde
 *  una ficha, su propia sección también es volver. */
export function sectionMove(href: string, pathname: string): string[] | undefined {
  const from = NAV_ITEMS.findIndex((item) => isCurrent(item.href, pathname));
  const to = NAV_ITEMS.findIndex((item) => item.href === href);
  return from >= to && from !== -1 ? ["atras"] : undefined;
}

/** ¿Este enlace corresponde a la ruta actual?
 *
 *  Las fichas de jugador cuelgan del mercado: se llega a ellas desde ahí y no
 *  tienen entrada propia en la navegación. Antes colgaban de `/`, que era el
 *  mercado; ahora `/` es la portada y no aparece en la barra. */
export function isCurrent(href: string, pathname: string): boolean {
  if (href === "/mercado") return pathname.startsWith("/mercado") || pathname.startsWith("/jugador");
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}
