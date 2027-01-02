"use client";

/** Fichar: buscar a un jugador concreto y meterlo en la plantilla.
 *
 *  Antes había un <select> con los 200 "mejores chollos" de los puestos que
 *  faltaban. Para fichar a alguien concreto había que saber que estaba en esa
 *  lista, y bajar por ella; y con la plantilla llena el selector se apagaba.
 *  Aquí se escribe el nombre (o el club) y sale todo el mercado.
 *
 *  Sin escribir nada, la lista enseña sugerencias para los huecos que quedan.
 *  En el móvil, solo si se ha elegido un puesto: hasta entonces no sale nada.
 *
 *  Cada fila dice si se puede fichar y, si no, por qué (cupo del puesto lleno,
 *  seis del mismo club, ya en la plantilla). Lo que no bloquea pero conviene
 *  saber —pasarse del presupuesto, estar de baja— se deja fichar y se avisa:
 *  la consola es para probar plantillas, no para impedirlas.
 */
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { flushSync } from "react-dom";

import SearchBox from "@/components/search/SearchBox";
import Avatar from "@/components/ui/Avatar";
import { AvailabilityTag } from "@/components/ui/primitives";
import { credits, displayName, initials, num, positionLabel } from "@/lib/format";
import { isSearching, search, searchKey, type SearchKey } from "@/lib/search";
import {
  MAX_PER_CLUB,
  QUOTA,
  SQUAD_SIZE,
  effectiveProjection,
  isSignable,
  positionWord,
  type SquadCheck,
} from "@/lib/squad";
import type { Player } from "@/lib/types";

export type Filter = "all" | "G" | "F" | "C" | "E";

const FILTERS: Array<{ key: Filter; label: string }> = [
  { key: "all", label: "Todos" },
  { key: "G", label: "Bases" },
  { key: "F", label: "Aleros" },
  { key: "C", label: "Pívots" },
  { key: "E", label: "Entrenador" },
];

const LIMIT = 12;

interface Props {
  market: Player[];
  coaches: Player[];
  ids: number[];
  coach: Player | null;
  check: SquadCheck;
  onAdd: (id: number) => void;
  /** Abre el buscador en un puesto, desde un hueco de la cancha: se elige a uno
   *  y se vuelve a ella. */
  opener?: RefObject<((filter: Filter) => void) | null>;
}

interface Verdict {
  /** Se puede fichar. */
  ok: boolean;
  /** Por qué no, o qué conviene saber aunque se pueda. */
  note: string | null;
  /** La nota es un aviso (en tinta secundaria), no un bloqueo. */
  warn: boolean;
}

