/** El perfil del equipo, en dos preguntas: cómo juega y qué significa para tus
 *  fichajes. Se lee con barras; las palabras son solo las que nombran. */
import Link from "next/link";
import type { CSSProperties } from "react";

import Arrow from "@/components/ui/Arrow";
import { clubColor } from "@/lib/club-colors";
import { players, teams } from "@/lib/data";
import { surnameOf } from "@/lib/ficha";
import { num } from "@/lib/format";
import { photo } from "@/lib/photos";
import { output, standings, traits, type Position, type Standing } from "@/lib/team-profile";
import type { Team, TeamBox } from "@/lib/types";

const PLURAL: Record<Position, string> = { G: "Bases", F: "Aleros", C: "Pívots" };
const POSITIONS: Position[] = ["G", "F", "C"];
const boxes = teams.map((team) => team.box).filter((box): box is TeamBox => !!box);
const hundred = (share: number) => num(share * 100, 0);

/** Cuanto más llena, más arriba en la tabla; el escudo marca dónde está. */
function Place({ item, name, code }: { item: Standing; name: string; code: string }) {
  const { trait } = item;
  return (
    <li>
      <b>{name}</b>
      <span className="place-rank">
        {item.rank}.º<span className="sr-only"> de {item.of}</span>
      </span>
      <span className="place" aria-hidden style={{ "--v": (item.of - item.rank) / (item.of - 1) } as CSSProperties}>
        <i />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/escudos/${code}.webp`} alt="" loading="lazy" width={22} height={22} />
      </span>
      {trait && name === trait.name ? (
        <small>
          {trait.good ? <Arrow up={trait.good > 0} /> : null}
          {trait.effect}
        </small>
      ) : null}
    </li>
  );
}

export default function Profile({ team }: { team: Team }) {
  if (!team.box) return null;
  const name = team.short ?? team.name ?? team.code;
  const all = standings(team.box, boxes);
  const both = all.filter((item) => item.key === "offRating" || item.key === "defRating");
  const marks = traits(all);
  const made = output(team, teams, players);
  const index = team.allowed?.index;
  const gives = POSITIONS.flatMap((pos) => (typeof index?.[pos] === "number" ? [{ pos, delta: Math.round((index[pos] - 1) * 100) }] : []));
  const star = made?.star;
  const face = star ? (photo(star.player.thumb, "cromos") ?? star.player.clubCrestThumb) : null;
  const { bg } = clubColor(team.code);

  return (
    <div style={{ "--a": bg } as CSSProperties}>
      <section className="profile shell">
        <h2>¿Cómo juega?</h2>
        <ol className="places">
          {both.map((item) => (
            <Place key={item.key} item={item} name={item.label} code={team.code} />
          ))}
          {marks.map((item) => (
            <Place key={item.key} item={item} name={item.trait?.name ?? item.label} code={team.code} />
          ))}
        </ol>
        <details className="profile-all">
          <summary>Todas sus estadísticas</summary>
          <dl>
            {all.map((item) => (
              <div key={item.key}>
                <dt>
                  {item.label} <small>{item.note}</small>
                </dt>
                <dd>
                  {item.value} <small>{item.rank}.º</small>
                </dd>
              </div>
            ))}
          </dl>
          <p>Puesto entre {boxes.length}. En defensa, balones perdidos y puntos en contra, el 1.º es el que menos.</p>
        </details>
      </section>

      <section className="profile shell is-answers">
        <h2>Para tus fichajes</h2>
        {made ? (
          <div className="profile-answer">
            <h3>Si fichas a los suyos</h3>
            <div className="made">
              <dl className="cifras">
                <div>
                  <dt>puntos por partido</dt>
                  <dd>{num(made.total, 0)}</dd>
                </div>
                <div>
                  <dt>de {made.of}</dt>
                  <dd>{made.rank}.º</dd>
                </div>
              </dl>
              {star ? (
                <Link href={`/jugador/${star.player.id}`} className="made-star">
                  <span className="made-face" style={{ "--lleno": star.share } as CSSProperties}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={face ?? ""} alt="" loading="lazy" />
                  </span>
                  <span>
                    <b>{surnameOf(star.player)}</b>
                    <small>pone el {hundred(star.share)} %</small>
                  </span>
                </Link>
              ) : null}
            </div>
            <ul className="shares">
              {POSITIONS.map((pos) => {
                const { own, league } = made.share[pos];
                return (
                  <li key={pos} style={{ "--v": own, "--normal": league } as CSSProperties}>
                    <span>{PLURAL[pos]}</span>
                    <i aria-hidden />
                    <b>
                      {hundred(own)} %<span className="sr-only"> de los puntos; lo normal, {hundred(league)} %</span>
                    </b>
                  </li>
                );
              })}
            </ul>
            <p className="shares-key">
              <i aria-hidden /> Lo normal en la liga
            </p>
          </div>
        ) : null}
        {gives.length ? (
          <div className="profile-answer">
            <h3>Si tu jugador va contra {name}</h3>
            <ul className="profile-gives">
              {gives.map(({ pos, delta }) => (
                <li key={pos} style={{ "--v": Math.max(-1, Math.min(1, delta / 25)) } as CSSProperties}>
                  <span>{PLURAL[pos]}</span>
                  <i aria-hidden className={delta >= 0 ? "is-up" : "is-down"} />
                  <b>{delta === 0 ? "igual" : `${delta > 0 ? "+" : "−"}${Math.abs(delta)} %`}</b>
                </li>
              ))}
            </ul>
            <p className="gives-key" aria-hidden>
              <span>← puntúan menos</span>
              <span>puntúan más →</span>
            </p>
          </div>
        ) : null}
      </section>
    </div>
  );
}
