"use client";

/** Mi equipo: la cancha pintada con el color del club de tu capitán.
 *
 *  Primero la respuesta (a cuánto apunta el equipo), luego qué puedes mejorar y
 *  cuánto ganas, y debajo los once. Cada cifra que se enseña es la que de verdad
 *  puntúa en su sitio: el capitán doble y el banquillo la mitad.
 *
 *  Dos modos, uno solo de código: si el despliegue tiene token, se puede
 *  precargar el equipo real; si no, cualquiera arma los once y recibe el mismo
 *  análisis. Una página que solo sirve al dueño del token no sirve a nadie más. */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";

import ScoreRange from "@/components/advanced/ScoreRange";
import SquadSearch, { type Filter } from "@/components/team/SquadSearch";
import Contribution from "@/components/team/squad/Contribution";
import Court, { holes, type Spot } from "@/components/team/squad/Court";
import PlayerPanel from "@/components/team/squad/PlayerPanel";
import Score from "@/components/team/squad/Score";
import SquadDiagnosis from "@/components/team/squad/SquadDiagnosis";
import { EmptySlot, Token, type SlotPosition, type TokenRole } from "@/components/team/squad/Token";
import TradePlanPanel from "@/components/team/squad/TradePlanPanel";
import { useCourtMotion } from "@/components/team/squad/useCourtMotion";
import { useSolver } from "@/components/team/squad/useSolver";
import { sdOf, squadRange } from "@/lib/advanced";
import { AvailabilityTag } from "@/components/ui/primitives";
import { clubColor } from "@/lib/club-colors";
import { clubName } from "@/lib/clubs";
import { credits, displayName, num } from "@/lib/format";
import {
  DEFAULT_BUDGET,
  MAX_PER_CLUB,
  QUOTA,
  SQUAD_SIZE,
  STARTERS,
  TRADES_PER_ROUND,
  checkSquad,
  effectiveProjection,
  extractRosterIds,
  formationOf,
  manualRoles,
  rentInRole,
  scoredProjection,
  swapInLineup,
  toManual,
  tradeWindow,
  type Swap,
  type ManualLineup,
  type TradePlan,
} from "@/lib/squad";
import type { Jobs } from "@/lib/squad-math";
import { BUDGET_KEY, readSquad, writeSquad } from "@/lib/squad-storage";
import type { Player } from "@/lib/types";

/** La alineación elegida a mano, si la hay. Sin ella, la consola coloca sola. */
const LINEUP_KEY = "efa-lineup";

interface Props {
  market: Player[];
  coaches: Player[];
  /** Próxima jornada por jugar y jornadas de la fase regular: deciden si hay
   *  cuatro cambios o ventana ilimitada. */
  round: number;
  regularRounds: number;
  /** Si el despliegue tiene token y equipo configurados. Sin ellos el botón de
   *  cargar equipo solo servía para enseñar un aviso técnico a cada visitante. */
  rosterConfigured?: boolean;
  /** Cómo se calcula, al pie. */
  children?: ReactNode;
}

type RosterState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "unconfigured"; message: string }
  | { status: "error"; message: string }
  | { status: "ready"; count: number };

/** En el móvil la plantilla completa se reparte en tres vistas: seguidas eran
 *  siete pantallas. En escritorio se ven todas. */
const PANES = [
  { key: "equipo", label: "Equipo" },
  { key: "cambios", label: "Cambios" },
  { key: "analisis", label: "Análisis" },
] as const;
type Pane = (typeof PANES)[number]["key"];

