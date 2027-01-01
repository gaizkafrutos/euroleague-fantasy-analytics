/** El perfil del equipo, en dos preguntas: cómo juega y qué significa para tus
 *  fichajes. Sustituye a «Los cuatro factores», «Ataque y defensa» y «Lo que
 *  concede». */
import Link from "next/link";
import type { CSSProperties } from "react";

import { meta, players, teams } from "@/lib/data";
import { surnameOf } from "@/lib/ficha";
import { num } from "@/lib/format";
import { output, standings, summary, traits, type Position, type Standing } from "@/lib/team-profile";
import type { Team, TeamBox } from "@/lib/types";

const PLURAL: Record<Position, string> = { G: "bases", F: "aleros", C: "pívots" };
const boxes = teams.map((team) => team.box).filter((box): box is TeamBox => !!box);
const hundred = (share: number) => num(share * 100, 0);

/** Los veinte clubes en fila y este marcado. */
function Ladder({ item }: { item: Pick<Standing, "rank" | "of"> }) {
  return (
    <span className="ladder" aria-hidden>
      {Array.from({ length: item.of }, (_, index) => (
        <i key={index} className={index + 1 === item.rank ? "is-me" : undefined} />
      ))}
    </span>
  );
}

export default function Profile({ team }: { team: Team }) {
  if (!team.box) return null;
  const name = team.short ?? team.name ?? team.code;
  const all = standings(team.box, boxes);
  const marks = traits(all);
  const made = output(team, teams, players);
  const allowed = team.allowed;
  const gives = (["G", "F", "C"] as Position[])
    .map((pos) => ({ pos, index: allowed?.index?.[pos] ?? null, value: allowed?.[pos] ?? null }))
    .filter((row): row is { pos: Position; index: number; value: number } => row.index !== null && row.value !== null)
    .sort((a, b) => b.index - a.index);
  const soft = gives[0];
  const hard = gives[gives.length - 1];

  return (
    <>
      <section className="profile shell">
        <h2>¿Cómo juega?</h2>
        <p className="profile-lead">{summary(all)}</p>
        {marks.length ? (
          <ol className="profile-marks">
            {marks.map((item) => (
              <li key={item.key}>
                <b>{item.trait}</b>
                <span className="profile-rank">
                  {item.rank}.º de {item.of}
                </span>
                <Ladder item={item} />
                <p>{item.why}</p>
              </li>
            ))}
          </ol>
        ) : (
          <p>No destaca en nada: está en mitad de la tabla en todo lo demás.</p>
        )}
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
          <p>
            Puesto entre {boxes.length} clubes. En defensa, balones perdidos y puntos en contra, el 1.º es el que menos. En ritmo, triples y
            asistencias no hay mejor ni peor: el 1.º es el que más.
          </p>
        </details>
      </section>

      <section className="profile shell is-answers">
        <h2>¿Qué significa para tus fichajes?</h2>
        {made ? (
          <div className="profile-answer">
            <h3>Si fichas a los suyos</h3>
            <p>
              Sus jugadores suman {num(made.total, 0)} puntos Fantasy por partido, el {made.rank}.º equipo de {made.of}.{" "}
              {made.share[made.best].own - made.share[made.best].league >= 0.03
                ? `Aquí puntúan más de lo normal los ${PLURAL[made.best]}: se llevan ${hundred(made.share[made.best].own)} de cada 100, cuando lo habitual son ${hundred(made.share[made.best].league)}.`
                : "Se reparten entre puestos como en cualquier otro equipo."}
              {made.star ? (
                <>
                  {" "}
                  Quien más pone es <Link href={`/jugador/${made.star.player.id}`}>{surnameOf(made.star.player)}</Link>, con{" "}
                  {hundred(made.star.share)} de cada 100.
                </>
              ) : null}
            </p>
          </div>
        ) : null}
        {soft && hard ? (
          <div className="profile-answer">
            <h3>Si tu jugador se enfrenta a ellos</h3>
            <p>
              {soft.index >= 1.05
                ? `Buen rival para tus ${PLURAL[soft.pos]}: contra ${name} sacan un ${hundred(soft.index - 1)} % más de lo normal.`
                : `No regala nada: ningún puesto saca mucho más de lo normal contra ${name}.`}{" "}
              {hard.index <= 0.95 ? `Malo para los ${PLURAL[hard.pos]}, que sacan un ${hundred(1 - hard.index)} % menos.` : ""}
            </p>
            <ul className="profile-gives">
              {(["G", "F", "C"] as Position[]).map((pos) => {
                const row = gives.find((item) => item.pos === pos);
                if (!row) return null;
                const delta = Math.round((row.index - 1) * 100);
                return (
                  <li key={pos} style={{ "--v": Math.max(-1, Math.min(1, (row.index - 1) / 0.25)) } as CSSProperties}>
                    <span>{PLURAL[pos]}</span>
                    <i aria-hidden className={delta >= 0 ? "is-up" : "is-down"} />
                    <b>{delta === 0 ? "igual" : `${delta > 0 ? "+" : "−"}${Math.abs(delta)} %`}</b>
                    <small>
                      {num(row.value, 0)} puntos por partido; lo normal, {num(meta.league?.allowed?.[pos], 0)}
                    </small>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}
      </section>
    </>
  );
}
