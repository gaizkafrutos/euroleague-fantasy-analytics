"use client";

/** El mate en bucle de la portada.
 *
 *  El póster es el primer fotograma y se pinta con la página; el vídeo no se
 *  pide hasta que todo lo demás ha cargado, así que no retrasa nada. Nunca con
 *  `prefers-reduced-motion` ni con ahorro de datos, se para fuera de pantalla y
 *  siempre hay botón para pararlo (WCAG 2.2.2: movimiento de más de 5 s). */
import { useEffect, useRef, useState } from "react";

export default function HeroVideo() {
  const stage = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  // Si el visitante lo para, se queda parado: ni el scroll ni volver a la
  // pestaña lo arrancan de nuevo.
  const userPaused = useRef(false);

  useEffect(() => {
    const clip = video.current;
    const node = stage.current;
    if (!clip || !node) return;
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || saveData) {
      userPaused.current = true;
      return;
    }

    // React no pinta `muted` como atributo y iOS lo exige para reproducir solo.
    clip.muted = true;
    let inView = true;
    const tryPlay = () => {
      if (userPaused.current || document.hidden || !inView || document.readyState !== "complete") return;
      // Ahorro de batería o reproducción bloqueada: se queda el póster.
      clip.play().catch(() => {});
    };
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry?.isIntersecting ?? true;
      if (inView) tryPlay();
      else clip.pause();
    });
    observer.observe(node);
    const onVisibility = () => (document.hidden ? clip.pause() : tryPlay());
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("load", tryPlay);
    tryPlay();
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("load", tryPlay);
    };
  }, []);

  function toggle() {
    const clip = video.current;
    if (!clip) return;
    userPaused.current = !clip.paused;
    if (clip.paused) clip.play().catch(() => {});
    else clip.pause();
  }

  return (
    <div className="stage" ref={stage} data-playing={playing ? "" : undefined}>
      <div className="stage-frame">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="stage-poster" src="/portada/mate-poster.webp" alt="" width={496} height={864} fetchPriority="high" />
        <video
          ref={video}
          className="stage-video"
          loop
          muted
          playsInline
          preload="none"
          disablePictureInPicture
          disableRemotePlayback
          aria-hidden
          tabIndex={-1}
          onPlaying={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
        >
          <source src="/portada/mate.webm" type='video/webm; codecs="vp9"' />
          <source src="/portada/mate.mp4" type="video/mp4" />
        </video>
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
