"use client";

/** El buscador de la web. Lo usan la cabecera, Mi equipo, Comparar y Mercado:
 *  cada uno trae sus resultados y decide qué pasa al elegir; escribir, moverse
 *  con el teclado y tocar funciona igual en los cuatro.
 *
 *  - Escritorio: el campo está en la página y los resultados salen debajo,
 *    flotando (`popover`, el de la cabecera: una lupa que se despliega), en la propia página (`inline`) o no salen porque el
 *    campo filtra otra cosa (`field`).
 *  - Móvil: el campo es un botón que abre el buscador arriba del todo. Hasta
 *    que se escribe solo aparece el campo, con la página detrás (tocarla
 *    cierra). Con resultados pasa a pantalla completa: tapa la página entera,
 *    también detrás del teclado, y la lista cabe en lo que este deja libre.
 *
 *  Elegir va en `click`, no en `mousedown`: si el dedo desliza, el navegador no
 *  manda `click`, así que bajar por la lista no puede fichar a nadie. El
 *  `mousedown` solo se anula para que el campo no pierda el foco (y el teclado
 *  no se cierre) al tocar una fila.
 */
import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from "react";
import { flushSync } from "react-dom";

import { isSearching } from "@/lib/search";

import { useVisibleViewport } from "./useVisibleViewport";

/** Dónde tiene que quedar la página al cerrar la hoja. */
let pageTop = 0;

/** Para mover la página a propósito con la hoja abierta o cerrándose. */
export function movePage(run: () => void) {
  run();
  pageTop = window.scrollY;
}

/** Al escribir, Safari mueve la página de detrás, y otra vez mientras se guarda el
 *  teclado. Se la devuelve a su sitio hasta que lleva un rato quieta, salvo que se
 *  toque la pantalla o se haya cambiado de página. */
function holdPage() {
  const path = window.location.pathname;
  const moves = ["touchstart", "wheel", "keydown"] as const;
  const viewport = window.visualViewport;
  const limit = performance.now() + 3000;
  let timer = window.setTimeout(end, 900);
  function fix() {
    if (window.location.pathname !== path) return done();
    if (Math.abs(window.scrollY - pageTop) > 1) window.scrollTo({ top: pageTop, behavior: "instant" });
  }
  // El teclado avisa en cada paso mientras baja: se cuenta desde el último.
  function onKeyboard() {
    fix();
    window.clearTimeout(timer);
    timer = window.setTimeout(end, Math.min(900, Math.max(0, limit - performance.now())));
  }
  function end() {
    fix();
    done();
  }
  function done() {
    window.clearTimeout(timer);
    window.removeEventListener("scroll", fix);
    viewport?.removeEventListener("resize", onKeyboard);
    for (const name of moves) window.removeEventListener(name, done);
  }
  window.addEventListener("scroll", fix, { passive: true });
  viewport?.addEventListener("resize", onKeyboard);
  for (const name of moves) window.addEventListener(name, done, { passive: true });
  fix();
}

interface Props<T> {
  /** Qué hace: «Buscar jugador», «Fichar»… Es el nombre accesible del campo. */
  label: string;
  placeholder: string;
  query: string;
  onQuery: (query: string) => void;
  results: T[];
  keyOf: (item: T) => string | number;
  renderItem: (item: T) => ReactNode;
  /** Se ve pero no se puede elegir (al tocarla se sigue llamando a `onPick`,
   *  que es quien explica por qué). */
  isBlocked?: (item: T) => boolean;
  /** Devuelve "stay" para seguir buscando (fichar varios seguidos). */
  onPick: (item: T) => "stay" | void;
  desktop: "popover" | "inline" | "field";
  /** Enseñar la lista en el móvil sin haber escrito (se ha elegido un puesto). */
  asked?: boolean;
  filters?: ReactNode;
  caption?: ReactNode;
  /** Cuando no hay resultados. */
  empty?: ReactNode;
  /** Qué acaba de pasar: se ve en la hoja y se lee en voz alta. */
  status?: string;
  /** Pie de la hoja del móvil. Recibe cómo cerrarla. */
  footer?: (close: () => void) => ReactNode;
  /** Abrir con la tecla «/». */
  shortcut?: boolean;
  /** Para abrirlo desde otro sitio de la página. Sin teclado: se abre para
   *  elegir de una lista, y escribir queda a un toque. */
  opener?: RefObject<(() => void) | null>;
  /** La hoja del móvil se ha cerrado. */
  onClosed?: () => void;
  /** «Cerrar» o, si se eligen varios, «Listo». */
  closeLabel?: string;
}

