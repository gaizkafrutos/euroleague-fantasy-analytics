"use client";

/** Dirección B · La presentación. Un jugador cada vez, a pantalla completa. */
import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";

import { Barra, Lupa, ORDENES, PUESTOS, n1, useFichados, useLista, type Datos } from "./comun";

export default function Cartel({ decisiones, lista, jornada }: Datos) {
  const [i, setI] = useState(0);
  const [sel, setSel] = useState(0);
  const carril = useRef<HTMLDivElement>(null);
  const buscar = useRef<HTMLInputElement>(null);
  const { tiene, cambiar } = useFichados();
  const l = useLista(lista);
  const d = decisiones[i];
  const f = d.filas[sel] ?? d.filas[0];

  useEffect(() => {
    const el = carril.current;
    if (!el) return;
    const ver = new IntersectionObserver(
      (es) => es.forEach((e) => e.isIntersecting && setSel(Number((e.target as HTMLElement).dataset.k))),
      { root: el, threshold: 0.6 },
    );
    el.querySelectorAll("[data-k]").forEach((x) => ver.observe(x));
    return () => ver.disconnect();
  }, [i]);

  return (
    <>
      <section className="b-escena" style={{ "--club": f.color, "--sobre": f.sobre } as CSSProperties}>
        <header className="b-top">
          <b>HoopIQ</b>
          <span>J{jornada}</span>
          <button type="button" aria-label="Buscar jugador" onClick={() => buscar.current?.focus()}><Lupa /></button>
        </header>
        <div className="b-tabs" role="group" aria-label="Qué quieres decidir">
          {decisiones.map((x, k) => (
            <button key={x.key} type="button" aria-pressed={k === i} onClick={(e) => { setI(k); setSel(0); e.currentTarget.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" }); }}>
              {x.corto}
            </button>
          ))}
        </div>
        <h1 className="b-titulo">{d.titulo}</h1>
        <div className="b-carril" ref={carril} tabIndex={0} role="group" aria-label="Jugadores: desliza para pasar al siguiente" key={d.key}>
          {d.filas.map((p, k) => (
            <article key={p.id} data-k={k} className={k === sel ? "is-on" : undefined}>
              <p className="b-fondo" aria-hidden style={{ fontSize: `${Math.min(150, 680 / Math.max(4, p.apellido.length))}px` }}>{p.apellido}</p>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className={p.foto ? "b-foto" : "b-escudo"} src={p.foto ?? p.escudo ?? ""} alt="" loading={k > 1 ? "lazy" : "eager"} />
            </article>
          ))}
        </div>
        <div className="b-banda" key={f.id}>
          <div className="b-quien">
            <Link href={`/jugador/${f.id}`}>{f.completo}</Link>
            <span>{f.clubCorto} · {f.puesto} · {f.rival}</span>
          </div>
          <dl>
            <div><dt>{d.unidad}</dt><dd>{n1(f.valor)}</dd></div>
            <div><dt>créditos</dt><dd>{n1(f.precio)}</dd></div>
            <div className="es-clave"><dt>{d.key === "fichar" ? "sobre lo normal" : d.key === "minutos" ? "de más" : d.key === "capitan" ? "de capitán" : d.key === "suben" ? "de subir" : "de ganar"}</dt><dd>{f.sello.replace(/^(gana|sube): |( min| de capitán)$/g, "")}</dd></div>
          </dl>
          <button type="button" className={tiene(f.id) ? "is-in" : undefined} onClick={() => cambiar(f.id)}>{tiene(f.id) ? "En tu equipo" : "Fichar"}</button>
        </div>
        <div className="b-progreso" aria-hidden><i style={{ transform: `translateX(${sel * 100}%)`, width: `${100 / d.filas.length}%` }} /></div>
      </section>

      <section className="b-lista">
        <h2>El mercado</h2>
        <input ref={buscar} type="search" placeholder="Nombre o club" aria-label="Buscar en la lista" value={l.texto} onChange={(e) => l.setTexto(e.target.value)} />
        <div className="b-filtros">
          <select aria-label="Puesto" value={l.puesto} onChange={(e) => l.setPuesto(e.target.value)}>{PUESTOS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
          <select aria-label="Ordenar por" value={l.orden} onChange={(e) => l.setOrden(e.target.value as "puntos")}>{ORDENES.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
        </div>
        <ol>
          {l.filas.slice(0, 25).map((p) => (
            <li key={p.id} style={{ "--club": p.color } as CSSProperties}>
              <Link href={`/jugador/${p.id}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <span className="b-mini">{p.mini ? <img src={p.mini} alt="" loading="lazy" /> : null}</span>
                <span className="b-nombre"><b>{p.apellido}</b><small>{p.clubCorto} · {n1(p.precio)} cr</small></span>
                <strong>{n1(p.puntos)}</strong>
              </Link>
            </li>
          ))}
        </ol>
      </section>
      <Barra />
    </>
  );
}
