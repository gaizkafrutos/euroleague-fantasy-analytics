"use client";

/** Mercado, dirección «La presentación». Una sola baraja vista de dos maneras:
 *  de cerca, un jugador a pantalla completa; de lejos, todos como cromos. Lo que
 *  ordena la baraja es la decisión elegida arriba, así que pasar de una vista a
 *  otra no cambia de lista: solo de distancia. */
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { flushSync } from "react-dom";

import { NavIcon, TAB_ITEMS } from "@/components/ui/nav-items";
import { fold } from "@/lib/search";

import type { Ficha } from "@/lib/deck";

const n1 = (v: number | null) => (v === null ? "–" : v.toFixed(1).replace(".", ","));
const sig = (v: number | null) => (v === null ? "–" : `${v >= 0 ? "+" : "−"}${n1(Math.abs(v))}`);
const pc = (v: number | null) => (v === null ? "–" : `${Math.round(v * 100)}%`);

interface Decision {
  key: string;
  nombre: string;
  /** Qué ordena la baraja, en palabras. */
  orden: string;
  valor: (f: Ficha) => number;
  cifras: (f: Ficha) => Array<[string, string]>;
  /** La cifra del cromo: la misma que ordena. */
  cromo: (f: Ficha) => string;
}

const DECISIONES: Decision[] = [
  {
    key: "fichar", nombre: "Fichar", orden: "Puntos por encima de lo normal a su precio",
    valor: (f) => f.mas ?? -99, cromo: (f) => sig(f.mas),
    cifras: (f) => [[n1(f.puntos), "puntos"], [n1(f.precio), "créditos"], [sig(f.mas), "sobre lo normal"]],
  },
  {
    key: "capitan", nombre: "Capitán", orden: "Puntos que proyectan; el capitán cuenta doble",
    valor: (f) => f.puntos, cromo: (f) => n1(f.puntos),
    cifras: (f) => [[n1(f.puntos), "puntos"], [n1(f.puntos * 2), "de capitán"], [n1(f.precio), "créditos"]],
  },
  {
    key: "entrenador", nombre: "Entrenador", orden: "Puntos que proyectan, según sus opciones de ganar",
    valor: (f) => f.puntos, cromo: (f) => n1(f.puntos),
    cifras: (f) => [[n1(f.puntos), "puntos"], [n1(f.precio), "créditos"], [pc(f.prob), "de ganar"]],
  },
  {
    key: "suben", nombre: "Suben", orden: "Opciones de que suba su precio",
    valor: (f) => f.prob ?? -1, cromo: (f) => pc(f.prob),
    cifras: (f) => [[n1(f.puntos), "puntos"], [n1(f.precio), "créditos"], [pc(f.prob), "de subir"]],
  },
  {
    key: "minutos", nombre: "Minutos", orden: "Minutos que ha ganado en los últimos partidos",
    valor: (f) => f.masMinutos ?? -99, cromo: (f) => sig(f.masMinutos),
    cifras: (f) => [[n1(f.minutos), "minutos"], [sig(f.masMinutos), "más que antes"], [n1(f.precio), "créditos"]],
  },
];

const PUESTOS = ["Base", "Alero", "Pívot"];

interface Props {
  jugadores: Ficha[];
  entrenadores: Ficha[];
  jornada: number;
}