export default function SquadSearch({ market, coaches, ids, coach, check, onAdd, opener }: Props) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [announce, setAnnounce] = useState("");
  const openBox = useRef<(() => void) | null>(null);
  /** Abierto desde un hueco: con uno basta. */
  const once = useRef(false);
  useEffect(() => {
    if (!opener) return;
    opener.current = (wanted) => {
      flushSync(() => setFilter(wanted));
      once.current = true;
      openBox.current?.();
    };
    return () => {
      opener.current = null;
    };
  }, [opener]);

  // Ya ordenado por proyección: buscar "Real" es para fichar, no para leer, y
  // entre los que casan igual de bien manda el que más proyecta.
  const index = useMemo<Array<{ player: Player; key: SearchKey }>>(
    () =>
      [...market, ...coaches]
        .sort((a, b) => (b.projectedFp ?? 0) - (a.projectedFp ?? 0))
        .map((player) => ({
          player,
          key: searchKey(
            [displayName(player), player.marketName],
            [player.clubShort, player.club, player.clubName],
          ),
        })),
    [market, coaches],
  );

  const owned = useMemo(() => new Set(ids), [ids]);
  const full = ids.length >= SQUAD_SIZE;

  /** Huecos que quedan por puesto, en el orden del juego. */
  const missing = (Object.keys(QUOTA) as Array<keyof typeof QUOTA>)
    .map((position) => ({ position, left: QUOTA[position] - (check.counts[position] ?? 0) }))
    .filter((slot) => slot.left > 0);

  function verdict(player: Player): Verdict {
    if (player.isCoach) {
      if (coach?.id === player.id) return { ok: false, note: "Es tu entrenador", warn: false };
      return {
        ok: true,
        note: coach ? `Sustituye a ${displayName(coach)}` : null,
        warn: false,
      };
    }
    if (owned.has(player.id)) return { ok: false, note: "Ya en tu plantilla", warn: false };
    if (full) return { ok: false, note: "Plantilla completa: quita a alguien antes", warn: false };
    const position = player.position as keyof typeof QUOTA | null;
    if (position && (check.counts[position] ?? 0) >= QUOTA[position]) {
      return {
        ok: false,
        note: `Ya tienes ${QUOTA[position]} ${positionWord(position)}`,
        warn: false,
      };
    }
    if ((check.clubCounts[player.club ?? ""] ?? 0) >= MAX_PER_CLUB) {
      return {
        ok: false,
        note: `Ya tienes ${MAX_PER_CLUB} de ${player.clubShort ?? player.club}`,
        warn: false,
      };
    }
    if (player.registered === false && !player.availability) {
      return { ok: true, note: "Sin inscribir en la Euroliga", warn: true };
    }
    const over = (player.price ?? 0) - check.free;
    if (over > 0.001) return { ok: true, note: `Te pasas ${credits(over)}`, warn: true };
    return { ok: true, note: null, warn: false };
  }

  const searching = isSearching(query);

  const results = useMemo<Player[]>(() => {
    const inFilter = (player: Player) =>
      filter === "all"
        ? true
        : filter === "E"
          ? player.isCoach
          : !player.isCoach && player.position === filter;

    if (searching) {
      return search(
        index.filter((entry) => inFilter(entry.player)),
        query,
        (entry) => entry.key,
        LIMIT,
      ).map((entry) => entry.player);
    }

    // Sin texto: sugerencias. Entrenadores por proyección; jugadores fichables
    // de los puestos que faltan (o del filtrado), por índice de chollo.
    if (filter === "E" || (filter === "all" && full && !coach)) {
      return [...coaches]
        .filter((candidate) => candidate.id !== coach?.id)
        .sort((a, b) => (b.projectedFp ?? 0) - (a.projectedFp ?? 0))
        .slice(0, 8);
    }
    const wanted = filter === "all" ? missing.map((slot) => slot.position) : [filter];
    return market
      .filter((player) => !owned.has(player.id) && isSignable(player))
      .filter((player) => !wanted.length || wanted.includes(player.position as keyof typeof QUOTA))
      .filter((player) => verdict(player).ok)
      .sort((a, b) => (b.bargainScore ?? 0) - (a.bargainScore ?? 0))
      .slice(0, 8);
    // `verdict` no va en las dependencias: lee exactamente lo que ya está en ellas.
  }, [searching, query, filter, index, market, coaches, owned, full, coach, check]);

  function pick(player: Player) {
    const outcome = verdict(player);
    if (!outcome.ok) {
      setAnnounce(`${displayName(player)}: ${outcome.note ?? "no se puede fichar"}.`);
      return "stay" as const;
    }
    const left = SQUAD_SIZE - ids.length - 1;
    const free = check.free - (player.price ?? 0) + (player.isCoach ? (coach?.price ?? 0) : 0);
    onAdd(player.id);
    setAnnounce(
      // Corto: tiene que caber en una línea de la hoja del móvil.
      `${displayName(player)} ${player.isCoach ? "es tu entrenador" : "fichado"} · ` +
        (player.isCoach ? "" : `${left} ${left === 1 ? "plaza" : "plazas"} y `) +
        (free >= 0 ? `${credits(free)} libres` : `${credits(-free)} de más`),
    );
    setQuery("");
    if (once.current) {
      once.current = false;
      setFilter("all");
      return;
    }
    return "stay" as const;
  }

  const caption = searching
    ? results.length
      ? `${results.length === LIMIT ? `Primeros ${LIMIT}` : results.length} de «${query.trim()}»`
      : null
    : filter === "E" || (filter === "all" && full && !coach)
      ? "Entrenadores, de más a menos proyección"
      : full
        ? null
        : filter === "all"
          ? "Mejores chollos para tus huecos"
          : `Mejor relación precio-proyección · ${positionWord(filter)}`;

  const filters = (
    <div className="fichar-filters" role="group" aria-label="Filtrar por puesto">
      {FILTERS.map((option) => (
        <button
          key={option.key}
          type="button"
          className="chip"
          aria-pressed={filter === option.key}
          // El teclado se queda abierto al cambiar de puesto.
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => setFilter(option.key)}
        >
          {option.label}
          {option.key !== "all" && option.key !== "E" ? (
            <span className="fichar-quota num">
              {check.counts[option.key] ?? 0}/{QUOTA[option.key]}
            </span>
          ) : option.key === "E" ? (
            <span className="fichar-quota num">{coach ? 1 : 0}/1</span>
          ) : null}
        </button>
      ))}
    </div>
  );

  return (
    <section className="fichar" aria-label="Fichar jugadores">
      <div className="fichar-head">
        <span className="control-label">Fichar</span>
        <span className="fichar-free num">
          {check.free >= 0 ? `${credits(check.free)} libres` : `${credits(-check.free)} de más`}
        </span>
      </div>

      <SearchBox
        label="Buscar a quién fichar"
        placeholder="Nombre o club"
        query={query}
        onQuery={setQuery}
        opener={openBox}
        onClosed={() => {
          once.current = false;
          setFilter("all");
        }}
        results={results}
        keyOf={(player) => player.id}
        isBlocked={(player) => !verdict(player).ok}
        onPick={pick}
        desktop="inline"
        asked={filter !== "all"}
        filters={filters}
        caption={caption}
        status={announce}
        closeLabel="Listo"
        empty={
          searching
            ? `Nadie en el mercado con «${query.trim()}»${
                filter !== "all"
                  ? ` entre los ${FILTERS.find((option) => option.key === filter)?.label.toLowerCase()}`
                  : ""
              }.`
            : full && coach
              ? "Plantilla completa. Quita a alguien en la cancha para hacerle hueco, o busca por nombre para comparar."
              : null
        }
        renderItem={(player) => <Option player={player} outcome={verdict(player)} />}
      />
    </section>
  );
}

