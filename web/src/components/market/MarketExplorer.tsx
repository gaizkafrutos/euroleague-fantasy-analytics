"use client";

/** Explorador de mercado.
 *
 *  Tres decisiones de diseño que no son obvias:
 *
 *  1. En móvil no hay tabla. Una tabla de once columnas en 390 px es scroll
 *     horizontal, y nadie compara jugadores haciendo scroll lateral. Ahí se
 *     pintan fichas, con las tres cifras que deciden y nada más.
 *  2. Tres columnas llevan barra de fondo. Solo tres: si la llevaran todas, la
 *     tabla sería un gráfico de barras ilegible.
 *  3. Los filtros viven en la URL. Si filtras pívots por debajo de 12 créditos
 *     y pasas el enlace, al otro lado se ve lo mismo que estás viendo tú.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";

import { markTraveler } from "@/components/motion/TravelingPhoto";
import SearchBox from "@/components/search/SearchBox";
import Sparkline from "@/components/charts/Sparkline";
import AddToSquad from "@/components/team/AddToSquad";
import ValueScatter from "@/components/charts/ValueScatter";
import { BarCell, Delta, PlayerCell } from "@/components/ui/primitives";
import { credits, displayName, num, percent } from "@/lib/format";
import { absenceNote, fixtureLabel, fixtureName, playRisk, projectionNote, turnLabel } from "@/lib/projection";
import { isSearching, matchRank, search, searchKey, type SearchKey } from "@/lib/search";
import type { Player, Team } from "@/lib/types";

type SortKey =
  | "bargainScore"
  | "price"
  | "projectedFp"
  | "valueProjected"
  | "fpAvg"
  | "form"
  | "minutesAvg"
  | "consistency"
  | "priceDeltaLast"
  | "expectedChange"
  | "difficulty";

/** Filas por tanda, igual en el móvil y en el escritorio: con 50 la página
 *  pintaba cien filas (tabla y lista) y era la más lenta de la web. */
const PAGE_SIZE = 25;

/** Las columnas con `optional` no se ven por defecto: se añaden desde el botón
 *  "Columnas". Con todas a la vez la tabla no cabía a 1440 px y la última
 *  quedaba cortada. */
/** Nombres completos para el selector de orden del móvil: "Min" se leía
 *  como "mínimo" y "Revalor." como una abreviatura sin más. */
const SORT_NAME: Partial<Record<SortKey, string>> = {
  expectedChange: "Revalorización esperada",
  valueProjected: "Puntos por crédito",
  minutesAvg: "Minutos",
  bargainScore: "Índice de chollo",
};

const SORT_GROUPS: Array<{ label: string; keys: SortKey[] }> = [
  { label: "Para fichar", keys: ["bargainScore", "projectedFp", "valueProjected", "expectedChange"] },
  { label: "Rendimiento", keys: ["fpAvg", "minutesAvg", "consistency"] },
  { label: "Precio y calendario", keys: ["price", "difficulty"] },
];

const COLUMNS: Array<{ key: SortKey; label: string; title: string; optional?: boolean }> = [
  // Precio y variación comparten celda: son el mismo dato mirado a dos tiempos,
  // y la tabla ya usa ese patrón en Forma y en Minutos.
  { key: "price", label: "Precio", title: "Precio y variación en la última jornada" },
  {
    key: "expectedChange",
    label: "Revalorización",
    title:
      "Variación de precio esperada (créditos), contando que puede no jugar. Orientativa: depende de lo que puntúe, y eso se acierta solo a medias",
  },
  {
    key: "projectedFp",
    label: "Proyección",
    title: "Puntos fantasy esperados la próxima jornada, entera salvo que esté en el parte de lesiones",
  },
  { key: "valueProjected", label: "Pts/cr", title: "Puntos proyectados por crédito" },
  {
    key: "fpAvg",
    label: "Media",
    title: "Media de puntos fantasy por partido jugado",
    optional: true,
  },
  {
    key: "minutesAvg",
    label: "Min",
    title: "Minutos por partido y su tendencia (los esperados, en el detalle)",
    optional: true,
  },
  { key: "consistency", label: "Regularidad", title: "1 − desviación/media de lo que ya puntuó: 1 = repite, 0 = lotería", optional: true },
  {
    key: "difficulty",
    label: "Calendario",
    title: "Próximo rival y dificultad de los 3 próximos (100 = lo más duro)",
    optional: true,
  },
  {
    key: "bargainScore",
    label: "Índice",
    title: "Índice de chollo: percentil de lo que proyecta por encima de lo normal a su precio",
  },
];

