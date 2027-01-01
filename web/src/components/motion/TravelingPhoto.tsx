"use client";

/** La foto del jugador viaja de la lista a su ficha, y el escudo, de Equipos al
 *  club. El nombre de la transición se pone al tocar y no antes: un mismo
 *  jugador sale varias veces en Mercado, y dos elementos con el mismo nombre
 *  anulan la transición entera. El destino lo lleva puesto en el CSS. */
import { useEffect } from "react";

const TRIPS = [
  { link: 'a[href^="/jugador/"]', name: "foto-jugador", target: ".ficha-portrait img" },
  { link: 'a[href^="/equipos/"]', name: "escudo-club", target: ".eq-hero-crest" },
];

export function markTraveler(from: Element) {
  for (const { link, name, target } of TRIPS) {
    const row = from.closest("tr, li, .tok, .eq-row, .market-row");
    const anchor = from.closest(link) ?? (row?.matches(link) ? row : row?.querySelector(link));
    if (!anchor || document.querySelector(target)) continue;
    const photo = (anchor.querySelector("img") ?? row?.querySelector("img")) as HTMLElement | null;
    if (!photo) return;
    document.querySelectorAll<HTMLElement>("[data-viaja]").forEach((old) => {
      old.style.viewTransitionName = "";
      delete old.dataset.viaja;
    });
    photo.dataset.viaja = name;
    photo.style.viewTransitionName = name;
    return;
  }
}

export default function TravelingPhoto() {
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return;
      const anchor = (event.target as Element | null)?.closest?.("a[href]");
      if (anchor) markTraveler(anchor);
    };
    // En captura: antes de que el enlace empiece a navegar.
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);
  return null;
}
