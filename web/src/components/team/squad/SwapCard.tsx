/** Un cambio: quién sale, quién entra y cuánto gana. */
import type { CSSProperties } from "react";

import { clubColor } from "@/lib/club-colors";
import { surnameOf } from "@/lib/ficha";
import { credits, signed } from "@/lib/format";
import { photo } from "@/lib/photos";
import type { Player } from "@/lib/types";

function Side({ player, enters = false }: { player: Player; enters?: boolean }) {
  const { bg, ink } = clubColor(player.club);
  const image = photo(player.thumb, "cromos");
  const level = player.availability?.level;
  return (
    <span className={`cambio-side${enters ? " is-in" : ""}`} style={{ "--club": bg, "--sobre": ink } as CSSProperties}>
      <span className="cambio-shot">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={image ?? player.clubCrestThumb ?? ""} className={image ? undefined : "is-crest"} alt="" loading="lazy" />
      </span>
      <span>
        <small>{enters ? "Entra" : "Sale"}</small>
        <b>{surnameOf(player)}</b>
        <small>
          {credits(player.price)}
          {level === "out" ? " · baja" : level === "doubt" ? " · duda" : ""}
        </small>
      </span>
    </span>
  );
}

export default function SwapCard({ trades, gain }: { trades: Array<{ out: Player; in: Player }>; gain: number }) {
  return (
    <li className="cambio">
      <div>
        {trades.map((trade) => (
          <div key={`${trade.out.id}-${trade.in.id}`} className="cambio-pair">
            <Side player={trade.out} />
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M4 12h15M13 6l6 6-6 6" />
            </svg>
            <Side player={trade.in} enters />
          </div>
        ))}
        {trades.length > 1 ? <small className="cambio-note">Van juntos: uno libera el dinero del otro.</small> : null}
      </div>
      <span className="cambio-gain">
        <b>{signed(gain)}</b>
        <small>puntos</small>
      </span>
    </li>
  );
}
