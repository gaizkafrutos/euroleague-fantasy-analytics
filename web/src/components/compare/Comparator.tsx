"use client";

/** Comparar. Dos jugadores son un duelo (Duel.tsx); tres o cuatro, la tabla
 *  (CompareTable.tsx). La selección vive en la URL (`?ids=1,2`) para poder
 *  compartirla. */
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import SearchBox from "@/components/search/SearchBox";
import { clubColor } from "@/lib/club-colors";
import { rivals } from "@/lib/duel";
import { credits, num, positionLabel } from "@/lib/format";
import { isSearching, search, searchKey } from "@/lib/search";
import type { NextGame } from "@/lib/types";

import CompareTable from "./CompareTable";
import Duel, { Corner, type Fighter } from "./Duel";

export interface CompareRow {
  id: number;
  name: string;
  /** «Vezenkov»: para el cartel y el veredicto. */
  surname: string;
  club: string;
  position: string | null;
  isCoach: boolean;
  image: string | null;
  poster: string | null;
  card: string | null;
  crest: string | null;
  color: string;
  ink: string;
  /** Puntos por encima de lo normal a su precio. */
  extra: number | null;
  /** Se puede recomendar: ni duda, ni baja, ni casi sin jugar. */
  fit: boolean;
  price: number | null;
  projectedFp: number | null;
  projectedIfPlays: number | null;
  playProb: number | null;
  valueProjected: number | null;
  expectedMinutes: number | null;
  fpAvg: number | null;
  lastFp: number | null;
  form: number | null;
  consistency: number | null;
  gamesPlayed: number | null;
  startedRate: number | null;
  ptsAvg: number | null;
  rebAvg: number | null;
  astAvg: number | null;
  pirAvg: number | null;
  floor: number | null;
  ceiling: number | null;
  p90: number | null;
  expectedChange: number | null;
  riseProb: number | null;
  difficulty: number | null;
  next: NextGame | null;
  bargainScore: number | null;
  fpFloor: number | null;
  fpCeiling: number | null;
  availability: string | null;
  out: boolean;
}

/** Lo mínimo para buscar y validar la URL; va en el HTML. */
export interface CompareIndexEntry {
  id: number;
  name: string;
  /** El nombre del mercado, si no es el que se enseña. */
  alias?: string;
  club: string;
  position: string | null;
  isCoach: boolean;
  price: number | null;
  surname: string;
  /** Código del club, para su color. */
  code: string;
  /** Tiene foto propia en `/carteles/<id>.webp`. */
  photo: boolean;
}

/** Lo que basta para salir a la pista mientras llegan las filas completas. La
 *  foto va sin versión: es la misma dirección que pide antes de tiempo el guion
 *  de `comparar/page.tsx`. */
function toStage(entry: CompareIndexEntry): Fighter {
  const { bg, ink } = clubColor(entry.code);
  return { ...entry, color: bg, ink, card: null, crest: null, poster: entry.photo ? `/carteles/${entry.id}.webp` : null };
}

/** Un duelo ya montado, para quien llega sin nadie en mente. */
export interface SuggestedDuel {
  label: string;
  pair: [Contender, Contender];
}

export type Contender = Pick<CompareRow, "id" | "surname" | "card" | "crest" | "color" | "ink" | "projectedFp" | "price">;

/** Filas completas: se piden a `/comparar/datos` cuando hay a quién comparar. */
const DATA_URL = "/comparar/datos";

const MAX = 4;

