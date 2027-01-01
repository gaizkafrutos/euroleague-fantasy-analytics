/** Paso al duelo: el jugador contra el que más sentido tiene compararlo, con la
 *  misma grieta que `/comparar`. */
import Link from "next/link";
import type { CSSProperties } from "react";

import { toFicha, type Ficha } from "@/lib/ficha";
import { meta, players } from "@/lib/data";
import { num } from "@/lib/format";
import { posterWidth } from "@/lib/poster";
import type { Player } from "@/lib/types";

const minGames = Math.min(5, Math.max(1, meta.currentRound - 1));
const all = players.filter((player) => (player.price ?? 0) > 0).map((player) => toFicha(player, minGames));

/** De los seis del mismo puesto más cercanos en precio, el que más proyecta; con
 *  un entrenador, el mejor de la jornada. */
export function rivalOf(player: Player): Ficha | null {
  const pool = all.filter((other) => other.id !== player.id && other.fit && other.isCoach === player.isCoach && (player.isCoach || other.position === player.position));
  const near = player.isCoach ? pool : pool.sort((a, b) => Math.abs(a.price - (player.price ?? 0)) - Math.abs(b.price - (player.price ?? 0))).slice(0, 6);
  return near.sort((a, b) => b.points - a.points)[0] ?? null;
}

function Side({ one }: { one: Ficha }) {
  return (
    <span className="versus-side" style={{ "--a": one.color, "--tinta": one.ink, "--ancho": posterWidth(one.surname).toFixed(2) } as CSSProperties}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={one.card ?? one.crest ?? ""} alt="" loading="lazy" className={one.card ? undefined : "is-crest"} />
      <b>{one.surname}</b>
      <span>
        {num(one.points)} puntos · {num(one.price)} cr
      </span>
    </span>
  );
}

export default function Rival({ player }: { player: Player }) {
  const rival = rivalOf(player);
  if (!rival || !player.price) return null;
  const own = toFicha(player, minGames);
  return (
    <section className="ficha-part">
      <h2>¿{own.surname} o {rival.surname}?</h2>
      <p>{player.isCoach ? "El que más proyecta de los demás entrenadores." : "Mismo puesto y precio parecido."}</p>
      <Link className="versus" href={`/comparar?ids=${own.id},${rival.id}`}>
        <Side one={own} />
        <Side one={rival} />
        <em>Ver el duelo</em>
      </Link>
    </section>
  );
}
