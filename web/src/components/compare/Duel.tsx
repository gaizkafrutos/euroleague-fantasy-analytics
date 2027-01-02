"use client";

/** Dos jugadores frente a frente: el escenario, los asaltos y el veredicto.
 *
 *  Cada asalto es una franja partida en los dos colores. El corte está donde
 *  toca a cada uno, así que se ve quién gana antes de leer las cifras. */
import Link from "next/link";
import { useEffect, useRef, type CSSProperties } from "react";

import AddToSquad from "@/components/team/AddToSquad";
import { EVEN_POINTS, rounds, verdict } from "@/lib/duel";
import { credits, positionLabel } from "@/lib/format";
import { posterWidth } from "@/lib/poster";
import { fixtureName } from "@/lib/projection";

import type { CompareRow, Contender } from "./Comparator";

type Side = 0 | 1;

/** Una esquina: el color del club, el apellido y el recorte. */
export function Corner({ row, side, big = false }: { row: Pick<Contender, "surname" | "color" | "ink" | "card" | "crest"> & { poster?: string | null }; side: Side; big?: boolean }) {
  const image = (big ? row.poster : null) ?? row.card;
  return (
    <span
      className={`corner is-${side ? "b" : "a"}`}
      style={{ "--a": row.color, "--tinta": row.ink, "--ancho": posterWidth(row.surname).toFixed(2) } as CSSProperties}
    >
      <b className="corner-name">{row.surname}</b>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {(image ?? row.crest) ? <img src={image ?? row.crest ?? ""} alt="" className={image ? undefined : "is-crest"} fetchPriority={big ? "high" : undefined} /> : null}
    </span>
  );
}

export type Fighter = Pick<
  CompareRow,
  "id" | "name" | "surname" | "club" | "position" | "isCoach" | "price" | "color" | "ink" | "poster" | "card" | "crest"
> &
  Partial<Pick<CompareRow, "next" | "availability">>;

/** Dónde cae la grieta. Nunca deja a nadie sin sitio para su cifra. */
function splitAt(share: number): CSSProperties {
  const at = (Math.min(0.76, Math.max(0.24, share)) * 100).toFixed(1);
  return { "--corte": `${at}%`, "--n": at } as CSSProperties;
}

interface Props {
  a: Fighter;
  b: Fighter | null;
  /** Las filas completas de los dos, en cuanto llegan. */
  rows: readonly [CompareRow, CompareRow] | null;
  /** Abre el buscador para cambiar a uno (o poner al que falta). */
  onChange: (id: number | null) => void;
  onRemove: (id: number) => void;
}

export default function Duel({ a: first, b: second, rows, onChange, onRemove }: Props) {
  // Dos con el mismo apellido se distinguen por el nombre entero.
  const same = second !== null && first.surname === second.surname;
  const a = same ? { ...first, surname: first.name } : first;
  const b = same ? { ...second, surname: second.name } : second;
  const colors = {
    "--a": a.color,
    "--a-tinta": a.ink,
    "--b": b?.color ?? "var(--bg-sunken)",
    "--b-tinta": b?.ink ?? "var(--ink)",
  } as CSSProperties;

  // Los asaltos se libran al llegar a ellos, una vez.
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const node = list.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add("is-on");
          observer.unobserve(entry.target);
        }
      },
      { threshold: 0.4 },
    );
    for (const item of node.children) observer.observe(item);
    return () => observer.disconnect();
  }, [rows]);

  const cards = rows && b ? ([{ ...rows[0], surname: a.surname }, { ...rows[1], surname: b.surname }] as const) : null;
  const result = cards ? verdict(...cards) : null;
  const pair = b ? [a, b] : [a];

  return (
    <section className={`duel${b ? " is-set" : ""}`} style={colors} aria-label={b ? `${a.surname} contra ${b.surname}` : a.surname}>
      <h1 className="sr-only">{b ? `${a.name} contra ${b.name}` : `Elige rival para ${a.name}`}</h1>
      <div className="duel-stage">
        <Link href={`/jugador/${a.id}`} className="duel-half" aria-label={`Ficha de ${a.name}`}>
          <Corner row={a} side={0} big />
        </Link>
        {b ? (
          <Link href={`/jugador/${b.id}`} className="duel-half" aria-label={`Ficha de ${b.name}`}>
            <Corner row={b} side={1} big />
          </Link>
        ) : (
          <button type="button" className="duel-half duel-empty" onClick={() => onChange(null)}>
            <span className="corner is-b">
              <i aria-hidden>+</i>
              <b>Elige rival</b>
            </span>
          </button>
        )}
      </div>

      <div className="duel-who">
        {pair.map((row) => (
          <div key={row.id}>
            <p>
              <b>{credits(row.price)}</b>
              <span>
                {row.club} · {row.isCoach ? "Entrenador" : positionLabel(row.position)}
              </span>
              <span>{row.next ? fixtureName(row.next) : "\u00a0"}</span>
              {row.availability ? <span className="duel-avail">{row.availability}</span> : null}
            </p>
            <button type="button" onClick={() => (b ? onChange(row.id) : onRemove(row.id))} aria-label={`${b ? "Cambiar" : "Quitar"} a ${row.name}`}>
              {b ? "Cambiar" : "Quitar"}
            </button>
          </div>
        ))}
      </div>

      {cards && result ? (
        <>
          <ol className="duel-rounds" ref={list}>
            {rounds(...cards).map((round) => (
              <li key={round.key} style={splitAt(round.share)}>
                <span className="round-a" aria-hidden />
                <span className="round-b" aria-hidden />
                <span className="round-label">
                  {round.label}
                  {round.winner === null ? <i> · igualados</i> : null}
                </span>
                {round.shown.map((text, side) => (
                  <span key={side} className={`round-value${round.winner === side ? " is-win" : ""}`}>
                    <span className="sr-only">{pair[side].surname}: </span>
                    <b>{text}</b>
                    {round.winner === side ? <i>{round.margin}</i> : null}
                  </span>
                ))}
              </li>
            ))}
          </ol>
          <div className="duel-verdict">
            <h2>{result.title}</h2>
            {result.lines.map((line) => (
              <p key={line}>{line}</p>
            ))}
            <div className="duel-go">
              {cards.map((row, side) => (
                <span key={row.id} className={result.pick === side ? "is-pick" : undefined}>
                  <small>{row.surname}</small>
                  <AddToSquad id={row.id} isCoach={row.isCoach} name={row.name} />
                </span>
              ))}
            </div>
            <details className="duel-how">
              <summary>Cómo se decide</summary>
              <p>
                Manda la proyección, que ya cuenta los minutos, el rival y el parte de lesiones. Con menos de {EVEN_POINTS} punto de
                ventaja los damos por igualados y decide el precio. Los asaltos no se suman: ganar más no quiere decir puntuar más.
              </p>
            </details>
          </div>
        </>
      ) : null}
    </section>
  );
}
