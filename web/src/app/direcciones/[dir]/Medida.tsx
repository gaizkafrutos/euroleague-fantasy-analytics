"use client";

/** Dirección A · La medida. Todo jugador se mide en la misma regla. */
import Link from "next/link";
import { useRef, useState, type CSSProperties } from "react";

import { Barra, Lupa, ORDENES, PUESTOS, n1, useFichados, useLista, type Datos } from "./comun";

const ALTO = 215; // px aproximados del tope de la regla; el CSS lo ajusta a la pantalla

export default function Medida({ decisiones, lista, jornada }: Datos) {
  const [i, setI] = useState(0);
  const [sel, setSel] = useState(0);
  const [tocado, setTocado] = useState(false);
  const carril = useRef<HTMLDivElement>(null);
  const buscar = useRef<HTMLInputElement>(null);
  const { tiene, cambiar } = useFichados();
  const l = useLista(lista);
  const d = decisiones[i];
  const tope = Math.ceil(Math.max(...d.filas.map((f) => Math.max(f.valor, f.raya ?? 0))) / 5) * 5;
  const px = ALTO / tope;
  const elegido = d.filas[sel];
  const cambiarDecision = (k: number) => {
    setI(k);
    setSel(0);
    setTocado(true);
    carril.current?.scrollTo({ left: 0, behavior: "smooth" });
  };
  return (
    <>
      <header className="a-top">
        <b>Mercado</b>
        <span>Jornada {jornada}</span>
        <button type="button" aria-label="Buscar jugador" onClick={() => buscar.current?.focus()}>
          <Lupa />
        </button>
      </header>

      <div className="a-tabs" role="group" aria-label="Qué quieres decidir">
        {decisiones.map((x, k) => (
          <button key={x.key} type="button" aria-pressed={k === i} onClick={(e) => { cambiarDecision(k); e.currentTarget.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" }); }}>
            {x.corto}
          </button>
        ))}
      </div>

      <h1 className={`a-frase${tocado ? " entra" : ""}`} key={d.key}>{d.frase}</h1>

      <section className="a-escena" style={{ "--tope": tope } as CSSProperties} aria-label={d.titulo}>
        <div className="a-regla" aria-hidden>
          {Array.from({ length: tope + 1 }, (_, v) => (
            <i key={v} className={v % 5 === 0 ? "es-cinco" : undefined} style={{ bottom: `calc(var(--px) * ${v})` }}>
              {v % 5 === 0 && v > 0 ? v : null}
            </i>
          ))}
          <em>{d.unidad}</em>
        </div>
        <div className="a-carril" ref={carril}>
          {d.filas.map((f, k) => (
            <button
              key={k}
              type="button"
              className={`a-col${f.raya !== null && (f.valor - f.raya) * px < 21 ? " es-justo" : ""}${f.raya === null ? " sin-raya" : ""}`}
              aria-pressed={k === sel}
              aria-label={`${f.completo}, ${n1(f.valor)} ${d.unidad}, ${f.sello}, ${n1(f.precio)} créditos`}
              onClick={() => setSel(k)}
              style={{ "--v": f.valor, "--r": f.raya ?? 0, "--club": f.color, "--sobre": f.sobre, "--k": k } as CSSProperties}
            >
              <span className="a-sube">
                {f.foto ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={f.id} className="a-foto" src={f.foto.replace("/direcciones/", "/direcciones/s/")} alt="" height={138} />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={f.id} className="a-escudo" src={f.escudo ?? ""} alt="" />
                )}
              </span>
              <span className="a-barra" />
              <span className="a-hasta" />
              {f.raya !== null ? <span className="a-raya" /> : null}
              <span className="a-sello">{f.sello}</span>
              <strong className="a-valor">{n1(f.valor)}</strong>
              <span className="a-pie">
                <span>{f.apellido}</span>
                <small>{n1(f.precio)} cr</small>
              </span>
            </button>
          ))}
        </div>
      </section>
      <p className="a-clave">{d.raya ? <><i /> {d.raya}</> : "La altura son los puntos que proyecta"}</p>

      <div className="a-accion">
        <div>
          <Link href={`/jugador/${elegido.id}`}>{elegido.completo}</Link>
          <span>{elegido.clubCorto} · {elegido.rival}</span>
        </div>
        <button type="button" className={tiene(elegido.id) ? "is-in" : undefined} onClick={() => cambiar(elegido.id)}>
          {tiene(elegido.id) ? "Fichado" : `Fichar por ${n1(elegido.precio)}`}
        </button>
      </div>

      <section className="a-lista">
        <h2>Todos, en la misma regla</h2>
        <input ref={buscar} type="search" placeholder="Nombre o club" aria-label="Buscar en la lista" value={l.texto} onChange={(e) => l.setTexto(e.target.value)} />
        <div className="a-filtros">
          <select aria-label="Puesto" value={l.puesto} onChange={(e) => l.setPuesto(e.target.value)}>
            {PUESTOS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
          </select>
          <select aria-label="Ordenar por" value={l.orden} onChange={(e) => l.setOrden(e.target.value as "puntos")}>
            {ORDENES.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
          </select>
        </div>
        <ol>
          {l.filas.slice(0, 25).map((f) => (
            <li key={f.id} style={{ "--club": f.color, "--v": f.puntos, "--r": f.normal ?? 0 } as CSSProperties}>
              <Link href={`/jugador/${f.id}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {f.mini ? <img src={f.mini} alt="" loading="lazy" width={44} height={58} /> : <span className="sin-foto" />}
                <span className="a-quien"><b>{f.completo}</b><small>{f.clubCorto} · {f.puesto}</small></span>
                <span className="a-cifra"><b>{n1(f.puntos)}</b><small>{n1(f.precio)} cr</small></span>
                <span className="a-tira" aria-hidden><i /><em /></span>
              </Link>
            </li>
          ))}
        </ol>
      </section>
      <Barra />
    </>
  );
}
