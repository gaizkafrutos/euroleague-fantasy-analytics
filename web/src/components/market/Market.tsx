"use client";

/** Mercado: una baraja de jugadores vista de dos maneras.
 *
 *  De cerca, uno a pantalla completa con el color de su club; de lejos, todos
 *  como cromos. Lo que ordena la baraja es la decisión elegida arriba (fichar,
 *  capitán…), así que acercarse o alejarse no cambia de lista. La tabla y la
 *  nube, con todos los datos, son las otras dos vistas y se cargan al pedirlas.
 *
 *  La decisión, la vista, los filtros y el jugador viven en la dirección. */
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { flushSync } from "react-dom";

import { flyPhoto } from "@/components/motion/page-move";
import AddToSquad from "@/components/team/AddToSquad";
import { toFicha, type Ficha } from "@/lib/ficha";
import { num, percent, signed } from "@/lib/format";
import { isSearching, matchRank, searchKey } from "@/lib/search";
import type { Player, Team } from "@/lib/types";
import { patchUrl } from "@/lib/url-state";

import SquadLine from "./SquadLine";

const MarketExplorer = dynamic(() => import("./MarketExplorer"), {
  loading: () => <p className="mk-note">Cargando la tabla…</p>,
});

type View = "cerca" | "cromos" | "tabla" | "grafico";

const VIEWS: Array<{ key: View; label: string }> = [
  { key: "cerca", label: "Uno a uno" },
  { key: "cromos", label: "Todos" },
  { key: "tabla", label: "Tabla" },
  { key: "grafico", label: "Nube" },
];

interface Decision {
  key: string;
  label: string;
  /** Qué ordena la baraja, en palabras. */
  order: string;
  value: (f: Ficha) => number | null;
  /** La cifra del cromo: la misma que ordena. */
  figure: (f: Ficha) => string;
  /** Las tres de cerca. */
  figures: (f: Ficha) => Array<[string, string]>;
}

const DECISIONS: Decision[] = [
  {
    key: "fichar",
    label: "Fichar",
    order: "Puntos que proyecta por encima de lo normal a su precio",
    value: (f) => f.extra,
    figure: (f) => signed(f.extra),
    figures: (f) => [[num(f.points), "puntos"], [num(f.price), "créditos"], [signed(f.extra), "sobre lo normal"]],
  },
  {
    key: "capitan",
    label: "Capitán",
    order: "Puntos que proyecta. El capitán cuenta doble",
    value: (f) => f.points,
    figure: (f) => num(f.points),
    figures: (f) => [[num(f.points), "puntos"], [num(f.points * 2), "de capitán"], [num(f.price), "créditos"]],
  },
  {
    key: "entrenador",
    label: "Entrenador",
    order: "Puntos que proyecta, según sus opciones de ganar",
    value: (f) => f.points,
    figure: (f) => num(f.points),
    figures: (f) => [[num(f.points), "puntos"], [num(f.price), "créditos"], [percent(f.chance), "de ganar"]],
  },
  {
    key: "suben",
    label: "Suben",
    order: "Probabilidad de que suba su precio tras la jornada",
    value: (f) => f.chance,
    figure: (f) => percent(f.chance),
    figures: (f) => [[num(f.points), "puntos"], [num(f.price), "créditos"], [percent(f.chance), "de subir"]],
  },
  {
    key: "minutos",
    label: "Minutos",
    order: "Minutos por partido que ha ganado últimamente",
    value: (f) => f.moreMinutes,
    figure: (f) => signed(f.moreMinutes),
    figures: (f) => [[num(f.minutes), "minutos"], [signed(f.moreMinutes), "más que antes"], [num(f.price), "créditos"]],
  },
];

const POSITIONS: Array<[string, string]> = [["G", "Bases"], ["F", "Aleros"], ["C", "Pívots"]];
const PRICES = [5, 7, 9, 11, 13, 15];
/** Cromos por tanda; al acercarse al final se pintan más. */
const BATCH = 45;

