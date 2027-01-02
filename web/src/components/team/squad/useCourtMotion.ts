"use client";

import { useLayoutEffect, useRef, type RefObject } from "react";

/** Cada jugador va de donde estaba a donde le toca. `remember` se llama justo
 *  antes de cambiar la plantilla; al pintarse la nueva, se mueven solos. Quien
 *  llega sale de donde se tocó (la fila del buscador) o cae en su sitio. */
export function useCourtMotion(root: RefObject<HTMLElement | null>, change: unknown) {
  const before = useRef<Map<string, DOMRect> | null>(null);

  function remember(id?: number) {
    const rects = new Map<string, DOMRect>();
    for (const node of root.current?.querySelectorAll<HTMLElement>(".tok[data-id]") ?? []) {
      const box = node.getBoundingClientRect();
      if (box.width) rects.set(node.dataset.id ?? "", box);
    }
    if (id !== undefined) {
      for (const node of document.querySelectorAll(`[data-fichar="${id}"] .avatar`)) {
        const box = node.getBoundingClientRect();
        if (box.width) rects.set(String(id), box);
      }
    }
    before.current = rects;
  }

  useLayoutEffect(() => {
    const old = before.current;
    before.current = null;
    if (!old || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let late = 0;
    for (const node of root.current?.querySelectorAll<HTMLElement>(".tok[data-id]") ?? []) {
      const to = node.getBoundingClientRect();
      if (!to.width) continue;
      const from = old.get(node.dataset.id ?? "");
      const timing = { duration: 320, easing: "cubic-bezier(0.32, 0.72, 0, 1)", fill: "backwards" } as const;
      if (!from) {
        node.animate([{ transform: "translateY(-36px)", opacity: 0 }, { transform: "none", opacity: 1 }], { ...timing, delay: late });
        late += 25;
      } else if (Math.abs(from.left - to.left) + Math.abs(from.top - to.top) > 1) {
        const scale = from.width / to.width;
        node.animate(
          [
            { transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${scale})`, transformOrigin: "0 0", zIndex: 5 },
            { transform: "none", transformOrigin: "0 0", zIndex: 5 },
          ],
          timing,
        );
      }
    }
  }, [change, root]);

  return remember;
}
