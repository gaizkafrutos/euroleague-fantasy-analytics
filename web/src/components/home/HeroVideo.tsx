"use client";

/** El mate en bucle de la portada.
 *
 *  El vídeo va escrito en el HTML con `autoplay`, así que el navegador lo pide
 *  y lo arranca sin esperar al JavaScript: antes tardaba casi 3 s con una red
 *  lenta. Va como HTML literal porque React no escribe `muted` como atributo, y
 *  sin él ni iPhone ni Chrome dejan que arranque solo. El póster es su primer
 *  fotograma: se ve mientras tanto y no hay salto.
 *
 *  Solo MP4: el motor de Safari se queda colgado con la versión WebM, y en
 *  Chrome el MP4 arranca igual de rápido aunque pese más.
 *
 *  Con `prefers-reduced-motion` no se descarga (el `media` de las fuentes); con
 *  ahorro de datos se para. Fuera de pantalla se detiene y siempre hay botón
 *  para pararlo (WCAG 2.2.2: movimiento de más de 5 s).
 *
 *  Los ficheros se guardan un año en el navegador (next.config.mjs): si cambia
 *  el vídeo, cambia el número del nombre. */
import { useEffect, useRef, useState } from "react";

const CALM = "(prefers-reduced-motion: no-preference)";
const VIDEO = `<video class="stage-video" autoplay muted loop playsinline preload="auto" disablepictureinpicture disableremoteplayback aria-hidden="true" tabindex="-1"><source media="${CALM}" src="/portada/mate-1.mp4" type="video/mp4"></video>`;

export default function HeroVideo() {
  const stage = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(true);
  // Si el visitante lo para, se queda parado: ni el scroll ni volver a la
  // pestaña lo arrancan de nuevo.
  const userPaused = useRef(false);

  useEffect(() => {
    const node = stage.current;
    const clip = node?.querySelector("video");
    if (!node || !clip) return;
    const sync = () => setPlaying(!clip.paused);
    clip.addEventListener("play", sync);
    clip.addEventListener("pause", sync);

    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;
    if (saveData || !matchMedia(CALM).matches) {
      userPaused.current = true;
      clip.pause();
    }
    sync();

    let inView = true;
    const update = () => {
      if (document.hidden || !inView) clip.pause();
      // Ahorro de batería o reproducción bloqueada: se queda el póster.
      else if (!userPaused.current && clip.paused) clip.play().catch(() => {});
    };
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry?.isIntersecting ?? true;
      update();
    });
    observer.observe(node);
    document.addEventListener("visibilitychange", update);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", update);
      clip.removeEventListener("play", sync);
      clip.removeEventListener("pause", sync);
    };
  }, []);

  function toggle() {
    const clip = stage.current?.querySelector("video");
    if (!clip) return;
    userPaused.current = !clip.paused;
    if (clip.paused) clip.play().catch(() => {});
    else clip.pause();
  }

  return (
    <div className="stage" ref={stage}>
      <div className="stage-frame">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="stage-poster" src="/portada/mate-1.webp" alt="" width={496} height={864} fetchPriority="high" />
        <div dangerouslySetInnerHTML={{ __html: VIDEO }} />
        <button
          type="button"
          className="clip-toggle"
          onClick={toggle}
          aria-label={playing ? "Pausar el vídeo de fondo" : "Reproducir el vídeo de fondo"}
        >
          <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden>
            <path d={playing ? "M4.5 3h2.2v10H4.5zM9.3 3h2.2v10H9.3z" : "M5 2.8v10.4L13.2 8z"} fill="currentColor" />
          </svg>
        </button>
      </div>
    </div>
  );
}