/** Quien pide menos movimiento en su teléfono lo tiene también aquí. */
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

interface Filters {
  positions: string;
  max: number;
  query: string;
}

const NO_FILTERS: Filters = { positions: "", max: 0, query: "" };

interface Props {
  players: Player[];
  coaches: Player[];
  teams: Team[];
  details: Record<string, number[]>;
  hasPrices: boolean;
  minGames: number;
}

/** Lo que hay que mover el carril para pasar de un jugador al siguiente. */
function stepOf(rail: HTMLElement) {
  const [first, second] = rail.children;
  if (!first) return 0;
  const box = first.getBoundingClientRect();
  return second ? second.getBoundingClientRect().left - box.left : box.width;
}

export default function Market({ players, coaches, teams, details, hasPrices, minGames }: Props) {
  const [view, setView] = useState<View>("cerca");
  const [which, setWhich] = useState(0);
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [at, setAt] = useState(0);
  const [shown, setShown] = useState(BATCH);
  const root = useRef<HTMLDivElement>(null);
  const rail = useRef<HTMLDivElement>(null);
  const more = useRef<HTMLLIElement>(null);
  /** Sube cada vez que hay que llevar la vista al jugador `at`. */
  const [placing, setPlacing] = useState(0);
  /** Dónde estaba cada cromo antes de filtrar u ordenar. */
  const before = useRef<Map<string, DOMRect> | null>(null);
  const loaded = useRef(false);
  const decision = DECISIONS[which];

  const everyone = useMemo(() => players.map((player) => toFicha(player, minGames)), [players, minGames]);
  const benches = useMemo(() => coaches.map((player) => toFicha(player, minGames)), [coaches, minGames]);

  function deal(next: number, wanted: Filters): Ficha[] {
    const { key, value } = DECISIONS[next];
    const coach = key === "entrenador";
    const searching = isSearching(wanted.query);
    return (coach ? benches : everyone)
      .filter(
        (f) =>
          (coach || !wanted.positions || wanted.positions.includes(f.position)) &&
          (!wanted.max || f.price <= wanted.max) &&
          (!searching || matchRank(searchKey([f.name], [f.club]), wanted.query) !== null),
      )
      .sort((a, b) => Number(b.fit) - Number(a.fit) || (value(b) ?? -Infinity) - (value(a) ?? -Infinity) || b.points - a.points);
  }
  // `deal` solo lee lo que ya está en las dependencias.
  const deck = useMemo(() => deal(which, filters), [which, filters, everyone, benches]);
  const index = Math.min(at, Math.max(deck.length - 1, 0));
  const current: Ficha | undefined = deck[index];
  const near = view === "cerca";

  /* ------------------------------------------------------------ dirección */
  /** Pone lo que dice la dirección. Devuelve la baraja que resulta. */
  function readUrl(fixed?: View) {
    const params = new URLSearchParams(window.location.search);
    const wanted = Math.max(0, DECISIONS.findIndex((item) => item.key === params.get("ver")));
    const next: Filters = {
      positions: (params.get("pos") ?? "").split(",").filter((item) => item && "GFC".includes(item)).join(","),
      max: Math.max(0, Number(params.get("max")) || 0),
      query: params.get("q") ?? "",
    };
    const asked = params.get("vista") as View | null;
    // Enlaces de antes: los filtros que solo tiene la tabla llevan a la tabla.
    const tableOnly = ["orden", "club", "cols", "min", "desde", "alza", "sinbajas"].some((key) => params.has(key));
    const found = deal(wanted, next).findIndex((f) => String(f.id) === params.get("j"));
    setWhich(wanted);
    setFilters(next);
    setAt(Math.max(0, found));
    setShown(Math.max(BATCH, found + BATCH));
    setView(fixed ?? (VIEWS.some((item) => item.key === asked) ? asked! : tableOnly ? "tabla" : "cerca"));
    setPlacing((count) => count + 1);
  }

  useLayoutEffect(() => {
    readUrl();
    loaded.current = true;
    // La puso la página mientras no se sabía la vista (`mercado/page.tsx`).
    document.documentElement.classList.remove("vista-aparte");
  }, []);

  const write = useRef(() => {});
  write.current = () => {
    if (!loaded.current) return;
    patchUrl({
      ver: which ? decision.key : null,
      vista: near ? null : view,
      // En la tabla y la nube, los filtros los escribe ella.
      ...(near || view === "cromos"
        ? {
            pos: filters.positions || null,
            max: filters.max ? String(filters.max) : null,
            q: filters.query.trim() || null,
            j: index && current ? String(current.id) : null,
          }
        : {}),
    });
  };
  // Al pasar jugadores deprisa no se escribe cada uno: Safari lo corta a los 100.
  useEffect(() => {
    const wait = window.setTimeout(() => write.current(), 200);
    return () => window.clearTimeout(wait);
  }, [which, view, filters, index]);

  /* ---------------------------------------------------------------- carril */
  function goTo(next: number, smooth = true) {
    const node = rail.current;
    node?.scrollTo({ left: stepOf(node) * next, behavior: smooth && !calm() ? "smooth" : "instant" });
  }

  /** Las flechas: cuentan desde el jugador al que se va, no desde el que pasa por
   *  el centro; si no, pulsar cinco veces seguidas avanzaba dos. */
  const aim = useRef<{ at: number; until: number } | null>(null);
  function stepBy(by: number) {
    const now = performance.now();
    const from = aim.current && aim.current.until > now ? aim.current.at : index;
    const next = Math.min(Math.max(0, from + by), deck.length - 1);
    aim.current = { at: next, until: now + 600 };
    goTo(next);
  }

  useLayoutEffect(() => {
    // La decisión elegida, entera y en el centro: también al llegar por un enlace.
    const tab = root.current?.querySelector<HTMLElement>('.mk-tabs [aria-pressed="true"]');
    const tabs = tab?.parentElement;
    if (tab && tabs) {
      const box = tab.getBoundingClientRect();
      const around = tabs.getBoundingClientRect();
      tabs.scrollBy({
        left: box.left + box.width / 2 - around.left - around.width / 2,
        behavior: placing > 1 && !calm() ? "smooth" : "instant",
      });
    }
    if (near) goTo(index, false);
    else if (view === "cromos" && index) showCard(index);
  }, [placing]);

  // El jugador que queda en el centro es el elegido. El navegador debería dejarlo
  // centrado, pero en el iPhone a veces se para a medias: si tras un toque lleva
  // un momento quieto fuera de su sitio, se termina de colocar.
  useEffect(() => {
    const node = rail.current;
    if (!node || !near) return;
    let frame = 0;
    let still = 0;
    let touched = false;
    let held = false;
    const settle = () => {
      const step = stepOf(node);
      if (!step || held) return;
      const left = step * Math.min(Math.max(0, Math.round(node.scrollLeft / step)), deck.length - 1);
      if (Math.abs(node.scrollLeft - left) > 1.5) node.scrollTo({ left, behavior: calm() ? "instant" : "smooth" });
    };
    const rest = () => {
      window.clearTimeout(still);
      if (touched && !held) still = window.setTimeout(settle, 140);
    };
    const onTouch = (event: TouchEvent) => {
      touched = true;
      held = event.touches.length > 0;
      rest();
    };
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const step = stepOf(node);
        if (step) setAt(Math.max(0, Math.round(node.scrollLeft / step)));
      });
      rest();
    };
    const touches = ["touchstart", "touchend", "touchcancel"] as const;
    node.addEventListener("scroll", onScroll, { passive: true });
    for (const name of touches) node.addEventListener(name, onTouch, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(still);
      node.removeEventListener("scroll", onScroll);
      for (const name of touches) node.removeEventListener(name, onTouch);
    };
  }, [near, deck]);

  /* ---------------------------------------------------------------- cromos */
  function showCard(next: number) {
    root.current?.querySelectorAll(".mk-card")[next]?.scrollIntoView({ block: "center", behavior: "instant" });
  }

  useEffect(() => {
    const node = more.current;
    if (!node) return;
    const observer = new IntersectionObserver(([entry]) => entry?.isIntersecting && setShown((count) => count + BATCH), {
      rootMargin: "900px",
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [view, shown, deck]);

  // Al filtrar u ordenar, cada cromo va de donde estaba a donde le toca.
  useLayoutEffect(() => {
    const old = before.current;
    before.current = null;
    if (!old) return;
    // Con la lista a medio bajar, el resultado nuevo se ve desde el principio.
    const views = root.current?.querySelector(".mk-views");
    const bar = root.current?.querySelector(".mk-sticky");
    if (views && bar) {
      const past = views.getBoundingClientRect().bottom - parseFloat(getComputedStyle(bar).top);
      if (past < 0) window.scrollBy({ top: past, behavior: "instant" });
    }
    if (calm()) return;
    for (const card of root.current?.querySelectorAll<HTMLElement>(".mk-card") ?? []) {
      const to = card.getBoundingClientRect();
      if (to.top > window.innerHeight) break;
      if (to.bottom < 0) continue;
      const from = old.get(card.dataset.id ?? "");
      const timing = { duration: 280, easing: "cubic-bezier(0.16, 1, 0.3, 1)" };
      if (from) {
        if (from.left !== to.left || from.top !== to.top)
          card.animate([{ transform: `translate(${from.left - to.left}px, ${from.top - to.top}px)` }, { transform: "none" }], timing);
      } else card.animate([{ transform: "scale(0.86)", opacity: 0 }, { transform: "none", opacity: 1 }], timing);
    }
  }, [deck]);

  function rearrange() {
    if (view === "cromos") {
      const rects = new Map<string, DOMRect>();
      for (const card of root.current?.querySelectorAll<HTMLElement>(".mk-card") ?? []) {
        const box = card.getBoundingClientRect();
        if (box.top > window.innerHeight) break;
        if (box.bottom > 0) rects.set(card.dataset.id ?? "", box);
      }
      before.current = rects;
      setShown(BATCH);
    }
    setAt(0);
    setPlacing((count) => count + 1);
  }

  function filter(changes: Partial<Filters>) {
    rearrange();
    setFilters({ ...filters, ...changes });
  }

  function decide(next: number) {
    rearrange();
    setWhich(next);
  }

  /* ----------------------------------------------------------------- vistas */
  function photoOf(next: number) {
    return root.current?.querySelector<HTMLImageElement>(
      near ? ".mk-player.is-on img" : `.mk-card[data-id="${deck[next]?.id}"] img`,
    );
  }

  /** Cambia de vista. Entre cerca y lejos, la foto elegida viaja. */
  function show(next: View, chosen = index) {
    if (next === view) return;
    const cards = (item: View) => item === "cerca" || item === "cromos";
    write.current();
    if (!cards(view) || !cards(next)) {
      if (cards(next)) readUrl(next);
      else setView(next);
      window.scrollTo({ top: 0, behavior: "instant" });
      return;
    }
    const photo = photoOf(chosen);
    const from = photo?.getBoundingClientRect();
    flushSync(() => {
      setAt(chosen);
      setShown(Math.max(BATCH, chosen + BATCH));
      setView(next);
    });
    if (next === "cromos") showCard(chosen);
    else {
      window.scrollTo({ top: 0, behavior: "instant" });
      goTo(chosen, false);
    }
    const target = root.current?.querySelector<HTMLImageElement>(
      next === "cerca" ? ".mk-player.is-on img" : `.mk-card[data-id="${deck[chosen]?.id}"] img`,
    );
    if (photo && from && target && root.current) flyPhoto(photo, from, target, root.current);
  }

  const active = filters.positions || filters.max || filters.query.trim();
  const need = [
    filters.positions && decision.key !== "entrenador"
      ? POSITIONS.filter(([key]) => filters.positions.includes(key)).map(([, label]) => label).join(" y ")
      : null,
    filters.max ? `hasta ${num(filters.max, Number.isInteger(filters.max) ? 0 : 1)} cr` : null,
    filters.query.trim() ? `«${filters.query.trim()}»` : null,
  ]
    .filter(Boolean)
    .join(", ");

  const tabs = (
    <div className="mk-tabs" role="group" aria-label="Qué quieres decidir" data-desliza>
      {DECISIONS.map((item, next) => (
        <button key={item.key} type="button" aria-pressed={next === which} onClick={() => decide(next)}>
          {item.label}
        </button>
      ))}
    </div>
  );
  const switcher = (
    <div className="mk-views" role="group" aria-label="Cómo verlos">
      {VIEWS.map((item) => (
        <button key={item.key} type="button" aria-pressed={item.key === view} onClick={() => show(item.key)}>
          {item.label}
        </button>
      ))}
    </div>
  );

  return (
    // En captura: antes de irse a una ficha, la dirección queda al día.
    <div className={`mk is-${view}`} ref={root} onClickCapture={() => write.current()}>
      {near && current ? (
        <>
          {/* La cabecera de la web toma el color del club. */}
          <style>{`:root{--pista:${current.color};--pista-tinta:${current.ink}}`}</style>
          <section className="mk-stage is-pista" aria-label={`Para la jornada: ${decision.label}`}>
            {tabs}
            {active ? (
              <button type="button" className="mk-need" onClick={() => filter(NO_FILTERS)} aria-label={`Quitar el filtro: ${need}`}>
                {need} <span aria-hidden>✕</span>
              </button>
            ) : null}
            <div className="mk-rail" ref={rail} tabIndex={0} role="group" aria-label={`${decision.order}. Desliza para pasar de jugador`} data-desliza>
              {deck.map((f, k) => (
                <article key={f.id} className={`mk-player${k === index ? " is-on" : ""}`} aria-hidden>
                  {Math.abs(k - index) <= 2 ? (
                    <>
                      <p className="mk-surname" style={{ "--letras": Math.max(4, f.surname.length) } as CSSProperties}>
                        {f.surname}
                      </p>
                      <Link href={`/jugador/${f.id}`} tabIndex={-1} prefetch={false} draggable={false}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={f.poster ?? f.crest ?? ""}
                          className={f.poster ? undefined : "is-crest"}
                          alt=""
                          draggable={false}
                          fetchPriority={k === 0 ? "high" : undefined}
                        />
                      </Link>
                    </>
                  ) : null}
                </article>
              ))}
            </div>
            <div className="mk-band">
              <div className="mk-who" aria-live="polite">
                <Link href={`/jugador/${current.id}`}>{current.name}</Link>
                <span>
                  {current.warning ? <b>{current.warning} · </b> : null}
                  <i>{current.club}</i>
                  {current.line.slice(current.club.length)}
                </span>
              </div>
              <dl>
                {decision.figures(current).map(([value, label]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
              <div className="mk-sign">
                <AddToSquad key={current.id} id={current.id} isCoach={current.isCoach} name={current.name} />
              </div>
              <SquadLine players={everyone} coaches={benches} />
              <div className="mk-strip">
                {[1, 2, 3, 4, 5].map((step) => {
                  const f = deck[index + step];
                  return f ? (
                    <button
                      key={f.id}
                      type="button"
                      aria-label={`Ir a ${f.name}`}
                      style={{ "--club": f.color } as CSSProperties}
                      onClick={() => goTo(index + step)}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={f.card ?? f.crest ?? ""} className={f.card ? undefined : "is-crest"} alt="" />
                    </button>
                  ) : (
                    <span key={`hueco-${step}`} />
                  );
                })}
                <button type="button" className="mk-all" onClick={() => show("cromos")}>
                  <b>Todos</b>
                  <span>{deck.length}</span>
                </button>
              </div>
              <div className="mk-arrows">
                <button type="button" onClick={() => stepBy(-1)} disabled={!index} aria-label="Jugador anterior">
                  <Arrow back />
                </button>
                <button type="button" onClick={() => stepBy(1)} disabled={index >= deck.length - 1} aria-label="Jugador siguiente">
                  <Arrow />
                </button>
              </div>
            </div>
          </section>
          <div className="mk-rest shell">
            <h2>Todos los datos</h2>
            <button type="button" className="button-ghost" onClick={() => show("tabla")}>
              Ver la tabla
            </button>
            <button type="button" className="button-ghost" onClick={() => show("grafico")}>
              Ver la nube
            </button>
          </div>
        </>
      ) : near || view === "cromos" ? (
        <section className="mk-far" aria-label={`Todos: ${decision.label}`}>
          {switcher}
          <div className="mk-sticky">
            {tabs}
            <div className="mk-filter">
              <input
                type="search"
                placeholder="Buscar"
                aria-label="Buscar por nombre o club"
                value={filters.query}
                onChange={(event) => filter({ query: event.target.value })}
              />
              {decision.key !== "entrenador" ? (
                <select className={filters.positions ? "is-set" : undefined} aria-label="Puesto" value={filters.positions} onChange={(event) => filter({ positions: event.target.value })}>
                  <option value="">Puesto</option>
                  {POSITIONS.map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                  {filters.positions.length > 1 ? <option value={filters.positions}>Varios</option> : null}
                </select>
              ) : null}
              <select className={filters.max ? "is-set" : undefined} aria-label="Precio máximo" value={filters.max} onChange={(event) => filter({ max: Number(event.target.value) })}>
                <option value={0}>Precio</option>
                {(filters.max && !PRICES.includes(filters.max) ? [...PRICES, filters.max].sort((a, b) => a - b) : PRICES).map((price) => (
                  <option key={price} value={price}>
                    Hasta {num(price, Number.isInteger(price) ? 0 : 1)}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <p className="mk-note" aria-live="polite">
            {deck.length ? `${deck.length} · ${decision.order}` : `Nadie cumple eso: ${need}.`}
          </p>
          {deck.length ? (
            <ol className="mk-cards">
              {deck.slice(0, shown).map((f, k) => (
                <li key={f.id} data-id={f.id} className="mk-card" style={{ "--club": f.color, "--sobre": f.ink } as CSSProperties}>
                  <button
                    type="button"
                    onClick={() => show("cerca", k)}
                    aria-label={`${f.name}: ${decision.figure(f)}, ${num(f.price)} créditos${f.warning ? `, ${f.warning.toLowerCase()}` : ""}`}
                  >
                    <span className="mk-figure">{decision.figure(f)}</span>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={f.card ?? f.crest ?? ""} className={f.card ? undefined : "is-crest"} alt="" loading="lazy" decoding="async" />
                    <span className="mk-name">
                      <b>{f.surname}</b>
                      <small>
                        {num(f.price)} cr{f.warning ? ` · ${f.warning.toLowerCase()}` : ""}
                      </small>
                    </span>
                  </button>
                </li>
              ))}
              {shown < deck.length ? <li ref={more} className="mk-more" aria-hidden /> : null}
            </ol>
          ) : (
            <button type="button" className="button-ghost mk-clear" onClick={() => filter(NO_FILTERS)}>
              Quitar los filtros
            </button>
          )}
        </section>
      ) : (
        <section className="mk-data shell" aria-label="Todos los datos">
          {switcher}
          <MarketExplorer players={players} teams={teams} details={details} hasPrices={hasPrices} view={view} />
        </section>
      )}
    </div>
  );
}

function Arrow({ back = false }: { back?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={back ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"} />
    </svg>
  );
}
