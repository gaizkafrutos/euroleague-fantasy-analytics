"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import type { SearchEntry } from "@/lib/search";

import PlayerSearch from "./PlayerSearch";
import { NAV_ITEMS, isCurrent, sectionMove } from "./nav-items";

interface Props {
  round: number;
  totalRounds: number;
  searchIndex: SearchEntry[];
}

export default function Header({ round, totalRounds, searchIndex }: Props) {
  const pathname = usePathname();
  // En la portada la cabecera es transparente sobre el vídeo; al bajar, el
  // texto del relato pasaba por debajo del logo. Pasado el primer tramo se
  // vuelve opaca.
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 48);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // La franja de la hora (iPhone) y la barra del navegador (Android) siguen a la
  // cabecera: se quedaban en blanco, o en el color del jugador anterior.
  const bar = useRef<HTMLElement>(null);
  function paintBar() {
    if (!bar.current) return;
    const own = getComputedStyle(bar.current).backgroundColor;
    const color = own === "rgba(0, 0, 0, 0)" ? getComputedStyle(document.body).backgroundColor : own;
    // Un punto menos, que no se ve: Safari (iOS 18) no hace caso si se vuelve al
    // color exacto con el que llegó la página, y la franja seguía del anterior.
    const see = color.replace(/\d+/g, (part) => String(Math.max(0, Number(part) - 1)));
    const tag = document.querySelector('meta[name="theme-color"]');
    if (tag && tag.getAttribute("content") !== see) tag.setAttribute("content", see);
  }
  useEffect(() => {
    // Con un respiro: al montar, Mercado aún puede estar cambiando de vista.
    let timer = 0;
    const soon = () => {
      clearTimeout(timer);
      timer = window.setTimeout(paintBar, 200);
    };
    soon();
    // Al cambiar de página, Next vuelve a escribir la etiqueta: se repasa.
    const observer = new MutationObserver(soon);
    observer.observe(document.head, { childList: true, subtree: true, attributeFilter: ["content"] });
    return () => {
      clearTimeout(timer);
      observer.disconnect();
    };
  }, []);

  return (
    <header
      className={`masthead${scrolled ? " is-scrolled" : ""}`}
      ref={bar}
      onTransitionEnd={(event) => {
        if (event.target === event.currentTarget && event.propertyName === "background-color") paintBar();
      }}
    >
      <div className="shell masthead-inner">
        <Link href="/" className="wordmark" data-mueve="atras" aria-label="HoopIQ, inicio">
          {/* El símbolo del logotipo original, partido en dos máscaras (aro y
              barras) que el CSS pinta con tokens: sigue a la paleta y al tema. */}
          <span className="wordmark-mark" aria-hidden>
            <i className="mark-ring" />
            <i className="mark-bars" />
          </span>
          <span className="wordmark-text">
            <span className="wordmark-name">
              Hoop<span className="wordmark-iq">IQ</span>
            </span>
            <span className="wordmark-sub">Fantasy Challenge</span>
          </span>
        </Link>

        {/* En el móvil la navegación baja a la barra inferior: ahí se llega con
            el pulgar, y arriba no hay sitio para cuatro palabras. */}
        <nav className="nav" aria-label="Principal">
          {NAV_ITEMS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              data-mueve={sectionMove(item.href, pathname)}
              aria-current={isCurrent(item.href, pathname) ? "page" : undefined}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="masthead-tools">
          <span
            className="round-pill"
            aria-label={`Jornada ${round} de ${totalRounds}`}
            title={`Jornada ${round} de ${totalRounds}`}
          >
            <span className="round-word">Jornada</span>
            <span className="round-short" aria-hidden>
              J
            </span>
            <b>{round}</b>
            <span className="muted">/ {totalRounds}</span>
          </span>
        </div>

        <PlayerSearch index={searchIndex} />
      </div>
    </header>
  );
}
