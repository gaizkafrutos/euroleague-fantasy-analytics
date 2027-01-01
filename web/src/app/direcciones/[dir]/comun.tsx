"use client";

import { useState } from "react";

import { NavIcon, TAB_ITEMS } from "@/components/ui/nav-items";
import { fold } from "@/lib/search";

import type { Decision, Fila } from "../datos";

export interface Datos {
  decisiones: Decision[];
  lista: Fila[];
  jornada: number;
}

export const n1 = (v: number) => v.toFixed(1).replace(".", ",");

/** Fichajes de mentira: en las pruebas no se toca el equipo de verdad. */
export function useFichados() {
  const [ids, setIds] = useState<number[]>([]);
  return {
    tiene: (id: number) => ids.includes(id),
    cambiar: (id: number) => setIds((x) => (x.includes(id) ? x.filter((i) => i !== id) : [...x, id])),
  };
}

export function useLista(lista: Fila[]) {
  const [texto, setTexto] = useState("");
  const [puesto, setPuesto] = useState("");
  const [orden, setOrden] = useState<"puntos" | "mas" | "precio">("puntos");
  const mas = (f: Fila) => (f.normal === null ? -99 : f.puntos - f.normal);
  const filas = lista
    .filter((f) => (!puesto || f.puesto === puesto) && (!texto || fold(`${f.completo} ${f.clubCorto}`).includes(fold(texto))))
    .sort((a, b) => (orden === "puntos" ? b.puntos - a.puntos : orden === "mas" ? mas(b) - mas(a) : b.precio - a.precio));
  return { filas, texto, setTexto, puesto, setPuesto, orden, setOrden };
}

export const PUESTOS = [["", "Todos"], ["Base", "Bases"], ["Alero", "Aleros"], ["Pívot", "Pívots"]] as const;
export const ORDENES = [["puntos", "Puntos"], ["mas", "Por encima"], ["precio", "Precio"]] as const;

export function Barra() {
  return (
    <nav className="d-nav" aria-label="Navegación de la prueba">
      {TAB_ITEMS.map((item) => (
        <span key={item.href} className={item.href === "/mercado" ? "is-on" : undefined}>
          <NavIcon name={item.icon} />
          {item.short}
        </span>
      ))}
    </nav>
  );
}

export function Lupa() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="M15.5 15.5 21 21" />
    </svg>
  );
}
