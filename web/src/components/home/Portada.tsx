/** La portada: el vídeo, el titular y cuatro frases que animan a jugar.
 *
 *  Un mate en bucle queda fijo detrás (`position: sticky`) y las frases pasan
 *  por delante, una por pantalla. Su movimiento es CSS atado al propio scroll
 *  (`animation-timeline: view()`): va con el dedo, sin JavaScript y sin
 *  secuestrar nada. Donde no existe, las frases se leen quietas.
 *
 *  Aquí no hay datos ni letra pequeña, a petición de Gaizka: eso empieza en
 *  Mercado. El aviso legal está al pie del resto de páginas. */
import Link from "next/link";
import { Fragment, type CSSProperties } from "react";

import HeroVideo from "./HeroVideo";

/** Las palabras del titular entran una a una, enmascaradas desde abajo. */
const HEADLINE: { text: string; soft?: boolean }[][] = [
  [{ text: "Gana" }, { text: "la" }, { text: "jornada" }],
  [
    { text: "antes", soft: true },
    { text: "de", soft: true },
    { text: "que", soft: true },
    { text: "se", soft: true },
    { text: "juegue.", soft: true },
  ],
];

/** Con los cortes de línea puestos a mano: a este tamaño, uno malo se nota. La
 *  línea más larga («Conviértete») es la que marca el tamaño en el CSS. */
const STORY = [
  ["Sé el mejor", "ojeador de", "la jornada"],
  ["Ficha al", "que nadie", "vio venir"],
  ["Demuestra", "todo lo", "que sabes"],
  ["Conviértete", "en el mejor", "del mundo"],
];

export default function Portada() {
  return (
    <div className="portada">
      <HeroVideo />

      <section className="beat is-hero">
        <div className="beat-inner">
          <h1 aria-label="Gana la jornada antes de que se juegue.">
            {HEADLINE.map((line, l) => (
              <span key={l} className="hl-line" aria-hidden>
                {line.map((word, w) => (
                  <Fragment key={w}>
                    <span className={word.soft ? "hl-w is-soft" : "hl-w"}>
                      <span style={{ "--i": l * 3 + w } as CSSProperties}>{word.text}</span>
                    </span>{" "}
                  </Fragment>
                ))}
              </span>
            ))}
          </h1>
          <p className="sub">
            HoopIQ te dice a quién fichar, a quién hacer capitán y qué entrenador elegir en el
            EuroLeague Fantasy Challenge.
          </p>
          <nav className="hero-ctas" aria-label="Empezar">
            <Link href="/mercado" className="button-primary">
              Ver a quién fichar
            </Link>
            <Link href="/mi-equipo" className="button-ghost">
              Montar mi equipo
            </Link>
          </nav>
        </div>
      </section>

      {STORY.map((lines, i) => (
        <section key={lines[0]} className={`beat is-epic${i === STORY.length - 1 ? " is-last" : ""}`}>
          <div className="beat-inner">
            <p>
              {lines.map((line) => (
                <span key={line}>{line} </span>
              ))}
            </p>
            {i === STORY.length - 1 ? (
              <Link href="/mi-equipo" className="button-primary">
                Montar mi equipo
              </Link>
            ) : null}
          </div>
        </section>
      ))}
    </div>
  );
}