/** Las columnas que llevan barra proporcional. */
const BARRED: Partial<Record<SortKey, true>> = {
  projectedFp: true,
  valueProjected: true,
  bargainScore: true,
};

function metric(player: Player, key: SortKey): number | null {
  switch (key) {
    case "price":
      return player.price;
    case "priceDeltaLast":
      return player.priceDeltaLast;
    case "expectedChange":
      return player.outlook?.expectedChange ?? null;
    case "projectedFp":
      return player.projectedFp;
    case "valueProjected":
      return player.valueProjected ?? player.valuePerCredit;
    case "fpAvg":
      return player.perf.fpAvg;
    case "form":
      return player.perf.form;
    case "minutesAvg":
      return player.perf.minutesAvg;
    case "consistency":
      return player.perf.consistency;
    case "difficulty":
      return player.schedule.difficulty;
    case "bargainScore":
      return player.bargainScore;
  }
}

interface Props {
  players: Player[];
  teams: Team[];
  /** Puntos de los últimos partidos jugados de cada uno, por id. */
  details: Record<string, number[]>;
  hasPrices: boolean;
}

export default function MarketExplorer({ players, teams, details, hasPrices }: Props) {
  const router = useRouter();

  const [query, setQuery] = useState("");
  const [positions, setPositions] = useState<Set<string>>(new Set());
  const [team, setTeam] = useState("");
  const [maxPrice, setMaxPrice] = useState<number | null>(null);
  const [minGames, setMinGames] = useState(0);
  const [risingOnly, setRisingOnly] = useState(false);
  const [minPrice, setMinPrice] = useState(0);
  const [hideOut, setHideOut] = useState(false);
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({
    key: hasPrices ? "bargainScore" : "fpAvg",
    desc: true,
  });
  const [view, setView] = useState<"tabla" | "grafico">("tabla");
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [extraColumns, setExtraColumns] = useState<Set<SortKey>>(new Set());
  const [columnsOpen, setColumnsOpen] = useState(false);

  const deferredQuery = useDeferredValue(query);
  const hydrated = useRef(false);

  const priceCeiling = useMemo(() => {
    const prices = players.map((p) => p.price ?? 0).filter((value) => value > 0);
    return prices.length ? Math.ceil(Math.max(...prices)) : 30;
  }, [players]);

  /* ------------------------------------------------------------- URL: leer */
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const pos = params.get("pos");
    if (pos) setPositions(new Set(pos.split(",").filter((value) => "GFC".includes(value))));
    if (params.get("q")) setQuery(params.get("q") ?? "");
    if (params.get("club")) setTeam(params.get("club") ?? "");
    const max = Number(params.get("max"));
    if (max > 0) setMaxPrice(max);
    const games = Number(params.get("min"));
    if (games > 0) setMinGames(games);
    if (params.get("alza") === "1") setRisingOnly(true);
    const floor = Number(params.get("desde"));
    if (floor > 0) setMinPrice(floor);
    if (params.get("sinbajas") === "1") setHideOut(true);
    if (params.get("vista") === "grafico") setView("grafico");
    const cols = params.get("cols");
    if (cols) {
      setExtraColumns(
        new Set(
          cols
            .split(",")
            .filter((key) => COLUMNS.some((column) => column.optional && column.key === key)) as SortKey[],
        ),
      );
    }
    const key = params.get("orden") as SortKey | null;
    if (key && COLUMNS.some((column) => column.key === key)) {
      setSort({ key, desc: params.get("dir") !== "asc" });
    }
    hydrated.current = true;
  }, []);

  /* ----------------------------------------------------------- URL: escribir */
  useEffect(() => {
    // Antes de leer la URL no se escribe: si no, el primer render la borraría.
    if (!hydrated.current) return;
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (positions.size) params.set("pos", [...positions].join(","));
    if (team) params.set("club", team);
    if (maxPrice !== null && maxPrice < priceCeiling) params.set("max", String(maxPrice));
    if (minGames) params.set("min", String(minGames));
    if (risingOnly) params.set("alza", "1");
    if (minPrice) params.set("desde", String(minPrice));
    if (hideOut) params.set("sinbajas", "1");
    if (view === "grafico") params.set("vista", "grafico");
    if (extraColumns.size) params.set("cols", [...extraColumns].join(","));
    const isDefaultSort = sort.key === (hasPrices ? "bargainScore" : "fpAvg") && sort.desc;
    if (!isDefaultSort) {
      params.set("orden", sort.key);
      if (!sort.desc) params.set("dir", "asc");
    }
    const search = params.toString();
    const url = `${window.location.pathname}${search ? `?${search}` : ""}`;
    window.history.replaceState(null, "", url);
  }, [
    query,
    positions,
    team,
    maxPrice,
    minPrice,
    hideOut,
    minGames,
    risingOnly,
    view,
    sort,
    priceCeiling,
    hasPrices,
    extraColumns,
  ]);

  // Se busca también por el nombre del mercado: los que no cruzan con el censo
  // no tienen `name`, y sin esto eran inencontrables.
  const keys = useMemo(
    () =>
      new Map<number, SearchKey>(
        players.map((player) => [
          player.id,
          searchKey([displayName(player), player.marketName], [player.clubShort, player.club, player.clubName]),
        ]),
      ),
    [players],
  );

  const filtered = useMemo(() => {
    const searching = isSearching(deferredQuery);
    return players.filter((player) => {
      const key = keys.get(player.id);
      if (searching && (!key || matchRank(key, deferredQuery) === null)) return false;
      if (positions.size && (!player.position || !positions.has(player.position))) return false;
      if (team && player.club !== team) return false;
      if (maxPrice !== null && (player.price ?? 0) > maxPrice) return false;
      if (minGames && (player.perf.gamesPlayed ?? 0) < minGames) return false;
      if (risingOnly && (player.perf.minutesShareTrend ?? 0) <= 0) return false;
      if (minPrice && (player.price ?? 0) < minPrice) return false;
      if (hideOut && (player.availability?.level === "out" || player.registered === false)) return false;
      return true;
    });
  }, [players, keys, deferredQuery, positions, team, maxPrice, minPrice, hideOut, minGames, risingOnly]);

  const sorted = useMemo(() => {
    return [...filtered].sort((a, b) => {
      const left = metric(a, sort.key);
      const right = metric(b, sort.key);
      if (left === null || left === undefined) return 1;
      if (right === null || right === undefined) return -1;
      return sort.desc ? right - left : left - right;
    });
  }, [filtered, sort]);

  /** Máximo de cada columna con barra, sobre lo que hay filtrado.
   *
   *  La barra codifica magnitud, así que arranca en cero: la mitad de la barra
   *  es la mitad del máximo. (Antes se normalizaba entre mínimo y máximo, y una
   *  proyección de 8 salía casi vacía frente a una de 31 que no es cuatro veces
   *  más, sino menos de cuatro.) */
  const maxima = useMemo(() => {
    const result = {} as Record<SortKey, number>;
    for (const key of Object.keys(BARRED) as SortKey[]) {
      let max = 0;
      for (const player of filtered) {
        const value = metric(player, key);
        if (typeof value === "number" && Number.isFinite(value) && value > max) max = value;
      }
      result[key] = max || 1;
    }
    return result;
  }, [filtered]);

  function share(value: number | null | undefined, key: SortKey): number | null {
    if (typeof value !== "number" || !Number.isFinite(value)) return null;
    return Math.max(0, Math.min(1, value / maxima[key]));
  }

  /** Los de la hoja de búsqueda del móvil: primero el apellido que casa. */
  const matches = useMemo(
    () => search(sorted, deferredQuery, (player) => keys.get(player.id) ?? { name: "", club: "" }, 30),
    [sorted, deferredQuery, keys],
  );

  const shownColumns = COLUMNS.filter((column) => !column.optional || extraColumns.has(column.key));

  function toggleColumn(key: SortKey) {
    setExtraColumns((previous) => {
      const next = new Set(previous);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  const activeFilters =
    (team ? 1 : 0) +
    (maxPrice !== null && maxPrice < priceCeiling ? 1 : 0) +
    (minGames ? 1 : 0) +
    (minPrice ? 1 : 0) +
    (hideOut ? 1 : 0) +
    (risingOnly ? 1 : 0);

  // Cualquier cambio de filtro u orden reinicia la paginación: si no, el
  // usuario se queda mirando la fila 80 de una lista que ya es otra.
  useEffect(() => {
    setVisible(PAGE_SIZE);
  }, [deferredQuery, positions, team, maxPrice, minPrice, hideOut, minGames, risingOnly, sort]);

  function togglePosition(position: string) {
    setPositions((previous) => {
      const next = new Set(previous);
      if (next.has(position)) next.delete(position);
      else next.add(position);
      return next;
    });
  }

  function applySort(key: SortKey) {
    setSort((previous) => (previous.key === key ? { key, desc: !previous.desc } : { key, desc: true }));
  }

  function reset() {
    setQuery("");
    setPositions(new Set());
    setTeam("");
    setMaxPrice(null);
    setMinGames(0);
    setMinPrice(0);
    setHideOut(false);
    setRisingOnly(false);
  }

  /** Clic en cualquier punto de la fila. El enlace del nombre sigue ahí para el
   *  teclado y para "abrir en pestaña nueva"; esto es solo comodidad. */
  function openPlayer(event: React.MouseEvent<HTMLTableRowElement>, id: number) {
    const target = event.target as HTMLElement;
    if (target.closest("a, button")) return;
    markTraveler(target);
    router.push(`/jugador/${id}`);
  }

  const rows = sorted.slice(0, visible);
  // La columna de tendencia necesita dos partidos: con uno solo sería una
  // columna entera de guiones.
  const hasTrend = rows.some((player) => (details[String(player.id)]?.length ?? 0) >= 2);

  /** Texto de ayuda de cada celda (lo que antes iba en el `title` de cada td). */
  function cellTitle(player: Player, key: SortKey): string | undefined {
    switch (key) {
      case "price":
        return priceTitle(player);
      case "projectedFp":
        return projectionNote(player);
      case "fpAvg":
        return `Último partido: ${num(player.perf.lastFp)} · forma (últimos 5): ${num(player.perf.form)}`;
      case "minutesAvg":
        return typeof player.expectedMinutes === "number"
          ? `Esperados la próxima jornada: ${num(player.expectedMinutes)} min`
          : undefined;
      case "difficulty":
        return nextTitle(player);
      default:
        return undefined;
    }
  }

  /** Contenido de cada celda. Las variaciones que acompañan a una cifra
   *  (precio, forma, minutos) solo aparecen si hay variación. */
  function cell(player: Player, key: SortKey): React.ReactNode {
    const bar = (value: number | null | undefined, digits = 1, strong = false) => (
      <BarCell
        value={value}
        fraction={share(value, key)}
        digits={digits}
        strong={strong}
        active={sort.key === key}
      />
    );
    switch (key) {
      case "price":
        return (
          <>
            {credits(player.price)}
            <span className="cell-delta is-past">
              <Delta value={player.priceDeltaLast} digits={1} quiet />
            </span>
          </>
        );
      case "expectedChange":
        return <Revalue player={player} />;
      case "projectedFp":
        return (
          <span className="projection-cell">
            {bar(player.projectedFp)}
            <PlayRisk player={player} />
          </span>
        );
      case "valueProjected":
        return bar(player.valueProjected ?? player.valuePerCredit, 2);
      // Media y forma comparten celda: la forma es la media de los últimos
      // cinco, y lo que importa de ella es cuánto se separa de la media.
      case "fpAvg":
        return (
          <>
            {num(player.perf.fpAvg)}
            <span className="cell-delta">
              <Delta value={player.perf.formDelta} quiet />
            </span>
          </>
        );
      case "minutesAvg":
        return (
          <>
            {num(player.perf.minutesAvg)}
            <span className="cell-delta">
              <Delta value={player.perf.minutesTrend} quiet />
            </span>
          </>
        );
      case "consistency":
        return reliable(player);
      case "difficulty":
        return (
          <>
            <span
              className="muted"
              style={{ fontSize: "0.8em" }}
              title={player.schedule.next ? fixtureName(player.schedule.next) : undefined}
            >
              {player.schedule.next ? fixtureLabel(player.schedule.next) : ""}
            </span>{" "}
            {num(player.schedule.difficulty, 0)}
          </>
        );
      case "bargainScore":
        return bar(player.bargainScore, 0, true);
      default:
        return num(metric(player, key));
    }
  }

  return (
    <div className="stack" style={{ "--gap": "18px" } as React.CSSProperties}>
      {/* ---------------------------------------------------------- filtros */}
      <div className="filter-bar">
        {/* Aquí buscar es filtrar: la tabla cambia mientras se escribe. En el
            móvil la hoja enseña los mismos jugadores; tocar uno abre su ficha y
            «Ver en la lista» se queda con el filtro puesto. */}
        <div className="filter-search">
          <SearchBox
            label="Filtrar por jugador o equipo"
            placeholder="Filtrar por jugador o equipo"
            query={query}
            onQuery={setQuery}
            results={matches}
            keyOf={(player) => player.id}
            desktop="field"
            empty={isSearching(query) ? `Nadie con «${query.trim()}» entre estos filtros.` : null}
            renderItem={(player) => (
              <span className="sb-row">
                <PlayerCell player={player} linked={false} />
                <span className="sb-figs num">
                  <b>{num(player.projectedFp)}</b>
                  <span>{credits(player.price)}</span>
                </span>
              </span>
            )}
            onPick={(player) => router.push(`/jugador/${player.id}`)}
            footer={(close) =>
              isSearching(query) && sorted.length ? (
                <button type="button" className="button-primary" onClick={close}>
                  Ver {sorted.length === 1 ? "el resultado" : `los ${sorted.length}`} en la lista
                </button>
              ) : null
            }
          />
        </div>

        <button
          type="button"
          className="chip filter-toggle"
          aria-expanded={filtersOpen}
          onClick={() => setFiltersOpen((open) => !open)}
        >
          Filtros
          {activeFilters ? <span className="chip-count">{activeFilters}</span> : null}
        </button>

        {/* Las columnas a demanda solo existen en la tabla de escritorio. */}
        {view === "tabla" ? (
          <button
            type="button"
            className="chip filter-toggle only-wide"
            aria-expanded={columnsOpen}
            onClick={() => setColumnsOpen((open) => !open)}
          >
            Columnas
            {extraColumns.size ? <span className="chip-count">{extraColumns.size}</span> : null}
          </button>
        ) : null}

        <div className="segmented filter-view">
          <button type="button" aria-pressed={view === "tabla"} onClick={() => setView("tabla")}>
            Tabla
          </button>
          <button type="button" aria-pressed={view === "grafico"} onClick={() => setView("grafico")}>
            Nube
          </button>
        </div>
      </div>

      {/* El puesto es el filtro que se usa siempre: a la vista, no plegado. */}
      <div className="filter-pos" role="group" aria-label="Puesto">
        <button
          type="button"
          className="chip"
          aria-pressed={positions.size === 0}
          onClick={() => setPositions(new Set())}
        >
          Todos
        </button>
        {(["G", "F", "C"] as const).map((position) => (
          <button
            key={position}
            type="button"
            className="chip"
            aria-pressed={positions.has(position)}
            onClick={() => togglePosition(position)}
          >
            {position === "G" ? "Bases" : position === "F" ? "Aleros" : "Pívots"}
          </button>
        ))}
      </div>

      {view === "tabla" && columnsOpen ? (
        <div className="column-picker only-wide" role="group" aria-label="Columnas visibles">
          <span className="control-label">Añadir columnas</span>
          <div className="row" style={{ gap: 6 }}>
            {COLUMNS.filter((column) => column.optional).map((column) => (
              <button
                key={column.key}
                type="button"
                className="chip"
                aria-pressed={extraColumns.has(column.key)}
                title={column.title}
                onClick={() => toggleColumn(column.key)}
              >
                {column.label}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {/* Ordenar sin cabecera de tabla: en el móvil no hay dónde pinchar. Va
          a la vista, no dentro de Filtros, y con dirección: antes siempre
          ordenaba de mayor a menor y no había forma de ver los más baratos. */}
      {view === "tabla" ? (
        <div className="sort-row only-narrow">
          <label className="control filter-sort">
            <span className="control-label">Ordenar por</span>
            <select
              className="select"
              value={sort.key}
              onChange={(event) => setSort({ key: event.target.value as SortKey, desc: sort.desc })}
            >
              {/* Nueve criterios en tres grupos: en una lista seguida había que
                  leerlos todos para encontrar el que se buscaba. */}
              {SORT_GROUPS.map((group) => (
                <optgroup key={group.label} label={group.label}>
                  {group.keys.map((key) => (
                    <option key={key} value={key}>
                      {SORT_NAME[key] ?? COLUMNS.find((column) => column.key === key)?.label ?? key}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="chip sort-dir"
            onClick={() => setSort({ key: sort.key, desc: !sort.desc })}
            aria-label={sort.desc ? "Mayor primero. Cambiar a menor primero" : "Menor primero. Cambiar a mayor primero"}
          >
            <span aria-hidden>{sort.desc ? "↓" : "↑"}</span>
            {sort.desc ? "Mayor primero" : "Menor primero"}
          </button>
        </div>
      ) : null}

      <div className={`filter-panel${filtersOpen ? " is-open" : ""}`}>
        <label className="control filter-team">
          <span className="control-label">Equipo</span>
          <select className="select" value={team} onChange={(event) => setTeam(event.target.value)}>
            <option value="">Todos</option>
            {teams.map((entry) => (
              <option key={entry.code} value={entry.code}>
                {entry.short ?? entry.name}
              </option>
            ))}
          </select>
        </label>

        {hasPrices ? (
          <label className="control filter-price">
            <span className="control-label">
              Precio máximo · {maxPrice !== null ? `${num(maxPrice)} cr` : "sin límite"}
            </span>
            <input
              className="slider"
              type="range"
              min={1}
              max={priceCeiling}
              step={0.5}
              value={maxPrice ?? priceCeiling}
              onChange={(event) => setMaxPrice(Number(event.target.value))}
            />
          </label>
        ) : null}

        {hasPrices ? (
          <label className="control filter-half">
            <span className="control-label">Precio mínimo</span>
            <select
              className="select"
              value={minPrice}
              onChange={(event) => setMinPrice(Number(event.target.value))}
            >
              {[0, 5, 8, 10, 12, 15].map((value) => (
                <option key={value} value={value}>
                  {value === 0 ? "Sin mínimo" : `${value} cr o más`}
                </option>
              ))}
            </select>
          </label>
        ) : null}

        <label className="control filter-half">
          <span className="control-label">Mínimo de partidos</span>
          <select
            className="select"
            value={minGames}
            onChange={(event) => setMinGames(Number(event.target.value))}
          >
            {[0, 3, 5, 10, 20].map((value) => (
              <option key={value} value={value}>
                {value === 0 ? "Sin mínimo" : `${value}+`}
              </option>
            ))}
          </select>
        </label>

        {/* Dos interruptores, un solo grupo: en el móvil eran dos bloques con
            su título cada uno para un solo botón. */}
        <div className="control">
          <span className="control-label">Disponibilidad y rol</span>
          <div className="row" style={{ gap: 6 }}>
            <button
              type="button"
              className="chip"
              aria-pressed={hideOut}
              onClick={() => setHideOut((value) => !value)}
              title="Quita a los que están de baja para la próxima jornada o sin inscribir"
            >
              Ocultar bajas
            </button>
            <button
              type="button"
              className="chip"
              aria-pressed={risingOnly}
              onClick={() => setRisingOnly((value) => !value)}
              title="Solo jugadores que están ganando peso en la rotación de su equipo"
            >
              Rol al alza
            </button>
          </div>
        </div>

        {activeFilters ? (
          <button type="button" className="button-ghost filter-reset" onClick={reset}>
            Limpiar filtros
          </button>
        ) : null}
      </div>

      {/* ------------------------------------------------------------ vista */}
      {view === "grafico" ? (
        <div className="card">
          <div className="card-head">
            <div>
              <div className="card-title">Precio contra rendimiento esperado</div>
              <p className="card-note" style={{ margin: "4px 0 0" }}>
                Cada punto es un jugador: por encima de la diagonal, rinde más de lo que cuesta.
              </p>
            </div>
          </div>
          <ValueScatter players={sorted} />
        </div>
      ) : rows.length === 0 ? (
        <div className="empty-state">
          <p style={{ margin: 0 }}>Ningún jugador cumple esos filtros.</p>
          <button type="button" className="button-ghost" onClick={reset}>
            Limpiar filtros
          </button>
        </div>
      ) : (
        <>
          {/* -------------------------------------------------- escritorio */}
          <div className="table-wrap only-wide" tabIndex={0} role="region" aria-label="Tabla del mercado">
            <table className="data is-scrollable">
              <thead>
                <tr>
                  <th scope="col">Jugador</th>
                  {shownColumns.map((column) => (
                    <th
                      key={column.key}
                      scope="col"
                      className="num"
                      aria-sort={
                        sort.key === column.key
                          ? sort.desc
                            ? "descending"
                            : "ascending"
                          : undefined
                      }
                    >
                      <button
                        type="button"
                        className="th-sort"
                        title={column.title}
                        onClick={() => applySort(column.key)}
                      >
                        {column.label}
                        <span className="th-arrow" aria-hidden>
                          {sort.key === column.key ? (sort.desc ? "↓" : "↑") : ""}
                        </span>
                      </button>
                    </th>
                  ))}
                  {hasTrend ? <th scope="col">Últimos</th> : null}
                </tr>
              </thead>
              <tbody>
                {rows.map((player) => (
                  <tr
                    key={player.id}
                    className="is-clickable"
                    onClick={(event) => openPlayer(event, player.id)}
                  >
                    <td>
                      {/* El botón va en la celda del nombre: una columna más no
                          cabía a 1440 px. */}
                      <span className="player-cell-row">
                        <PlayerCell player={player} />
                        <AddToSquad id={player.id} name={displayName(player)} compact />
                      </span>
                    </td>
                    {shownColumns.map((column) => (
                      <td key={column.key} className="num" title={cellTitle(player, column.key)}>
                        {cell(player, column.key)}
                      </td>
                    ))}
                    {hasTrend ? (
                      <td>
                        <Sparkline
                          values={details[String(player.id)] ?? []}
                          label={`Últimos partidos de ${displayName(player)}`}
                        />
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* ------------------------------------------------------- móvil
              Una fila por jugador, no una tarjeta: con tarjetas de 220 px
              los 50 primeros ocupaban 11.000 px. La proyección manda a la
              derecha; precio, revalorización y el resto, en una línea. */}
          <ul className="market-rows only-narrow">
            {rows.map((player) => {
              const risk = playRisk(player);
              return (
                <li key={player.id}>
                  <Link className="market-row" href={`/jugador/${player.id}`} prefetch={false}>
                    <PlayerCell player={player} linked={false} />
                    <span className="market-row-proj">
                      <b className="num">{num(player.projectedFp)}</b>
                      <i>{risk !== null ? `${percent(risk)} juega` : (absenceNote(player, true) ?? "puntos")}</i>
                    </span>
                    <span className="market-row-meta num">
                      <span>
                        <b>{credits(player.price)}</b>
                      </span>
                      <span>
                        revalor. <Revalue player={player} />
                      </span>
                      <span>{num(player.valueProjected ?? player.valuePerCredit, 2)} pts/cr</span>
                      {/* Sin el índice: la lista ya va ordenada por él y, con
                          "revalor." escrito, la línea no cabía en 390 px. */}
                    </span>
                  </Link>
                  {/* Fuera del enlace: un botón dentro de un <a> es HTML inválido. */}
                  <div className="market-row-add">
                    <AddToSquad id={player.id} name={displayName(player)} compact />
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}

      {view === "tabla" && sorted.length > 0 ? (
        <div className="table-footer">
          <span className="num">
            {Math.min(visible, sorted.length)} de {sorted.length}
            {sorted.length !== players.length ? ` (${players.length} en total)` : ""}
          </span>
          {visible < sorted.length ? (
            <button
              type="button"
              className="button-ghost"
              onClick={() => setVisible((current) => current + PAGE_SIZE)}
            >
              Mostrar {Math.min(PAGE_SIZE, sorted.length - visible)} más
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/** Aviso de que la proyección lleva descontada la probabilidad de no jugar. */
function PlayRisk({ player }: { player: Player }) {
  const risk = playRisk(player);
  if (risk === null) return null;
  return (
    <span className={`play-risk${risk === 0 ? " is-out" : ""}`} aria-label={`${percent(risk)} de que juegue`}>
      {percent(risk)}
    </span>
  );
}

function nextTitle(player: Player): string | undefined {
  const next = player.schedule.next;
  if (!next) return undefined;
  const turn = turnLabel(next);
  return [
    `${fixtureName(next)} el ${new Intl.DateTimeFormat("es-ES", { weekday: "long", day: "numeric", timeZone: "Europe/Madrid" }).format(new Date(next.date))}`,
    turn ? `turno ${next.turn} de ${next.turns}` : null,
    `${percent(next.winProb)} de ganar`,
    next.restDays !== null ? `${next.restDays} días de descanso` : null,
    next.doubleWeek ? "semana doble" : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** Variación de precio esperada, con la probabilidad en el title. Verde/rojo
 *  vía `deltaClass`, como el resto de variaciones de la tabla. */
function Revalue({ player }: { player: Player }) {
  const outlook = player.outlook;
  if (!outlook || player.availability?.level === "out") return <span className="muted">—</span>;
  const change = Math.round(outlook.expectedChange * 10) / 10;
  return (
    <span
      title={`Umbral ${num(outlook.breakEven)} pts · ${percent(outlook.riseProb)} de probabilidad de subir`}
    >
      <Delta value={change} digits={1} />
    </span>
  );
}

/** Con menos de tres partidos no hay regularidad que medir: con uno es 0 por
 *  definición, y eso no es un jugador irregular sino falta de muestra. */
function reliable(player: Player): string {
  if (player.perf.consistency === null || player.perf.consistency === undefined) return "—";
  return (player.perf.gamesPlayed ?? 0) >= 3 ? percent(player.perf.consistency) : "—";
}

/** Con precios desfasados, el precio es el pendiente: el title dice cuál enseña
 *  el juego ahora mismo. */
function priceTitle(player: Player): string | undefined {
  if (typeof player.priceGame === "number") {
    return `Precio al cerrar la jornada (${
      player.pricePendingSource === "modelo" ? "estimado" : "calculado por el juego"
    }). Ahora mismo en el juego: ${credits(player.priceGame)}.`;
  }
  return player.priceDeltaLast ? "Variación en la última jornada" : undefined;
}
