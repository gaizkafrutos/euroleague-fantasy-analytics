"use client";

/** Dirección C · La crónica. Primero la conclusión escrita; una sola tinta. */
import Link from "next/link";
import { useRef } from "react";

import { Barra, Lupa, n1, useFichados, useLista, type Datos } from "./comun";

const TITULAR: Record<string, string> = {
  fichar: "El chollo es", capitan: "El brazalete, para", entrenador: "En el banquillo,", suben: "El que más opciones tiene de subir:", minutos: "Cada vez juega más",
};

const CLAVE: Record<string, string> = { fichar: "+/−", capitan: "Doble", entrenador: "Gana", suben: "Sube", minutos: "Más" };

export default function Periodico({ decisiones, lista, jornada }: Datos) {
  const { tiene, cambiar } = useFichados();
  const buscar = useRef<HTMLInputElement>(null);
  const l = useLista(lista);
  return (
    <>
      <header className="c-top">
        <p><span>Jornada {jornada}</span><button type="button" aria-label="Buscar jugador" onClick={() => buscar.current?.focus()}><Lupa /></button></p>
        <b>El Mercado</b>
        <nav aria-label="Secciones">{decisiones.map((d) => <a key={d.key} href={`#${d.key}`}>{d.corto}</a>)}</nav>
      </header>
      {decisiones.map((d, k) => {
        const [uno, ...resto] = d.filas;
        return (
          <section key={d.key} id={d.key} className={`c-seccion${k === 0 ? " es-portada" : ""}`}>
            <h1>{TITULAR[d.key]} <em>{uno.apellido}</em></h1>
            <div className="c-cuerpo">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {uno.foto ? <span className="c-foto"><img src={uno.foto} alt={uno.completo} loading={k ? "lazy" : "eager"} /></span> : null}
              <p>{d.frase}</p>
              <p className="c-datos">{uno.clubCorto}, {uno.puesto.toLowerCase()}. Cuesta {n1(uno.precio)} créditos. Próximo partido: {uno.rival}.</p>
              <button type="button" className={tiene(uno.id) ? "is-in" : undefined} onClick={() => cambiar(uno.id)}>{tiene(uno.id) ? "Fichado" : "Fichar"}</button>
            </div>
            <table>
              <thead><tr><th scope="col">También</th><th scope="col">Cr.</th><th scope="col">{d.unidad === "minutos" ? "Min." : "Pts."}</th><th scope="col">{CLAVE[d.key]}</th></tr></thead>
              <tbody>
                {resto.slice(0, 4).map((f) => (
                  <tr key={f.id}><th scope="row"><Link href={`/jugador/${f.id}`}>{f.completo}</Link></th><td>{n1(f.precio)}</td><td>{n1(f.valor)}</td><td>{f.sello.replace(/^(gana|sube): |( min| de capitán)$/g, "")}</td></tr>
                ))}
              </tbody>
            </table>
          </section>
        );
      })}
      <section className="c-bolsa">
        <h2>Cotizaciones</h2>
        <input ref={buscar} type="search" placeholder="Nombre o club" aria-label="Buscar en la lista" value={l.texto} onChange={(e) => l.setTexto(e.target.value)} />
        <table>
          <thead><tr><th scope="col">Jugador</th>{(["precio", "puntos", "mas"] as const).map((o) => <th key={o} scope="col"><button type="button" aria-pressed={l.orden === o} onClick={() => l.setOrden(o)}>{o === "precio" ? "Cr." : o === "puntos" ? "Pts." : "+/−"}</button></th>)}</tr></thead>
          <tbody>
            {l.filas.slice(0, 40).map((f) => (
              <tr key={f.id}><th scope="row"><Link href={`/jugador/${f.id}`}>{f.completo} <small>{f.club}</small></Link></th><td>{n1(f.precio)}</td><td>{n1(f.puntos)}</td><td>{f.normal === null ? "–" : `${f.puntos >= f.normal ? "+" : "−"}${n1(Math.abs(f.puntos - f.normal))}`}</td></tr>
            ))}
          </tbody>
        </table>
      </section>
      <Barra />
    </>
  );
}
