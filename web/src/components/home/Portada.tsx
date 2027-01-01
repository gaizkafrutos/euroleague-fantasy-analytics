/** La portada: una carta de presentación, no un panel de datos.
 *
 *  Un mate en bucle queda fijo detrás (`position: sticky`) y el texto pasa por
 *  delante. El movimiento de las frases es CSS atado al propio scroll
 *  (`animation-timeline: view()`): va con el dedo, sin JavaScript y sin
 *  secuestrar nada. Donde no existe, las frases se leen quietas.
 *
 *  Acaba en color: el fichaje del día a pantalla completa, con su club detrás. */
import Link from "next/link";
import { Fragment, type CSSProperties } from "react";

import AddToSquad from "@/components/team/AddToSquad";
import type { Ficha } from "@/lib/deck";
import { num, percent, signed } from "@/lib/format";

import HeroVideo from "./HeroVideo";

interface Props {
  budget: string;
  games: number;
  isBaseline: boolean;
  players: number;
  snapshots: number;
  round: number;
  fichaje: Ficha | null;
  capitan: Ficha | null;
  entrenador: Ficha | null;
}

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

const club = (f: Ficha) => ({ "--club": f.color, "--sobre": f.tinta }) as CSSProperties;

export default function Portada({ budget, games, isBaseline, players, snapshots, round, fichaje, capitan, entrenador }: Props) {
  return (
    <div className="portada">
      <div className="story">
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

        <div className="beats">
          <section className="beat">
            <div className="beat-inner">
              <p>
                <b>{budget}</b> créditos para diez jugadores y un entrenador.
              </p>
              <p className="small">El capitán puntúa doble. Los cuatro del banquillo, la mitad.</p>
            </div>
          </section>

          {fichaje && fichaje.mas !== null ? (
            <section className="beat">
              <div className="beat-inner">
                <p>
                  Por <b>{num(fichaje.precio)}</b> créditos, lo normal son{" "}
                  <b>{num(fichaje.puntos - fichaje.mas)}</b> puntos.
                </p>
                <p className="small">
                  A {fichaje.completo} le proyectamos {num(fichaje.puntos)}. Buscamos a los que se
                  salen de la cuenta.
                </p>
              </div>
            </section>
          ) : null}

          <section className="beat">
            <div className="beat-inner">
              <p>Cada jornada enseñamos cuánto fallamos.</p>
              <p className="small">
                Guardamos la proyección antes del primer partido y luego la comparamos con lo que
                pasó. <Link href="/acierta">Ver aciertos y fallos</Link>
              </p>
            </div>
          </section>
        </div>
      </div>

      {fichaje ? (
        <section className="dia" style={club(fichaje)} aria-labelledby="dia-titulo">
          <div className="dia-escena">
            <p className="dia-apellido" aria-hidden style={{ "--letras": Math.max(4, fichaje.apellido.length) } as CSSProperties}>
              {fichaje.apellido}
            </p>
            {fichaje.cartel ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={fichaje.cartel} alt="" loading="lazy" decoding="async" />
            ) : null}
          </div>
          <div className="dia-datos">
            <h2 id="dia-titulo">El fichaje de la jornada {round}</h2>
            <p className="dia-quien">
              <Link href={`/jugador/${fichaje.id}`}>{fichaje.completo}</Link>
              <span>
                {fichaje.club} · {fichaje.puesto} · {fichaje.rival}
              </span>
            </p>
            <dl>
              <div>
                <dt>puntos</dt>
                <dd>{num(fichaje.puntos)}</dd>
              </div>
              <div>
                <dt>créditos</dt>
                <dd>{num(fichaje.precio)}</dd>
              </div>
              <div>
                <dt>sobre lo normal</dt>
                <dd>{signed(fichaje.mas)}</dd>
              </div>
            </dl>
            <div className="dia-acciones">
              <AddToSquad id={fichaje.id} name={fichaje.completo} />
              <Link href="/mercado" className="button-ghost">
                Ver todos
              </Link>
            </div>
          </div>
        </section>
      ) : null}

      <div className="dia-otros">
        {capitan ? (
          <Otro f={capitan} titulo="Para capitán" cifra={num(capitan.puntos)} nota="puntos, que cuentan doble" />
        ) : null}
        {entrenador ? (
          <Otro f={entrenador} titulo="Entrenador" cifra={percent(entrenador.prob)} nota={`de ganar, ${entrenador.rival}`} />
        ) : null}
      </div>

      <p className="portada-fuentes shell">
        {games} partidos {isBaseline ? "de referencia" : "de esta temporada"} · {players} jugadores ·{" "}
        {snapshots} capturas de precio · <Link href="/metodologia">Cómo se calcula</Link>
      </p>
    </div>
  );
}

function Otro({ f, titulo, cifra, nota }: { f: Ficha; titulo: string; cifra: string; nota: string }) {
  return (
    <Link href={`/jugador/${f.id}`} className="dia-otro" style={club(f)}>
      <span className="dia-otro-texto">
        <small>{titulo}</small>
        <b>{f.completo}</b>
        <strong>{cifra}</strong>
        <small>{nota}</small>
      </span>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={f.cromo ?? f.escudo ?? ""} className={f.cromo ? undefined : "is-escudo"} alt="" loading="lazy" />
    </Link>
  );
}