export default function SearchBox<T>({
  label,
  placeholder,
  query,
  onQuery,
  results,
  keyOf,
  renderItem,
  isBlocked,
  onPick,
  desktop,
  asked = false,
  filters,
  caption,
  empty,
  status,
  footer,
  shortcut = false,
  closeLabel = "Cerrar",
  opener,
  onClosed,
}: Props<T>) {
  const id = useId();
  const pageInput = useRef<HTMLInputElement>(null);
  const sheetInput = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const sheet = useRef<HTMLDialogElement>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [popoverOpen, setPopoverOpen] = useState(false);
  /** Solo en la cabecera: la lupa está desplegada en campo. */
  const [unfolded, setUnfolded] = useState(false);
  const folds = desktop === "popover";
  const [moved, setMoved] = useState(0);
  const active = Math.min(moved, Math.max(results.length - 1, 0));

  const sheetOn = (asked || isSearching(query)) && (results.length > 0 || Boolean(empty));

  useVisibleViewport(sheet, sheetOpen);

  // Con el teclado fuera, el iPhone mueve la página de detrás aunque esté
  // bloqueada: pasa al deslizar donde no hay nada que bajar.
  useEffect(() => {
    const box = sheet.current;
    if (!sheetOpen || !box) return;
    const hold = (event: TouchEvent) => {
      const list = (event.target as Element).closest(".sb-scroll, .fichar-filters");
      const moves = list && (list.scrollHeight > list.clientHeight || list.scrollWidth > list.clientWidth);
      if (!moves && event.cancelable) event.preventDefault();
    };
    box.addEventListener("touchmove", hold, { passive: false });
    return () => box.removeEventListener("touchmove", hold);
  }, [sheetOpen]);

  function openSheet(typing = true) {
    // Todo dentro del mismo toque: el iPhone solo saca el teclado si el foco
    // llega mientras atiende el gesto. Por eso `flushSync` y no un efecto.
    pageTop = window.scrollY;
    flushSync(() => setSheetOpen(true));
    sheet.current?.showModal();
    if (typing) sheetInput.current?.focus();
    else sheet.current?.focus();
  }

  useEffect(() => {
    if (!opener) return;
    opener.current = () => {
      if (trigger.current?.offsetParent) openSheet(false);
      else {
        pageInput.current?.scrollIntoView({ block: "center", behavior: "instant" });
        pageInput.current?.focus({ preventScroll: true });
      }
    };
    return () => {
      opener.current = null;
    };
  });

  function open() {
    if (!folds || matchMedia("(max-width: 760px)").matches) {
      openSheet();
      return;
    }
    flushSync(() => setUnfolded(true));
    pageInput.current?.focus();
  }

  /** Pliega la lupa. `back`: el foco vuelve a ella (no si se ha pulsado fuera,
   *  que ya lo ha llevado a otro sitio). */
  function fold(back: boolean) {
    flushSync(() => {
      setUnfolded(false);
      setPopoverOpen(false);
    });
    onQuery("");
    if (back) trigger.current?.focus();
  }

  function closeSheet() {
    sheet.current?.close();
  }

  useEffect(() => {
    if (!shortcut) return;
    function onKey(event: KeyboardEvent) {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, dialog, [contenteditable]")) return;
      event.preventDefault();
      if (trigger.current?.offsetParent) trigger.current.click();
      else pageInput.current?.focus();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [shortcut]);

  function pick(item: T | undefined) {
    if (item === undefined) return;
    if (isBlocked?.(item)) {
      onPick(item);
      return;
    }
    const next = onPick(item);
    setMoved(0);
    sheet.current?.querySelector(".sb-scroll")?.scrollTo({ top: 0, behavior: "instant" });
    if (next === "stay") return;
    if (sheetOpen) closeSheet();
    else {
      setPopoverOpen(false);
      if (folds) fold(true);
    }
  }

  function move(step: number, where: string) {
    const next = (active + step + results.length) % results.length;
    setMoved(next);
    document.getElementById(`${id}-${where}-${next}`)?.scrollIntoView({ block: "nearest", behavior: "instant" });
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>, where: "page" | "sheet") {
    const listed = where === "sheet" || desktop !== "field";
    if (event.key === "Escape") {
      if (where === "sheet") {
        // Sin esto, el primer Escape solo borra lo escrito (es lo que hace un
        // campo de búsqueda) y hay que pulsarlo dos veces para salir.
        event.preventDefault();
        closeSheet();
        return;
      }
      if (folds) {
        event.preventDefault();
        fold(true);
        return;
      }
      if (desktop === "inline" && query) onQuery("");
      else event.currentTarget.blur();
      setPopoverOpen(false);
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (listed) pick(where === "sheet" && !sheetOn ? undefined : results[active]);
      else event.currentTarget.blur();
    } else if (listed && results.length && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
      event.preventDefault();
      setPopoverOpen(true);
      move(event.key === "ArrowDown" ? 1 : -1, where);
    }
  }

  function field(where: "page" | "sheet", listed: boolean) {
    const open = results.length > 0 && (where === "page" || sheetOn);
    const combobox = listed
      ? ({
          role: "combobox",
          "aria-expanded": open,
          "aria-controls": `${id}-${where}`,
          "aria-autocomplete": "list",
          "aria-activedescendant": open ? `${id}-${where}-${active}` : undefined,
        } as const)
      : {};
    return (
      <span className="sb-field">
        <Loupe />
        <input
          ref={where === "page" ? pageInput : sheetInput}
          className="sb-input"
          type="search"
          {...combobox}
          aria-label={label}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint={desktop === "field" ? "search" : "go"}
          placeholder={placeholder}
          value={query}
          onChange={(event) => {
            onQuery(event.target.value);
            setMoved(0);
            setPopoverOpen(true);
          }}
          onFocus={() => setPopoverOpen(true)}
          onBlur={() => (folds && where === "page" ? fold(false) : setPopoverOpen(false))}
          onKeyDown={(event) => onKeyDown(event, where)}
        />
      </span>
    );
  }

  function list(where: "page" | "sheet") {
    if (!results.length) return empty ? <div className="sb-empty">{empty}</div> : null;
    return (
      <ul className="sb-list" id={`${id}-${where}`} role="listbox" aria-label="Resultados">
        {results.map((item, position) => {
          const blocked = isBlocked?.(item) ?? false;
          return (
            <li
              key={keyOf(item)}
              id={`${id}-${where}-${position}`}
              role="option"
              aria-selected={position === active}
              aria-disabled={blocked || undefined}
              className={`sb-option${position === active ? " is-active" : ""}${blocked ? " is-blocked" : ""}`}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => pick(item)}
              onPointerMove={(event) => {
                if (event.pointerType === "mouse" && position !== active) setMoved(position);
              }}
            >
              {renderItem(item)}
            </li>
          );
        })}
      </ul>
    );
  }

  const inline = desktop === "inline";
  return (
    <div className={`sb is-${desktop}${unfolded ? " is-unfolded" : ""}`}>
      <button ref={trigger} type="button" className="sb-trigger" aria-haspopup="dialog" aria-label={query ? `${label}: ${query}` : label} onClick={() => open()}>
        <Loupe />
        <span className={query ? undefined : "is-placeholder"}>{query || placeholder}</span>
      </button>

      <div className="sb-page">
        {field("page", desktop !== "field")}
        {folds ? (
          <button
            type="button"
            className="sb-fold"
            aria-label="Cerrar el buscador"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => fold(true)}
          >
            <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
              <path d="M5 5l10 10M15 5 5 15" />
            </svg>
          </button>
        ) : null}
        {inline ? filters : null}
        {inline && caption ? <p className="sb-caption">{caption}</p> : null}
        {inline ? list("page") : null}
        {desktop === "popover" && popoverOpen && (results.length || empty) ? (
          <div className="sb-popover">{list("page")}</div>
        ) : null}
      </div>

      {sheetOpen ? (
        <dialog
          ref={sheet}
          tabIndex={-1}
          className={`sb-sheet${sheetOn ? " is-on" : ""}`}
          aria-label={label}
          // Tocar la página que se ve detrás es tocar fuera: cierra.
          onClick={(event) => {
            if (event.target === event.currentTarget) closeSheet();
          }}
          onClose={() => {
            setSheetOpen(false);
            holdPage();
            onClosed?.();
            // Salvo donde buscar es filtrar, lo escrito no sobrevive a la hoja.
            if (desktop !== "field") onQuery("");
          }}
        >
          <div className="sb-bar">
            {field("sheet", true)}
            <button type="button" className="sb-close" onClick={closeSheet}>
              {closeLabel}
            </button>
          </div>
          {filters}
          <p className={`sb-status${status ? " is-on" : ""}`} aria-live="polite">
            {status}
          </p>
          {sheetOn ? (
            <div className="sb-scroll">
              {caption ? <p className="sb-caption">{caption}</p> : null}
              {list("sheet")}
            </div>
          ) : null}
          {footer && sheetOn ? <div className="sb-foot">{footer(closeSheet)}</div> : null}
        </dialog>
      ) : (
        <p className="sr-only" aria-live="polite">
          {status}
        </p>
      )}
    </div>
  );
}

function Loupe() {
  return (
    <svg className="sb-loupe" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden>
      <circle cx="9" cy="9" r="5.6" />
      <path d="M13.2 13.2 17 17" />
    </svg>
  );
}
