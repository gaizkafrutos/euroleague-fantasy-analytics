/** Un jugador en su sitio, y el hueco libre. Los dos son un botón entero: tocar
 *  a un jugador abre sus opciones; tocar un hueco, a quién fichar ahí. */
import type { CSSProperties } from "react";

import { clubColor } from "@/lib/club-colors";
import { surnameOf } from "@/lib/ficha";
import { displayName, num } from "@/lib/format";
import { photo } from "@/lib/photos";
import { absenceNote, fixtureName, turnLabel } from "@/lib/projection";
import { effectiveProjection } from "@/lib/squad";
import type { Player } from "@/lib/types";

export type TokenRole = "captain" | "starter" | "sixth" | "bench" | "coach";
export type SlotPosition = "G" | "F" | "C" | "E";

/** Cuánto cuenta cada sitio. */
export const WEIGHT: Record<TokenRole, number> = { captain: 2, starter: 1, sixth: 1, bench: 0.5, coach: 1 };

const SLOT: Record<SlotPosition, string> = { G: "Base", F: "Alero", C: "Pívot", E: "Entrenador" };

export function Token({
  player,
  role,
  picked,
  target,
  onPick,
}: {
  player: Player;
  role: TokenRole;
  picked: boolean;
  /** Se está moviendo a otro: tocar este los intercambia. */
  target: boolean;
  onPick: (id: number) => void;
}) {
  const { bg, ink } = clubColor(player.club);
  const name = displayName(player);
  const image = photo(player.thumb, "cromos");
  const crest = player.clubCrestThumb ?? "";
  const points = player.projectedFp === null ? null : effectiveProjection(player) * WEIGHT[role];
  const turn = turnLabel(player.schedule?.next);
  const absent = absenceNote(player, true);
  const level = player.availability?.level;
  const status =
    level === "out" ? "Baja" : level === "doubt" ? "Duda" : player.registered === false ? "Sin inscribir" : absent;

  return (
    <button
      type="button"
      data-id={player.id}
      className={`tok is-${role}${picked ? " is-picked" : ""}${target ? " is-target" : ""}${level === "out" ? " is-out" : ""}`}
      style={{ "--club": bg, "--sobre": ink } as CSSProperties}
      aria-pressed={picked}
      aria-label={[
        target ? `Cambiar el sitio con ${name}` : name,
        role === "captain" ? "capitán" : null,
        `${num(points)} puntos`,
        `${num(player.price)} créditos`,
        player.schedule?.next ? fixtureName(player.schedule.next) : null,
        status,
      ]
        .filter(Boolean)
        .join(", ")}
      onClick={() => onPick(player.id)}
    >
      <span className="tok-shot">
        {role === "captain" ? <span className="tok-cap">Capitán ×2</span> : turn ? <span className="tok-turn">{turn}</span> : null}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={image ?? crest} className={image ? undefined : "is-crest"} alt="" decoding="async" />
        {status ? <span className="tok-status">{status}</span> : null}
      </span>
      <span className="tok-plate">
        <b>{surnameOf(player)}</b>
        <span className="tok-figs">
          <span className="tok-proj">{num(points)}</span>
          <small>{num(player.price)} cr</small>
        </span>
      </span>
    </button>
  );
}

export function EmptySlot({ position, role, onOpen }: { position: SlotPosition | null; role: TokenRole; onOpen: (position: SlotPosition | null) => void }) {
  const label = position ? SLOT[position] : "Jugador";
  return (
    <button type="button" className={`tok is-${role} is-empty`} aria-label={`Fichar ${label.toLowerCase()}`} onClick={() => onOpen(position)}>
      <span className="tok-shot" aria-hidden>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d="M12 5v14M5 12h14" />
        </svg>
      </span>
      <span className="tok-plate">
        <b>{label}</b>
      </span>
    </button>
  );
}