export default function Comparator({ index: entries, duels }: { index: CompareIndexEntry[]; duels: SuggestedDuel[] }) {
  const router = useRouter();
  const params = useSearchParams();
  const known = useMemo(() => new Set(entries.map((entry) => entry.id)), [entries]);
  const ids = (params.get("ids") ?? "")
    .split(",")
    .map(Number)
    .filter((id, index, list) => known.has(id) && list.indexOf(id) === index)
    .slice(0, MAX);

  const [full, setFull] = useState<Map<number, CompareRow> | null>(null);
  const [failed, setFailed] = useState(false);
  const wanted = ids.length > 0;
  useEffect(() => {
    if (!wanted || full) return;
    let cancelled = false;
    fetch(DATA_URL)
      .then((response) => (response.ok ? response.json() : Promise.reject(response.status)))
      .then((rows: CompareRow[]) => {
        if (!cancelled) setFull(new Map(rows.map((row) => [row.id, row])));
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [wanted, full]);
  const picked = full ? ids.map((id) => full.get(id)).filter((row): row is CompareRow => Boolean(row)) : [];
  const duel = picked.length === 2 ? ([picked[0], picked[1]] as const) : null;

  const [query, setQuery] = useState("");
  /** Al buscar con dos en pista: a quién se cambia. Null añade a un tercero. */
  const [changing, setChanging] = useState<number | null>(null);
  const picker = useRef<HTMLDivElement>(null);
  const index = useMemo(
    () => entries.map((row) => ({ row, key: searchKey([row.name, row.alias], [row.club]) })),
    [entries],
  );
  const searching = isSearching(query);
  const results = search(
    index.filter((entry) => !ids.includes(entry.row.id)),
    query,
    (entry) => entry.key,
    12,
  ).map((entry) => entry.row);

  function setIds(next: number[]) {
    // El primero ya estaba en pantalla sin animar; los siguientes sí entran.
    document.documentElement.classList.remove("duelo-pintado");
    router.replace(`/comparar${next.length ? `?ids=${next.join(",")}` : ""}`, { scroll: false });
    setQuery("");
    setChanging(null);
  }

  function choose(id: number) {
    setIds(changing !== null && ids.includes(changing) ? ids.map((other) => (other === changing ? id : other)) : [...ids, id]);
  }

  /** El mismo buscador sirve para añadir y para cambiar. Se abre dentro del
   *  toque: el iPhone solo saca el teclado así. */
  function openSearch(replace: number | null) {
    setChanging(replace);
    const box = picker.current;
    const visible = [...(box?.querySelectorAll<HTMLElement>(".sb-trigger, .sb-page input") ?? [])].find((node) => node.offsetParent);
    if (visible?.matches("input")) {
      visible.focus({ preventScroll: true });
      box?.scrollIntoView({ block: "center" });
    } else visible?.click();
  }

  const changed = changing !== null ? full?.get(changing) : null;
  const searchBox =
    ids.length < MAX || changing !== null ? (
      <div className="duel-picker" ref={picker}>
        {ids.length ? (
          <span className="control-label" aria-live="polite">
            {changed ? `Cambiar a ${changed.surname} por…` : ids.length === 1 ? "Elige rival" : "Añadir a otro"}
          </span>
        ) : null}
        <SearchBox
          label="Añadir jugador a la comparación"
          placeholder="Nombre o equipo"
          query={query}
          onQuery={setQuery}
          results={results}
          keyOf={(row) => row.id}
          desktop="popover"
          empty={searching ? `Nadie con «${query.trim()}».` : null}
          renderItem={(row) => (
            <span className="sb-text">
              <b>{row.name}</b>
              <span>
                {row.club} · {row.isCoach ? "Entrenador" : positionLabel(row.position)} · {credits(row.price)}
              </span>
            </span>
          )}
          onPick={(row) => choose(row.id)}
        />
      </div>
    ) : null;

  if (!ids.length) {
    return (
      <div className="shell duel-start">
        <h1>¿A quién fichas?</h1>
        <p>Pon a dos frente a frente.</p>
        {searchBox}
        <ul className="duel-list" aria-label="Duelos de la jornada">
          {duels.map(({ label, pair }) => (
            <li key={label}>
              <Link href={`/comparar?ids=${pair[0].id},${pair[1].id}`} scroll={false} replace aria-label={`${pair[0].surname} contra ${pair[1].surname}`}>
                <Corner row={pair[0]} side={0} />
                <Corner row={pair[1]} side={1} />
                <span className="duel-tag">{label}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  if (failed) {
    return (
      <div className="shell duel-start">
        <h1>¿A quién fichas?</h1>
        <p>No se han podido cargar los datos. Recarga la página para reintentarlo.</p>
      </div>
    );
  }
  // El escenario sale con lo que ya trae la página; los asaltos, al llegar los
  // datos. Con tres o cuatro no hay escenario: se espera a la tabla.
  const onStage = ids.map((id) => {
    const stage = toStage(entries.find((entry) => entry.id === id)!);
    return { ...stage, ...full?.get(id), poster: stage.poster };
  });
  if (!full && ids.length > 2) return <div className="duel-wait" role="status" aria-label="Cargando la comparación" />;

  const suggestions = full && picked.length <= 2 ? rivals(picked[0], full.values()).filter((row) => !ids.includes(row.id)) : [];
  const rest = (
    <>
      {suggestions.length ? (
        <section className="duel-rivals">
          <h2>{duel ? `Otros rivales para ${picked[0].surname}` : `Rivales para ${picked[0].surname}`}</h2>
          <p>Mismo puesto y los más cercanos en precio.</p>
          <ul>
            {suggestions.map((row) => (
              <li key={row.id}>
                <button
                  type="button"
                  style={{ "--a": row.color, "--tinta": row.ink } as React.CSSProperties}
                  onClick={() => {
                    setIds([picked[0].id, row.id]);
                    window.scrollTo({ top: 0, behavior: "instant" });
                  }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={row.card ?? row.crest ?? ""} alt="" className={row.card ? undefined : "is-crest"} loading="lazy" />
                  <b>{row.surname}</b>
                  <span>
                    {num(row.projectedFp)} · {credits(row.price)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {searchBox}
    </>
  );

  if (ids.length <= 2) {
    return (
      <>
        <Duel
          // Otro rival es otro duelo: la entrada se repite.
          key={ids.join()}
          a={onStage[0]}
          b={onStage[1] ?? null}
          rows={duel}
          onChange={openSearch}
          onRemove={(id) => setIds(ids.filter((other) => other !== id))}
        />
        <div key={full ? "listo" : "espera"} className={`shell duel-rest${full ? "" : " is-waiting"}`}>
          {full ? rest : <p role="status">Cargando los datos…</p>}
          {duel ? (
            <details className="duel-all">
              <summary>Ver todos los datos</summary>
              <CompareTable picked={picked} onRemove={(id) => setIds(ids.filter((other) => other !== id))} />
            </details>
          ) : null}
        </div>
      </>
    );
  }

  return (
    <div className="shell duel-table">
      <h1>{picked.length === 3 ? "Tres candidatos" : "Cuatro candidatos"}</h1>
      <p>En cada fila, el mejor va marcado. Quita a uno hasta quedarte con dos y será un duelo.</p>
      <CompareTable picked={picked} onRemove={(id) => setIds(ids.filter((other) => other !== id))} />
      {searchBox}
    </div>
  );
}
