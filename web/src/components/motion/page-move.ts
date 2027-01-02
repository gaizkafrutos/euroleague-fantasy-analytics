/** El cambio de página: la nueva entra como una hoja opaca y tapa a la vieja.
 *
 *  Está hecho con elementos normales y no con `<ViewTransition>`. En el motor de
 *  Safari aquella movía el fondo de la página nueva pero no su contenido, y se
 *  leían los dos textos a la vez; animar la propia página va igual en todos.
 *
 *  Cómo: React suelta la página vieja al navegar; en vez de perderla, se vuelve
 *  a colgar debajo, inerte y tal como estaba, lo que dura el movimiento. No se
 *  copia nada, así que da igual lo larga que sea.
 *
 *  Con el botón atrás no se anima, a propósito: recupera al instante el scroll y
 *  los filtros (y el iPhone ya trae su gesto). */

const TRIPS = [
  { link: 'a[href^="/jugador/"]', target: ".ficha-portrait img" },
  { link: 'a[href^="/equipos/"]', target: ".eq-hero-crest" },
];

interface Leaving {
  node: HTMLElement;
  left: number;
  top: number;
  width: number;
  scroll: number;
  /** Lo que se desliza por dentro pierde su sitio al descolgarse. */
  inner: Array<[Element, number]>;
}

interface Trip {
  photo: HTMLImageElement;
  from: DOMRect;
  target: string;
}

let leaving: Leaving | null = null;
let entering: HTMLElement[] = [];
let trip: Trip | null = null;
let direction = 1;
let quiet = false;
let finish: (() => void) | null = null;

/** La foto del jugador (o el escudo) viaja de la lista a su ficha. Se apunta al
 *  tocar, que es cuando se sabe dónde estaba. */
export function markTraveler(from: Element) {
  trip = null;
  for (const { link, target } of TRIPS) {
    const row = from.closest("tr, li, .tok, .eq-row, .market-row");
    const anchor = from.closest(link) ?? (row?.matches(link) ? row : row?.querySelector(link));
    if (!anchor || document.querySelector(target)) continue;
    const photo = anchor.querySelector("img") ?? row?.querySelector("img");
    if (photo) trip = { photo, from: photo.getBoundingClientRect(), target };
    return;
  }
}

if (typeof document !== "undefined") {
  // En captura: antes de que el enlace empiece a navegar.
  document.addEventListener(
    "click",
    (event) => {
      quiet = false;
      const anchor = (event.target as Element | null)?.closest?.<HTMLElement>("a[href]");
      direction = anchor?.dataset.mueve === "atras" ? -1 : 1;
      if (anchor) markTraveler(anchor);
      else trip = null;
    },
    true,
  );
  window.addEventListener("popstate", () => {
    quiet = true;
  });
}

/** La página se va: se apunta cómo estaba, antes de que React la descuelgue. */
export function pageLeaves(node: HTMLElement) {
  // Las plantillas se anidan: manda la de fuera.
  if (leaving?.node.contains(node)) return;
  const box = node.getBoundingClientRect();
  leaving = {
    node,
    left: box.left,
    top: box.top + window.scrollY,
    width: box.width,
    scroll: window.scrollY,
    inner: [...node.querySelectorAll("[data-desliza]")].map((item) => [item, item.scrollLeft]),
  };
}

export function pageEnters(node: HTMLElement) {
  entering.push(node);
  // Al acabar el cambio, con todo montado y antes de que se pinte.
  if (entering.length === 1) queueMicrotask(move);
}