export default function SquadConsole({
  market,
  coaches,
  round,
  regularRounds,
  rosterConfigured = false,
  children,
}: Props) {
  const root = useRef<HTMLDivElement>(null);
  const solve = useSolver(market, coaches);
  const [ids, setIds] = useState<number[]>([]);
  const [coachId, setCoachId] = useState<number | null>(null);
  const [budget, setBudget] = useState(DEFAULT_BUDGET);
  // Lo que se está escribiendo en el campo, que puede estar a medias ("100,").
  const [budgetText, setBudgetText] = useState(String(DEFAULT_BUDGET));
  useEffect(() => {
    setBudgetText((text) => (Number(text.replace(",", ".")) === budget ? text : String(budget)));
  }, [budget]);
  const [roster, setRoster] = useState<RosterState>({ status: "idle" });
  const [restored, setRestored] = useState(false);

  const byId = useMemo(
    () => new Map([...market, ...coaches].map((player) => [player.id, player])),
    [market, coaches],
  );
  const known = useMemo(() => new Set(byId.keys()), [byId]);

  const squad = useMemo(
    () => ids.map((id) => byId.get(id)).filter((player): player is Player => Boolean(player)),
    [ids, byId],
  );
  const coach = coachId !== null ? (byId.get(coachId) ?? null) : null;

  const check = useMemo(() => checkSquad(squad, budget, coach), [squad, budget, coach]);

  /* ------------------------------------------------------ alineación a mano */
  // Quinteto y sexto puntúan igual, así que la automática ya es la mejor; pero
  // cada uno alinea como quiere (y en el juego se cambia entre turnos). Con
  // una alineación a mano, TODAS las cifras de la cancha son las de esa.
  const [manual, setManual] = useState<ManualLineup | null>(null);
  /** El jugador tocado muestra sus opciones; `moving`, se está recolocando. */
  const [moving, setMoving] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);
  const [lineupError, setLineupError] = useState<string | null>(null);
  const custom = useMemo(() => manualRoles(squad, manual), [squad, manual]);
  const roles = custom ?? check.roles;
  const scored = custom ? Number(scoredProjection(custom, coach).toFixed(2)) : check.scored;
  const [swaps, setSwaps] = useState<Swap[]>([]);
  useEffect(() => {
    if (!ids.length) return setSwaps([]);
    let live = true;
    void solve("swaps", { ids, coach: coachId, budget }).then((found) => live && setSwaps(found));
    return () => {
      live = false;
    };
  }, [solve, ids, coachId, budget]);

  // Lo que aporta cada crédito en el sitio que ocupa: el capitán cuenta doble y
  // el banquillo la mitad. Un jugador de baja rinde 0 y va el primero.
  const weakest = useMemo(
    () =>
      [...squad]
        .filter((player) => (player.price ?? 0) > 0)
        .sort((a, b) => rentInRole(roles, a) - rentInRole(roles, b))
        .slice(0, 3),
    [squad, roles],
  );

  /* ------------------------------------------------------- plan de cambios */
  const tradeWin = useMemo(() => tradeWindow(round, regularRounds), [round, regularRounds]);
  const [tradeLimit, setTradeLimit] = useState<number>(TRADES_PER_ROUND);
  const [plan, setPlan] = useState<TradePlan | null>(null);
  const [planning, setPlanning] = useState(false);
  const [pane, setPane] = useState<Pane>("equipo");
  const full = squad.length >= SQUAD_SIZE && coach !== null;
  const limit = tradeWin.unlimited ? Infinity : tradeLimit;
  useEffect(() => {
    // Solo con la plantilla completa y dentro del presupuesto.
    if (!full || check.free < -1e-6) {
      setPlan(null);
      setPlanning(false);
      return;
    }
    let live = true;
    setPlanning(true);
    void solve("plan", { ids, coach: coachId, budget, limit }).then((found) => {
      if (!live) return;
      setPlan(found);
      setPlanning(false);
    });
    return () => {
      live = false;
    };
  }, [solve, full, ids, coachId, budget, limit, check.free]);

  function applyPlan() {
    if (!plan) return;
    keepForUndo("Plan aplicado");
    setPane("equipo");
    toTop();
    setIds(plan.players.map((player) => player.id));
    setCoachId(plan.coach?.id ?? null);
  }

  // Horquilla de la jornada: cada jugador con su multiplicador real.
  const range = useMemo(() => {
    if (!squad.length) return null;
    const entries = [
      ...roles.starters.map((player) => ({
        player,
        multiplier: player.id === roles.captain?.id ? 2 : 1,
      })),
      ...(roles.sixth ? [{ player: roles.sixth, multiplier: 1 }] : []),
      ...roles.bench.map((player) => ({ player, multiplier: 0.5 })),
      ...(coach ? [{ player: coach, multiplier: 1 }] : []),
    ].map(({ player, multiplier }) => {
      const mean = effectiveProjection(player);
      return { multiplier, mean, sd: sdOf(player, mean) };
    });
    return squadRange(entries);
  }, [squad.length, roles, coach]);

  const topClub = useMemo(() => {
    const entries = Object.entries(check.clubCounts).sort((a, b) => b[1] - a[1]);
    return entries[0] ?? null;
  }, [check.clubCounts]);

  /* ------------------------------------------------------------ persistencia */
  // Antes de pintar: si no, se vería un instante la cancha vacía.
  useLayoutEffect(() => {
    const saved = readSquad();
    setIds(saved.ids);
    setCoachId(saved.coach);
    try {
      const stored = Number(window.localStorage.getItem(BUDGET_KEY));
      if (stored >= 50 && stored <= 200) setBudget(stored);
      const lineup = window.localStorage.getItem(LINEUP_KEY);
      if (lineup) setManual(JSON.parse(lineup) as ManualLineup);
    } catch {
      /* idem */
    }
    setRestored(true);
  }, []);

  useEffect(() => {
    // Sin esta guarda, el primer render (vacío) machacaría lo guardado antes
    // de que se llegue a leer.
    if (!restored) return;
    writeSquad({ ids, coach: coachId });
    try {
      window.localStorage.setItem(BUDGET_KEY, String(budget));
      if (manual) window.localStorage.setItem(LINEUP_KEY, JSON.stringify(manual));
      else window.localStorage.removeItem(LINEUP_KEY);
    } catch {
      /* idem */
    }
  }, [ids, coachId, budget, manual, restored]);

  // Si la plantilla cambia y la alineación a mano deja de cuadrar (ha salido
  // alguien de ella), se vuelve a la automática en vez de enseñar algo roto.
  useEffect(() => {
    if (restored && manual && squad.length === SQUAD_SIZE && !custom) setManual(null);
  }, [restored, manual, squad.length, custom]);

  function closePanel() {
    const id = picked;
    setPicked(null);
    setMoving(false);
    setLineupError(null);
    if (id !== null) root.current?.querySelector<HTMLElement>(`.tok[data-id="${id}"]`)?.focus({ preventScroll: true });
  }

  function pick(id: number) {
    setLineupError(null);
    if (!moving || picked === null) {
      if (picked === id) closePanel();
      else setPicked(id);
      return;
    }
    if (picked === id) {
      setMoving(false);
      return;
    }
    const result = swapInLineup(squad, manual ?? toManual(check.roles), picked, id);
    if ("error" in result) {
      setLineupError(result.error);
      return;
    }
    // Cada cambio suelto también se puede deshacer, no solo vaciar y rellenar.
    keepForUndo("Cambio hecho");
    setManual(result.lineup);
    setPicked(null);
    setMoving(false);
  }

  function makeCaptain(id: number) {
    const player = byId.get(id);
    keepForUndo(player ? `Capitán: ${displayName(player)}` : "Capitán cambiado");
    setManual({ ...(manual ?? toManual(roles)), captain: id });
    setPicked(null);
  }

  /* ---------------------------------------------------------------- acciones */
  const loadRoster = useCallback(async () => {
    setRoster({ status: "loading" });
    try {
      const response = await fetch("/api/mi-equipo");
      const data = await response.json();
      if (!data.configured) {
        setRoster({ status: "unconfigured", message: data.message });
        return;
      }
      if (!data.ok) {
        setRoster({ status: "error", message: data.message });
        return;
      }
      const found = extractRosterIds(data.payload, known);
      if (!found.length) {
        setRoster({
          status: "error",
          message:
            "La respuesta llegó bien pero no se reconoció ningún jugador. " +
            "Puede que Fantaking haya cambiado la forma del payload.",
        });
        return;
      }
      const foundPlayers = found.filter((id) => !byId.get(id)?.isCoach);
      const foundCoach = found.find((id) => byId.get(id)?.isCoach) ?? null;
      setIds(foundPlayers.slice(0, SQUAD_SIZE));
      setCoachId(foundCoach);
      setRoster({ status: "ready", count: found.length });
    } catch (error) {
      setRoster({ status: "error", message: (error as Error).message });
    }
  }, [known, byId]);

  function add(id: number) {
    const player = byId.get(id);
    if (!player) return;
    remember(id);
    if (player.isCoach) {
      setCoachId(id);
    } else {
      if (ids.includes(id) || ids.length >= SQUAD_SIZE) return;
      setIds((previous) => [...previous, id]);
    }
    // Con el último fichaje el buscador deja su sitio a la cancha. Se dice y se
    // lleva hasta ella: antes la página saltaba arriba del todo sin explicarlo.
    const players = ids.length + (player.isCoach ? 0 : 1);
    if (!full && players === SQUAD_SIZE && (player.isCoach || coachId !== null)) {
      keepForUndo("Equipo completo");
      showCourt();
    }
  }

  /** Lleva a la cancha cuando ya está pintada. */
  function showCourt() {
    afterPaint(() =>
      document.getElementById("quinteto")?.scrollIntoView({ behavior: "instant", block: "start" }),
    );
  }

  function remove(id: number) {
    const player = byId.get(id);
    keepForUndo(player ? `${displayName(player)}, fuera` : "Jugador quitado");
    setPicked(null);
    setMoving(false);
    if (id === coachId) setCoachId(null);
    else setIds((previous) => previous.filter((value) => value !== id));
  }

  const [building, setBuilding] = useState(false);

  function autofill() {
    if (building) return;
    setBuilding(true);
    const ready = best?.budget === budget ? Promise.resolve(best) : solve("build", { budget });
    void ready.then((built) => {
      keepForUndo(ids.length || coachId !== null ? "Plantilla sustituida" : "Equipo montado", true);
      setPane("equipo");
      setIds(built.players.map((player) => player.id));
      setCoachId(built.coach?.id ?? null);
      setManual(null);
      setPicked(null);
      // Es el mejor para este presupuesto: así no se vuelve a calcular.
      if (built.players.length === SQUAD_SIZE) setBest(built);
      setBuilding(false);
      toTop();
    });
  }

  // Vaciar o rellenar machaca la plantilla de un toque: se guarda la anterior
  // unos segundos para poder deshacerlo.
  const [undo, setUndo] = useState<{
    message: string;
    ids: number[];
    coachId: number | null;
    manual: ManualLineup | null;
  } | null>(null);

  const [undoPaused, setUndoPaused] = useState(false);

  useEffect(() => {
    if (!undo || undoPaused) return;
    const timer = window.setTimeout(() => setUndo(null), 10000);
    return () => window.clearTimeout(timer);
  }, [undo, undoPaused]);

  function keepForUndo(message: string, always = false) {
    remember();
    if (always || ids.length || coachId !== null) setUndo({ message, ids, coachId, manual });
  }

  function restoreUndo() {
    if (!undo) return;
    remember();
    setIds(undo.ids);
    setCoachId(undo.coachId);
    setManual(undo.manual);
    setUndo(null);
  }

  function clear() {
    keepForUndo("Plantilla vaciada");
    setPicked(null);
    setMoving(false);
    toTop();
    setIds([]);
    setCoachId(null);
  }

  // El mejor equipo con TU presupuesto (voraz + búsqueda local, a menos de medio
  // punto del óptimo exacto). Espera a que se suelte el deslizador.
  const [best, setBest] = useState<Jobs["build"]["get"] | null>(null);
  useEffect(() => {
    if (!full || best?.budget === budget) return;
    let live = true;
    const timer = setTimeout(() => {
      void solve("build", { budget }).then((built) => live && setBest(built.players.length === SQUAD_SIZE ? built : null));
    }, 120);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [solve, full, budget, best?.budget]);
  const optimalScored = best?.budget === budget ? best.scored : null;

  const atOptimum =
    full && typeof optimalScored === "number" && Math.abs(scored - optimalScored) < 0.05;

  const lineup = useMemo(() => ({ roles, coachId }), [roles, coachId]);
  const remember = useCourtMotion(root, lineup);

  /** Un cambio grande se ve desde arriba: la cifra y la cancha. */
  function toTop() {
    if (window.scrollY > 200) window.scrollTo({ top: 0, behavior: "instant" });
  }

  /* ------------------------------------------------------------ la cancha */
  const openSearch = useRef<((filter: Filter) => void) | null>(null);
  const openSlot = (position: SlotPosition | null) => openSearch.current?.(position ?? "all");
  const gaps = holes(squad, roles.starters);
  const spots: Spot[] = [
    ...roles.starters.map((player) => ({ player, position: player.position as SlotPosition | null })),
    ...gaps.court.map((position) => ({ player: null, position })),
  ];
  // El sexto, si falta, es el primer hueco que queda fuera de la pista.
  const benchGaps = roles.sixth ? gaps.rest : gaps.rest.slice(1);
  const chosen = picked !== null ? (byId.get(picked) ?? null) : null;

  function roleOf(player: Player): TokenRole {
    if (player.isCoach) return "coach";
    if (player.id === roles.captain?.id) return "captain";
    if (player.id === roles.sixth?.id) return "sixth";
    return roles.bench.some((other) => other.id === player.id) ? "bench" : "starter";
  }

  const spot = ({ player, position }: Spot, key: string | number, role: TokenRole) =>
    player ? (
      <Token
        key={player.id}
        player={player}
        role={roleOf(player)}
        picked={picked === player.id}
        target={moving && picked !== player.id && !player.isCoach}
        onPick={pick}
      />
    ) : (
      <EmptySlot key={`hueco-${key}`} position={position} role={role} onOpen={openSlot} />
    );

  // El servidor no sabe qué hay guardado: manda la invitación a empezar. A quien
  // ya tiene equipo no se le enseña (`equipo-guardado`, en la página).
  const empty = !squad.length && !coach;
  const paint = roles.captain ?? coach;
  const { bg, ink } = paint ? clubColor(paint.club) : { bg: "var(--brand)", ink: "var(--on-brand)" };
  const missing = [
    squad.length < SQUAD_SIZE
      ? `${SQUAD_SIZE - squad.length} ${SQUAD_SIZE - squad.length === 1 ? "jugador" : "jugadores"}`
      : null,
    coach ? null : "el entrenador",
  ].filter(Boolean);
  // Desde la alineación que se está viendo, que puede ser la puesta a mano.
  const gain = plan ? plan.after - scored : 0;

  /** Hasta completar la plantilla no hay pestañas: se ve todo seguido. */
  const paneClass = (key: Pane) => `once-pane${!full || pane === key ? " is-active" : ""}`;

  const search = (
    <SquadSearch
      market={market}
      coaches={coaches}
      ids={ids}
      coach={coach}
      check={check}
      onAdd={add}
      opener={openSearch}
    />
  );

  return (
    <div className={`cancha once${restored ? " is-ready" : ""}`} ref={root}>
      <style>{`:root{--pista:${bg};--pista-tinta:${ink}}`}</style>
      <div className="once-top">
      <section className={`once-stage is-pista${full && pane !== "equipo" ? " is-short" : ""}`} aria-label="Tu equipo">
        {full ? (
          <div className="mk-tabs only-narrow" role="group" aria-label="Qué ver de tu equipo">
            {PANES.map((item) => (
              <button
                key={item.key}
                type="button"
                aria-pressed={pane === item.key}
                onClick={() => {
                  setPicked(null);
                  setPane(item.key);
                }}
              >
                {item.label}
              </button>
            ))}
          </div>
        ) : null}

        <header className="once-head">
          {empty ? (
            <>
              <h1 className="once-start">Monta tu equipo</h1>
              <p>
                Diez jugadores, un entrenador y {credits(budget)}. Toca un hueco para fichar o empieza con el mejor
                equipo y cámbialo a tu gusto.
              </p>
              <button type="button" className="once-go" onClick={autofill} aria-busy={building}>
                {building ? "Montando el equipo…" : `Montar el mejor equipo con ${credits(budget)}`}
              </button>
            </>
          ) : (
            <>
              <h1>
                Tu equipo apunta a <Score value={scored} unit="puntos" />
              </h1>
              <p>
                {full && range
                  ? `Jornada ${round}. 8 de cada 10 veces, entre ${num(range.p10, 0)} y ${num(range.p90, 0)}.`
                  : `Jornada ${round}, con los que llevas.`}
              </p>
              {check.free < -1e-6 ? null : !full ? (
                <button type="button" className="once-better" onClick={() => openSearch.current?.(squad.length < SQUAD_SIZE ? "all" : "E")}>
                  Te {SQUAD_SIZE - squad.length > 1 ? "faltan" : "falta"} {missing.join(" y ")}
                </button>
              ) : planning || plan?.steps.length ? (
                <button
                  type="button"
                  className="once-better"
                  disabled={planning}
                  onClick={() => {
                    setPane("cambios");
                    afterPaint(() => {
                      if (window.innerWidth > 760) document.getElementById("plan-cambios")?.scrollIntoView({ block: "start" });
                    });
                  }}
                >
                  {planning || !plan
                    ? "Buscando mejoras…"
                    : `Gana ${num(gain)} puntos con ${plan.used} ${plan.used === 1 ? "cambio" : "cambios"}`}
                </button>
              ) : (
                <span className="once-best">
                  {atOptimum ? `Es el mejor equipo con ${credits(budget)}` : "Ningún cambio merece la pena"}
                </span>
              )}
            </>
          )}
        </header>

        <div className={paneClass("equipo")}>
          <h2 id="quinteto">
            Quinteto
            {roles.starters.length === STARTERS ? <span> {formationOf(roles.starters)}</span> : null}
          </h2>
          <Court spots={spots}>{(item, index) => spot(item, index, "starter")}</Court>
        </div>
      </section>

      <div className={`once-band ${paneClass("equipo")}`}>
        {check.problems.length ? (
          <ul className="notice cancha-problems">
            {check.problems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
        ) : null}

        {check.alerts.length ? (
          <ul className="notice cancha-alerts" aria-label="Avisos de disponibilidad">
            {check.alerts.map((player) => (
              <li key={player.id}>
                <AvailabilityTag player={player} />
                <b>{displayName(player)}</b>
                <span>
                  {player.availability?.label}
                  {player.availability?.level === "out" ? ": esta jornada cuenta como 0." : "."}
                </span>
              </li>
            ))}
          </ul>
        ) : null}

        {full ? null : search}

        <section className="once-row is-full">
          <h2>
            Sexto hombre y entrenador <b>100 %</b>
          </h2>
          <p>Suman todos sus puntos.</p>
          <div>
            {spot({ player: roles.sixth, position: gaps.rest[0] ?? null }, "sexto", "sixth")}
            {spot({ player: coach, position: "E" }, "entrenador", "coach")}
          </div>
        </section>

        <section className="once-row is-half">
          <h2>
            Banquillo <b>50 %</b>
          </h2>
          <p>Suman la mitad: aquí, los más baratos.</p>
          <div>
            {roles.bench.map((player) => spot({ player, position: null }, player.id, "bench"))}
            {benchGaps.map((position, index) => spot({ player: null, position }, `banco-${index}`, "bench"))}
          </div>
        </section>

        {custom ? (
          <p className="once-manual">
            Alineación puesta a mano
            {check.scored - scored > 0.05 ? `: la automática da ${num(check.scored)}` : ""}.{" "}
            <button
              type="button"
              className="text-button"
              onClick={() => {
                keepForUndo("Alineación automática");
                setManual(null);
                closePanel();
              }}
            >
              Volver a la automática
            </button>
          </p>
        ) : null}

        <section className="once-money" aria-labelledby="creditos">
          <h2 id="creditos">Créditos</h2>
          {empty ? null : <dl className="cancha-figures">
            <div>
              <dt>Gastado</dt>
              <dd>
                {num(check.spent)}
                <em>/{num(budget, Number.isInteger(budget) ? 0 : 1)}</em>
              </dd>
            </div>
            <div className={check.free < -1e-6 ? "is-bad" : undefined}>
              <dt>{check.free < -1e-6 ? "Te pasas" : "Te quedan"}</dt>
              <dd>{num(Math.abs(check.free))}</dd>
            </div>
            <div>
              <dt>Del mismo club</dt>
              <dd title={topClub ? clubName(topClub[0]) : undefined}>
                {topClub ? topClub[1] : 0}
                <em>/{MAX_PER_CLUB}</em>
              </dd>
            </div>
          </dl>}
          {/* Deslizador para tantear y campo para la cifra exacta: tras la J1 el
              presupuesto de cada uno tiene decimales (100,7, por ejemplo), y
              una décima puede decidir si un jugador cabe. */}
          <div className="once-budget">
            <label className="control">
              <span className="control-label">Tu presupuesto</span>
              <input
                className="input num budget-input"
                type="number"
                inputMode="decimal"
                min={50}
                max={200}
                step={0.1}
                value={budgetText}
                aria-label="Presupuesto en créditos"
                onChange={(event) => {
                  setBudgetText(event.target.value);
                  const value = Number(event.target.value.replace(",", "."));
                  if (Number.isFinite(value) && value >= 50 && value <= 200) setBudget(roundBudget(value));
                }}
                onBlur={() => setBudgetText(String(budget))}
              />
            </label>
            {/* Pasada la J1 el presupuesto de cada uno es lo que vale su plantilla
                hoy más lo que tiene en caja. El juego enseña la caja; con ella,
                la cuenta sale sola. */}
            {squad.length ? (
              <label className="control">
                <span className="control-label">O tu caja</span>
                <input
                  className="input num"
                  type="number"
                  inputMode="decimal"
                  step={0.1}
                  min={0}
                  value={Number(Math.max(check.free, 0).toFixed(1))}
                  onChange={(event) => {
                    const cash = Number(event.target.value);
                    if (Number.isFinite(cash) && cash >= 0) setBudget(roundBudget(check.spent + cash));
                  }}
                />
              </label>
            ) : null}
          </div>
          <div className="once-actions">
            {empty || atOptimum ? null : (
              <button type="button" className="button-ghost" onClick={autofill} aria-busy={building}>
                {building ? "Montando el equipo…" : `Montar el mejor equipo con ${credits(budget)}`}
              </button>
            )}
            {rosterConfigured ? (
              // Es el equipo de la cuenta configurada en el despliegue (la del autor),
              // no el de quien visita: el texto no puede prometer otra cosa.
              <button type="button" className="button-ghost" onClick={loadRoster}>
                {roster.status === "loading" ? "Cargando…" : "Cargar el equipo del autor"}
              </button>
            ) : null}
            {squad.length || coach ? (
              <button type="button" className="text-button" onClick={clear}>
                Vaciar
              </button>
            ) : null}
          </div>
          {roster.status === "unconfigured" || roster.status === "error" ? <p className="notice">{roster.message}</p> : null}
        </section>
      </div>
      </div>

      {squad.length ? (
        <div className={`once-more shell ${paneClass("cambios")}`}>
          {full ? (
            <TradePlanPanel
              round={round}
              tradeWin={tradeWin}
              tradeLimit={tradeLimit}
              onTradeLimit={setTradeLimit}
              overBudget={check.free < -1e-6}
              planning={planning}
              plan={plan}
              now={scored}
              budget={budget}
              onApply={applyPlan}
            />
          ) : null}
          <SquadDiagnosis weakest={weakest} swaps={swaps} roles={roles} free={check.free} />
          {full ? search : null}
        </div>
      ) : null}

      {full ? (
        <div className={`once-more shell ${paneClass("analisis")}`}>
          {range ? (
            <section className="cancha-range" aria-labelledby="horquilla">
              <div className="cancha-section-head">
                <h2 id="horquilla">Horquilla de la jornada</h2>
                <p>La proyección es una media; la jornada, una tirada. Cada jugador con su dispersión y su multiplicador.</p>
              </div>
              <ScoreRange range={range} optimal={optimalScored} />
            </section>
          ) : null}
          <Contribution roles={roles} scored={scored} coach={coach} />
        </div>
      ) : null}

      {children}

      <div className="toast-region" aria-live={chosen ? undefined : "polite"}>
        {chosen ? (
          <PlayerPanel
            player={chosen}
            role={roleOf(chosen)}
            moving={moving}
            error={lineupError}
            onMove={squad.length === SQUAD_SIZE && !chosen.isCoach ? () => setMoving(true) : null}
            onCaptain={squad.length === SQUAD_SIZE && roleOf(chosen) === "starter" ? () => makeCaptain(chosen.id) : null}
            onRemove={() => remove(chosen.id)}
            onClose={closePanel}
          />
        ) : undo ? (
          <div
            className="toast"
            onPointerEnter={() => setUndoPaused(true)}
            onPointerLeave={() => setUndoPaused(false)}
            onFocus={() => setUndoPaused(true)}
            onBlur={() => setUndoPaused(false)}
          >
            <span>{undo.message}</span>
            <button type="button" onClick={restoreUndo}>
              Deshacer
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** Después del próximo pintado: lo que acaba de cambiar ya se ve. */
function afterPaint(run: () => void): void {
  window.requestAnimationFrame(() => window.setTimeout(run, 0));
}

/** Los créditos del juego van en décimas: 100,70000000001 es 100,7. */
function roundBudget(value: number): number {
  return Math.round(value * 10) / 10;
}
