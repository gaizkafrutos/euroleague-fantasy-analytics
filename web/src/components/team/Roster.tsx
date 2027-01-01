/** La plantilla: delante los que más puntúan, como en una foto de equipo; detrás
 *  el resto, y aparte los que no van a jugar. */
import Link from "next/link";
import type { CSSProperties } from "react";

import { clubColor } from "@/lib/club-colors";
import { surnameOf, toFicha } from "@/lib/ficha";
import { credits, displayName, num, positionLabel } from "@/lib/format";
import { posterWidth } from "@/lib/poster";
import { photo } from "@/lib/photos";
import type { Player } from "@/lib/types";

/** Percentil de mercado a partir del cual se le llama chollo. */
const BARGAIN = 95;

function Shot({ player, size }: { player: Player; size: "cromos" | "carteles" }) {
  const image = photo(player.thumb, size);
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={image ?? player.clubCrestThumb ?? ""} alt="" loading="lazy" className={image ? undefined : "is-crest"} />;
}

export default function Roster({ club, roster, minGames }: { club: string; roster: Player[]; minGames: number }) {
  const { bg, ink } = clubColor(club);
  const squad = roster
    .filter((player) => !player.isCoach)
    .map((player) => ({ player, ficha: toFicha(player, minGames) }))
    .sort((a, b) => b.ficha.points - a.ficha.points || b.ficha.price - a.ficha.price);
  const front = squad.filter(({ ficha }) => ficha.fit && ficha.points > 0).slice(0, 5);
  const away = squad.filter(({ player, ficha }) => player.availability?.level === "out" || ficha.points <= 0);
  // En el móvil delante caben tres: el cuarto y el quinto salen también aquí.
  const rest = squad.filter((item) => !front.slice(0, 3).includes(item) && !away.includes(item));
  const bargain = (player: Player, fit: boolean) => fit && (player.bargainScore ?? 0) >= BARGAIN;

  return (
    <section className="crew" style={{ "--a": bg, "--tinta": ink } as CSSProperties}>
      <div className="crew-front">
        <h2>Los que más puntúan</h2>
        <ol>
          {front.map(({ player, ficha }) => (
            <li key={player.id}>
              <Link href={`/jugador/${player.id}`} aria-label={`${displayName(player)}, ${num(ficha.points)} puntos, ${credits(ficha.price)}`}>
                <Shot player={player} size="cromos" />
                <span className="crew-plate">
                  <b style={{ "--ancho": posterWidth(ficha.surname).toFixed(2) } as CSSProperties}>{ficha.surname}</b>
                  <i>{num(ficha.points)}</i>
                  <span>{credits(ficha.price)}</span>
                  {bargain(player, ficha.fit) ? <em>Chollo</em> : null}
                </span>
              </Link>
            </li>
          ))}
        </ol>
      </div>

      <div className="shell">
        <ul className="crew-rest">
          {rest.map((item) => ({ ...item, inFront: front.includes(item) })).map(({ player, ficha, inFront }) => (
            <li key={player.id} className={inFront ? "only-phone" : undefined}>
              <Link href={`/jugador/${player.id}`}>
                <span className="crew-face">
                  <Shot player={player} size="cromos" />
                  {ficha.warning ? <em className="is-warn">{ficha.warning}</em> : bargain(player, ficha.fit) ? <em>Chollo</em> : null}
                </span>
                <b>{ficha.surname}</b>
                <span>
                  <strong>{num(ficha.points)}</strong> · {credits(ficha.price)}
                </span>
                <span>{positionLabel(player.position)}</span>
              </Link>
            </li>
          ))}
        </ul>
        {away.length ? (
          <div className="crew-away">
            <h3>No cuentes con ellos</h3>
            <ul>
              {away.map(({ player }) => (
                <li key={player.id}>
                  <Link href={`/jugador/${player.id}`}>
                    <Shot player={player} size="cromos" />
                    <b>{surnameOf(player)}</b>
                    <span>{player.availability?.label ?? "Sin partidos para calcularle puntos"}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        <p className="crew-note">Puntos que proyectan para la próxima jornada. Chollo: entre el 5 % que más da por lo que cuesta.</p>
      </div>
    </section>
  );
}