function move() {
  const node = entering.find((item) => !entering.some((other) => other !== item && other.contains(item)));
  const old = leaving;
  const flight = trip;
  const way = direction;
  const still = quiet || matchMedia("(prefers-reduced-motion: reduce)").matches;
  entering = [];
  leaving = null;
  trip = null;
  direction = 1;
  quiet = false;
  finish?.();
  const host = node?.parentElement;
  if (!node || !host || !old || old.node.isConnected || still) return;

  const tokens = getComputedStyle(document.documentElement);
  const time = tokens.getPropertyValue("--pasa").trim();
  const timing = {
    duration: parseFloat(time) * (time.endsWith("ms") ? 1 : 1000) || 340,
    easing: tokens.getPropertyValue("--hoja").trim() || "ease-out",
    fill: "both",
  } as const;

  const under = document.createElement("div");
  under.className = "pagina-vieja";
  under.inert = true;
  under.setAttribute("aria-hidden", "true");
  under.style.cssText = `left:${old.left}px;width:${old.width}px;padding-top:${Math.max(0, old.top)}px`;
  old.node.getAnimations().forEach((animation) => animation.cancel());
  old.node.classList.add("se-va");
  under.append(old.node);
  host.append(under);
  under.scrollTop = old.scroll;
  for (const [item, x] of old.inner) item.scrollLeft = x;

  const plane = flight ? takeOff(flight, node, host, timing) : null;
  node.classList.add("entra");
  host.classList.add("se-mueve");
  const slide = node.animate([{ transform: `translateX(${way * 100}%)` }, { transform: "none" }], timing);
  const push = under.animate([{ transform: "none" }, { transform: `translateX(${way * -24}%)` }], timing);

  finish = () => {
    finish = null;
    slide.onfinish = null;
    slide.cancel();
    push.cancel();
    under.remove();
    plane?.();
    node.classList.remove("entra");
    host.classList.remove("se-mueve");
  };
  slide.onfinish = finish;
}

const quick = { duration: 340, easing: "cubic-bezier(0.32, 0.72, 0, 1)", fill: "both" } as const;

/** Despega la foto de donde se tocó y aterriza donde va. */
function takeOff(flight: Trip, page: HTMLElement, host: HTMLElement, timing: KeyframeAnimationOptions) {
  const target = page.querySelector<HTMLImageElement>(flight.target);
  return target ? launch(flight.photo, flight.from, target, host, timing).land : null;
}

/** El mismo vuelo dentro de una página, entre dos vistas. `from` se mide antes
 *  de cambiar de vista. */
export function flyPhoto(photo: HTMLImageElement, from: DOMRect, target: HTMLImageElement, host: HTMLElement) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const { animation, land } = launch(photo, from, target, host, quick);
  if (animation) animation.onfinish = land;
}

function launch(photo: HTMLImageElement, from: DOMRect, target: HTMLImageElement, host: HTMLElement, timing: KeyframeAnimationOptions) {
  const to = target.getBoundingClientRect();
  if (!to.width || !from.width) return { animation: null, land: () => {} };

  const ready = target instanceof HTMLImageElement && target.complete && target.naturalWidth > 0;
  const plane = (ready ? target : photo).cloneNode() as HTMLImageElement;
  const style = getComputedStyle(ready ? target : photo);
  plane.removeAttribute("id");
  plane.alt = "";
  plane.loading = "eager";
  plane.decoding = "sync";
  plane.className = "foto-vuela";
  plane.style.cssText =
    `left:${to.left}px;top:${to.top}px;width:${to.width}px;height:${to.height}px;` +
    `object-fit:${ready ? style.objectFit : "cover"};object-position:${ready ? style.objectPosition : "top"}`;
  host.append(plane);
  target.style.visibility = "hidden";

  // Una sola escala, para no deformar la cara; lo que sobra por abajo se recorta.
  const scale = from.width / to.width;
  const cut = Math.max(0, 100 - (from.height / (to.height * scale)) * 100);
  const animation = plane.animate(
    [
      { transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${scale})`, clipPath: `inset(0 0 ${cut}% 0)` },
      { transform: "none", clipPath: "inset(0 0 0% 0)" },
    ],
    timing,
  );
  const land = () => {
    animation.cancel();
    plane.remove();
    target.style.visibility = "";
  };
  return { animation, land };
}
