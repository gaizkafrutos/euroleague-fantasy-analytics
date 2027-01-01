/** Los cinco partidos que vienen y a quién de este club le convienen: junta el
 *  calendario con lo que concede cada rival. */
import Link from "next/link";
import type { CSSProperties } from "react";

import { clubColor } from "@/lib/club-colors";
import { getTeam, teams } from "@/lib/data";
import { dateShort, num } from "@/lib/format";
import { rankOf, type Position } from "@/lib/team-profile";
import type { Team } from "@/lib/types";

const PLURAL: Record<Position, string> = { G: "bases", F: "aleros", C: "pívots" };
const nets = teams.map((team) => team.box?.netRating).filter((v): v is number => typeof v === "number");

function favours(rival: Team | undefined): string {
  const index = rival?.allowed?.index;
  if (!index) return "";
  const [pos, value] = (["G", "F", "C"] as Position[]).map((key) => [key, index[key] ?? 1] as const).sort((a, b) => b[1] - a[1])[0];
  return value >= 1.05 ? `Regala a ${PLURAL[pos]}: +${num((value - 1) * 100, 0)} %` : "No regala a ningún puesto";
}

export default function Fixtures({ team }: { team: Team }) {
  if (!team.fixtures.length) return null;
  return (
    <section className="ahead shell">
      <h2>Lo que le viene</h2>
      <ol>
        {team.fixtures.map((fixture) => {
          const rival = getTeam(fixture.opponent);
          const { bg, ink } = clubColor(fixture.opponent);
          const net = rival?.box?.netRating;
          return (
            <li key={`${fixture.round}-${fixture.opponent}`}>
              <Link href={`/equipos/${fixture.opponent}`} style={{ "--a": bg, "--tinta": ink } as CSSProperties}>
                <span className="ahead-crest">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/escudos/${fixture.opponent}.webp`} alt="" loading="lazy" />
                </span>
                <b>
                  {fixture.home ? "" : "@ "}
                  {rival?.short ?? fixture.opponent}
                </b>
                <small>
                  J{fixture.round} · {dateShort(fixture.date)}
                </small>
                <span className="ahead-gift">{favours(rival)}</span>
                {typeof net === "number" ? <span className="ahead-rank">{rankOf(net, nets)}.º de {nets.length}</span> : null}
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