function Option({ player, outcome }: { player: Player; outcome: Verdict }) {
  return (
    <span className="fichar-opt" data-fichar={player.id}>
      {(player.thumb ?? player.image) ? (
        <Avatar src={player.thumb ?? player.image} name={player.name ?? player.marketName ?? "?"} />
      ) : player.clubCrestThumb ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          className="avatar avatar-crest"
          src={player.clubCrestThumb}
          alt=""
          loading="lazy"
        />
      ) : (
        <span className="avatar avatar-initials" aria-hidden>
          {initials(player.name ?? player.marketName)}
        </span>
      )}

      <span className="fichar-who">
        <span className="fichar-name">{displayName(player)}</span>
        <span className="fichar-meta">
          {/* "Club · puesto", como en el mercado; sin el punto gris, que era un
              resto del color por puesto. */}
          {player.clubShort ?? player.club ?? "—"} ·{" "}
          {player.isCoach ? "Entrenador" : positionLabel(player.position)}
          {player.availability ? <AvailabilityTag player={player} /> : null}
        </span>
        {outcome.note ? (
          <span className={`fichar-note${outcome.warn ? " is-warn" : ""}`}>{outcome.note}</span>
        ) : null}
      </span>

      <span className="fichar-figs">
        <span className="fichar-proj num">
          {player.projectedFp === null ? "—" : num(effectiveProjection(player))}
          <small>pts</small>
        </span>
        <span className="fichar-price num">{credits(player.price)}</span>
      </span>

      <span className="fichar-add" aria-hidden>
        {outcome.ok ? (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
            <path d="M12 6v12M6 12h12" strokeLinecap="round" />
          </svg>
        ) : null}
      </span>
    </span>
  );
}