export default function Escenario({ jugadores, entrenadores, jornada }: Props) {
  const [cual, setCual] = useState(0);
  const [sel, setSel] = useState(0);
  const [todos, setTodos] = useState(false);
  const [puesto, setPuesto] = useState("");
  const [texto, setTexto] = useState("");
  const [mios, setMios] = useState<number[]>([]);
  const carril = useRef<HTMLDivElement>(null);
  const campo = useRef<HTMLInputElement>(null);
  const d = DECISIONES[cual];

  const baraja = useMemo(() => {
    const base = d.key === "entrenador" ? entrenadores : jugadores;
    const q = fold(texto.trim());
    return base
      .filter((f) => (d.key === "entrenador" || !puesto || f.puesto === puesto) && (!q || fold(`${f.completo} ${f.club}`).includes(q)))
      .sort((a, b) => Number(b.ok) - Number(a.ok) || d.valor(b) - d.valor(a));
  }, [d, entrenadores, jugadores, puesto, texto]);
  const f = baraja[Math.min(sel, baraja.length - 1)];

  // El jugador que queda en el centro es el elegido.
  useEffect(() => {
    const el = carril.current;
    if (!el || todos) return;
    let espera = 0;
    const alBajar = () => {
      cancelAnimationFrame(espera);
      espera = requestAnimationFrame(() => {
        const ancho = el.firstElementChild?.getBoundingClientRect().width ?? 1;
        setSel(Math.max(0, Math.round(el.scrollLeft / ancho)));
      });
    };
    el.addEventListener("scroll", alBajar, { passive: true });
    return () => {
      cancelAnimationFrame(espera);
      el.removeEventListener("scroll", alBajar);
    };
  }, [todos, baraja]);

  function irA(k: number, suave = true) {
    const el = carril.current;
    const ancho = el?.firstElementChild?.getBoundingClientRect().width ?? 0;
    el?.scrollTo({ left: ancho * k, behavior: suave ? "smooth" : "instant" });
  }

  /** Cambia de distancia. La foto elegida viaja de una vista a la otra. */
  function alejar(abrir: boolean, k = sel, alAcabar?: () => void) {
    const cambiar = () => {
      flushSync(() => {
        setSel(k);
        setTodos(abrir);
      });
      if (abrir) document.getElementById(`cromo-${baraja[k]?.id}`)?.scrollIntoView({ block: "center", behavior: "instant" });
      else {
        window.scrollTo({ top: 0, behavior: "instant" });
        irA(k, false);
      }
      alAcabar?.();
    };
    const quieto = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!alAcabar && !quieto && "startViewTransition" in document) {
      if (!abrir) flushSync(() => setSel(k));
      document.startViewTransition(cambiar);
    } else cambiar();
  }

  function elegirDecision(k: number, boton: HTMLElement) {
    setCual(k);
    setSel(0);
    irA(0, false);
    if (todos) window.scrollTo({ top: 0, behavior: "instant" });
    boton.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
  }

  const fichado = f ? mios.includes(f.id) : false;
  const color = { "--club": todos || !f ? "#0a0a0b" : f.color, "--sobre": todos || !f ? "#fff" : f.tinta } as CSSProperties;

  return (
    <div className={`es${todos ? " es-todos" : ""}`} style={color}>
      <div className="es-alto">
        <header className="es-top">
          <b>HoopIQ</b>
          <span>Jornada {jornada}</span>
          {todos ? (
            <button type="button" className="es-volver" onClick={() => { setTexto(""); alejar(false, texto ? 0 : sel); }}>Cerrar</button>
          ) : (
            // Con el foco dentro del mismo toque, el iPhone saca el teclado.
            <button type="button" aria-label="Buscar jugador" onClick={() => alejar(true, sel, () => campo.current?.focus({ preventScroll: true }))}>
              <Lupa />
            </button>
          )}
        </header>
        <div className="es-tabs" role="group" aria-label="Qué quieres decidir">
          {DECISIONES.map((x, k) => (
            <button key={x.key} type="button" aria-pressed={k === cual} onClick={(e) => elegirDecision(k, e.currentTarget)}>{x.nombre}</button>
          ))}
        </div>
        {todos ? (
          <div className="es-filtro">
            <input ref={campo} type="search" placeholder="Nombre o club" aria-label="Buscar por nombre o club" value={texto} onChange={(e) => { setTexto(e.target.value); setSel(0); }} />
            {d.key !== "entrenador" ? (
              <div role="group" aria-label="Puesto">
                {PUESTOS.map((p) => (
                  <button key={p} type="button" aria-pressed={p === puesto} onClick={() => { setPuesto(p === puesto ? "" : p); setSel(0); }}>{p}</button>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {todos ? (
        <>
          <p className="es-orden">{d.orden}</p>
          <ol className="es-cromos">
            {baraja.map((p, k) => (
              <li key={p.id} id={`cromo-${p.id}`} style={{ "--club": p.color, "--sobre": p.tinta } as CSSProperties}>
                <button type="button" onClick={() => alejar(false, k)} aria-label={`${p.completo}, ${d.cromo(p)}, ${n1(p.precio)} créditos${p.duda ? ", en duda o baja" : ""}`}>
                  <span className="es-cifra">{d.cromo(p)}</span>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.cromo ?? p.escudo ?? ""} className={p.cromo ? undefined : "es-escudo"} alt="" loading="lazy" style={k === sel ? { viewTransitionName: "elegido" } : undefined} />
                  <span className="es-nombre"><b>{p.apellido}</b><small>{n1(p.precio)} cr{p.duda ? " · duda" : ""}</small></span>
                </button>
              </li>
            ))}
          </ol>
          {baraja.length ? null : <p className="es-nadie">Nadie con «{texto}».</p>}
        </>
      ) : f ? (
        <>
          <div className="es-carril" ref={carril} tabIndex={0} role="group" aria-label={`${d.orden}. Desliza para pasar de jugador`}>
            {baraja.map((p, k) => (
              <article key={p.id} className={k === sel ? "is-on" : undefined} aria-hidden={k !== sel}>
                {Math.abs(k - sel) <= 3 ? (
                  <>
                    <p className="es-fondo" aria-hidden style={{ "--letras": Math.max(4, p.apellido.length) } as CSSProperties}>{p.apellido}</p>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.cartel ?? p.escudo ?? ""} className={p.cartel ? "es-foto" : "es-insignia"} alt="" style={k === sel ? { viewTransitionName: "elegido" } : undefined} />
                  </>
                ) : null}
              </article>
            ))}
          </div>
          <div className="es-banda">
            <div className="es-quien">
              <Link href={`/jugador/${f.id}`}>{f.completo}</Link>
              <span>{f.club} · {f.puesto} · {f.rival}</span>
            </div>
            <dl>{d.cifras(f).map(([v, t]) => <div key={t}><dt>{t}</dt><dd>{v}</dd></div>)}</dl>
            <button type="button" className={`es-fichar${fichado ? " is-in" : ""}`} onClick={() => setMios((x) => (fichado ? x.filter((i) => i !== f.id) : [...x, f.id]))}>
              {fichado ? "En tu equipo" : "Fichar"}
            </button>
            <div className="es-tira">
              {baraja.slice(sel + 1, sel + 6).map((p, j) => (
                <button key={p.id} type="button" aria-label={`Ir a ${p.completo}`} style={{ "--club": p.color } as CSSProperties} onClick={() => irA(sel + 1 + j)}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.cromo ?? p.escudo ?? ""} className={p.cromo ? undefined : "es-escudo"} alt="" />
                </button>
              ))}
              <button type="button" className="es-ver" onClick={() => alejar(true)}>
                <b>Todos</b><span>{baraja.length}</span>
              </button>
            </div>
          </div>
        </>
      ) : null}

      <nav className="es-nav" aria-label="Navegación de la prueba">
        {TAB_ITEMS.map((item) => (
          <span key={item.href} className={item.href === "/mercado" ? "is-on" : undefined}><NavIcon name={item.icon} />{item.short}</span>
        ))}
      </nav>
    </div>
  );
}

function Lupa() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <circle cx="10.5" cy="10.5" r="6.5" /><path d="M15.5 15.5 21 21" />
    </svg>
  );
}
