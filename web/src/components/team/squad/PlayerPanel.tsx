"use client";

/** Lo que se puede hacer con el jugador tocado. Va pegado abajo, al alcance del
 *  pulgar, y no tapa la cancha: se sigue viendo con quién cambiarlo. */
import Link from "next/link";
import { useEffect, useRef, type CSSProperties } from "react";

import { clubColor } from "@/lib/club-colors";
import { displayName, num, percent, positionLabel } from "@/lib/format";
import { photo } from "@/lib/photos";
import { fixtureName, playRisk, turnLabel } from "@/lib/projection";
import { effectiveProjection } from "@/lib/squad";
import type { Player } from "@/lib/types";

import { WEIGHT, type TokenRole } from "./Token";

const PLACE: Record<TokenRole, string> = {
  captain: "de capitán, cuenta doble",
  starter: "de titular",
  sixth: "de sexto hombre",
  bench: "en el banquillo, a la mitad",
  coach: "de entrenador",
};

export default function PlayerPanel({
  player,
  role,
  moving,
  error,
  onMove,
  onCaptain,
  onRemove,
  onClose,
}: {
  player: Player;
  role: TokenRole;
  moving: boolean;
  error: string | null;
  /** Sin ella no se puede mover: la plantilla no está completa. */
  onMove: (() => void) | null;
  onCaptain: (() => void) | null;
  onRemove: () => void;
  onClose: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const { bg, ink } = clubColor(player.club);
  const name = displayName(player);
  const risk = playRisk(player);
  const next = player.schedule?.next;
  const mean = effectiveProjection(player);

  useEffect(() => {
    box.current?.focus({ preventScroll: true });
  }, [player.id]);

  return (
    <div
      ref={box}
      className={`once-panel${moving ? " is-moving" : ""}`}
      role="group"
      aria-label={`Opciones de ${name}`}
      tabIndex={-1}
      onKeyDown={(event) => event.key === "Escape" && onClose()}
    >
      <div className="once-panel-who">
        <Link href={`/jugador/${player.id}`} style={{ "--club": bg, "--sobre": ink } as CSSProperties}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo(player.thumb, "cromos") ?? player.clubCrestThumb ?? ""} className={player.thumb ? undefined : "is-crest"} alt="" />
          <span>
            <b>{name}</b>
            <small>
              {[player.clubShort ?? player.club, player.isCoach ? "Entrenador" : positionLabel(player.position), next ? fixtureName(next) : null, turnLabel(next)]
                .filter(Boolean)
                .join(" · ")}
            </small>
          </span>
        </Link>
        <button type="button" className="once-panel-close" aria-label="Cerrar" onClick={onClose}>
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
      </div>
      <p role="status" className={error ? "is-bad" : undefined}>
        {error ??
          (moving
            ? `Toca con quién cambiar a ${name}.`
            : `Proyecta ${num(mean)} puntos y suma ${num(mean * WEIGHT[role])} ${PLACE[role]}.${
                risk !== null ? ` ${percent(risk)} de que juegue.` : ""
              }${player.availability ? ` ${player.availability.label}.` : ""}`)}
      </p>
      <div className="once-panel-do">
        {moving ? null : (
          <>
            <Link className="button-ghost" href={`/jugador/${player.id}`}>
              Ficha
            </Link>
            {onMove ? (
              <button type="button" className="button-ghost" onClick={onMove}>
                Mover
              </button>
            ) : null}
            {onCaptain ? (
              <button type="button" className="button-ghost" onClick={onCaptain}>
                Capitán
              </button>
            ) : null}
            <button type="button" className="button-ghost" onClick={onRemove}>
              Quitar
            </button>
          </>
        )}
      </div>
    </div>
  );
}
