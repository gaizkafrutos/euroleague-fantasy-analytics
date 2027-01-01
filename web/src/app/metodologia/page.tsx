import Link from "next/link";

import { matching, meta } from "@/lib/data";
import { dateTime, num, percent } from "@/lib/format";
import { METHOD_LABEL } from "@/lib/matching";
import { pageMeta } from "@/lib/page-meta";

function signedNum(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return `${value > 0 ? "+" : value < 0 ? "−" : ""}${num(Math.abs(value), 2)}`;
}

/** La comprobación de la fórmula con los datos de hoy. La de la jornada 1 era
 *  una foto: desde entonces el juego ha dejado de recoger alguna falta en
 *  partidos sueltos, y la web seguía diciendo que cuadraba todo. */
function FormulaCheckNote() {
  const check = meta.formulaCheck;
  if (!check || !check.players) return null;
  const off = check.players - check.exact;
  const gap = check.foulGap;
  return (
    <p className="card-note">
      {check.checkedAt ? `Última comprobación, ${dateTime(check.checkedAt)}: ` : "Última comprobación: "}
      la media calculada aquí cuadra al decimal con la del juego en {check.exact} de {check.players}{" "}
      jugadores (diferencia media, {num(check.meanAbsoluteError, 2)} puntos)
      {check.coaches ? ` y en los ${check.coaches.coaches} entrenadores` : ""}.
      {off > 0 && gap && gap.players > 0
        ? ` A ${gap.players} jugadores el juego les apuntó menos faltas que el acta oficial (${gap.fouls} en total): en algunos partidos no recogió las técnicas ni las antideportivas. No es una regla que se pueda reproducir, así que aquí manda el acta y esos jugadores salen con hasta dos décimas menos de media que en el juego.`
        : ""}
      {check.settlingClubs?.length
        ? ` Quedan fuera ${check.settlingClubs.length} clubes que acababan de jugar: el juego tarda unas horas en sumar el partido a sus medias, y se comparan en la captura siguiente.`
        : ""}
      {typeof check.closeShare === "number"
        ? ` El ${percent(check.closeShare)} queda a 0,15 puntos o menos; si baja del 90 %, la comprobación falla.`
        : ""}
      {check.ok ? "" : " La comprobación de hoy NO pasa: puede haber cambiado el baremo."}
    </p>
  );
}

export const metadata = pageMeta(
  "Metodología",
  "De dónde salen los datos, cómo se calcula cada métrica y qué límites tiene el modelo.",
);

export default function MethodologyPage() {
  const bandCheck = meta.modelBacktest?.current?.bandCheck;
  const byMethod = matching.reduce<Record<string, number>>((accumulator, row) => {
    accumulator[row.match_method] = (accumulator[row.match_method] ?? 0) + 1;
    return accumulator;
  }, {});

  // Dos cosas distintas que antes salían mezcladas: los que no cruzaron (para
  // los que el número no es una confianza, es lo cerca que quedó el candidato
  // más parecido, que es otra cosa) y los que sí cruzaron por una vía con
  // margen de error.
  const unmatched = matching.filter((row) => !row.person_code);
  const injurySources = meta.injuries?.sources ?? [];
  const lowConfidence = matching
    .filter((row) => row.person_code && row.match_confidence < 92)
    .sort((a, b) => a.match_confidence - b.match_confidence)
    .slice(0, 10);

  return (
    <section className="section shell">
      <div className="stack" style={{ "--gap": "12px", marginBottom: 30 } as React.CSSProperties}>
        <h1>Metodología</h1>
        <p className="lede">
          Todo lo que hay en esta web sale de dos fuentes y una fórmula. Ninguna métrica es
          una caja negra: si una recomendación no se puede explicar, no sirve para decidir un
          fichaje.
        </p>
        {/* 9.000 px en el móvil: un índice para ir directo a lo que se busca. */}
        <nav className="toc" aria-label="En esta página">
          <a href="#reglas">Reglas</a>
          <a href="#fuentes">Fuentes</a>
          <a href="#formula">Puntuación</a>
          <a href="#proyeccion">Proyección</a>
          <a href="#datos-oficiales">Datos oficiales</a>
          <a href="#metricas">Métricas</a>
          <a href="#cruce">Cruce de nombres</a>
          <a href="#limites">Límites</a>
        </nav>
      </div>

      {/* Primero las reglas: sin ellas no se entiende ni el óptimo ni la consola. */}
      <div className="card" style={{ marginBottom: 16 }} id="reglas">
        <h2 className="card-title">Las reglas en 30 segundos</h2>
        <ul className="card-note" style={{ margin: "8px 0 0", maxWidth: "76ch", display: "grid", gap: 6 }}>
          <li>
            <strong>{num(meta.budget, 0)} créditos</strong> para diez jugadores y un entrenador:
            4 bases, 4 aleros y 2 pívots. Como mucho 6 del mismo club.
          </li>
          <li>
            El quinteto lleva al menos uno de cada puesto (2-2-1, 1-2-2, 2-1-2, 1-3-1 o 3-1-1).{" "}
            <strong>Quinteto y sexto hombre puntúan al 100 %</strong>; los cuatro del banquillo, al
            50 %. El entrenador puntúa por el marcador de su equipo.
          </li>
          <li>
            El <strong>capitán</strong>, que sale del quinteto, <strong>puntúa doble</strong>. Cada
            jugador suma un 10 % más si su equipo gana.
          </li>
          <li>
            <strong>4 cambios por jornada, y el entrenador cuenta como uno.</strong> Tras las
            jornadas 6, 13, 18, 23, 28 y 34, y en playoffs, los cambios son ilimitados.
          </li>
          <li>
            Cada jornada se juega en <strong>turnos</strong> (días): entre un turno y el siguiente
            se puede mover gente entre pista y banquillo y cambiar de capitán.
          </li>
          <li>
            Los precios se revalorizan al cerrar cada jornada, según lo que ha puntuado cada uno
            frente a lo que cuesta.
          </li>
        </ul>
        <p className="card-note" style={{ marginTop: 10 }}>
          Reglamento completo en{" "}
          <a href="https://fantaking.gitbook.io/euroleague-fantasy-challenge-rules">
            fantaking.gitbook.io
          </a>
          .
        </p>
      </div>

      <div className="grid grid-2" id="fuentes">
        <article className="card">
          <h2 className="card-title">1. Estadísticas oficiales</h2>
          <p className="card-note">
            <code>api-live.euroleague.net</code> — la API pública de la EuroLeague. De ahí
            salen los 20 clubes, el censo de jugadores, el calendario completo de las 38
            jornadas y el boxscore de cada partido jugado. Sin autenticación y sin límite de
            uso razonable.
          </p>
          <p className="card-note">
            El censo trae a los traspasados dos veces, con el club antiguo marcado como
            inactivo. Se filtra: si no, a un jugador se le acabaría asignando el calendario
            del equipo que dejó.
          </p>
        </article>

        <article className="card">
          <h2 className="card-title">2. Precios del Fantasy</h2>
          <p className="card-note">
            El EuroLeague Fantasy Challenge no publica API. Su web pide los datos a{" "}
            <code>fantaking-api.dunkest.com</code>, donde la Euroliga es la competición 49.
            De ahí sale la columna que no existe en ningún otro sitio: el precio en créditos
            de cada jugador.
          </p>
          <p className="card-note">
            Una captura completa son cuatro peticiones. Se captura cada dos horas y solo se
            guarda si el mercado ha cambiado: el histórico acumulado es lo que permite ver quién
            sube y quién baja.
          </p>
          <p className="card-note">
            El juego calcula la variación de cada jugador en cuanto acaba su partido, pero no la
            aplica al precio hasta que se cierra la jornada. Si la última captura es de antes, la
            web lo avisa y enseña el <strong>precio pendiente</strong>: la variación que ya
            publica el juego para quien ha jugado, y la del modelo de precio para quien jugó
            después. Ojo con el dato del juego: su columna de variación es la{" "}
            <em>acumulada</em> desde el precio de salida, así que lo de la jornada es lo que ha
            cambiado desde antes del primer partido. Así calculado, a mitad de la J2 y de la J3
            acertaba los 350 precios al décimo.
          </p>
        </article>
      </div>

      <div className="card" style={{ marginTop: 16 }} id="formula">
        <h2 className="card-title">La fórmula de puntuación</h2>
        <p className="card-note" style={{ maxWidth: "72ch" }}>
          Fantaking documenta el baremo, pero el mercado solo devuelve medias. Reimplementar
          la fórmula sobre los boxscores permite recuperar la puntuación de cada partido por
          separado — y sin eso no hay forma de medir varianza, forma reciente ni cambios de
          rol.
        </p>
        {/* Dos listas y no una tabla de cuatro columnas: en el móvil obligaba a
            desplazarse de lado para leer once filas de "+1" y "−1". */}
        <div className="score-rules">
          <section aria-labelledby="suman">
            <h3 id="suman">Suman</h3>
            <dl>
              {[
                ["Punto anotado", "+1"],
                ["Rebote", "+1"],
                ["Asistencia", "+1"],
                ["Robo", "+1"],
                ["Tapón", "+1"],
                ["Falta recibida", "+1"],
              ].map(([action, value]) => (
                <div key={action}>
                  <dt>{action}</dt>
                  <dd className="num">{value}</dd>
                </div>
              ))}
            </dl>
          </section>
          <section aria-labelledby="restan">
            <h3 id="restan">Restan</h3>
            <dl>
              {[
                ["Pérdida", "−1"],
                ["Tapón recibido", "−1"],
                ["Falta cometida", "−1"],
                ["Tiro de campo fallado", "−1"],
                ["Tiro libre fallado", "−1"],
              ].map(([action, value]) => (
                <div key={action}>
                  <dt>{action}</dt>
                  <dd className="num">{value}</dd>
                </div>
              ))}
            </dl>
          </section>
          <p className="score-rules-bonus">
            <strong>Victoria del equipo:</strong> +10 % del valor absoluto de lo que haya sumado.
          </p>
        </div>
        <p className="card-note" style={{ marginTop: 10 }}>
          El entrenador puntúa solo por el marcador: +10 / +20 / +25 según gane por 1-10,
          11-20 o más de 20; −5 / −10 / −20 si pierde. El capitán dobla su puntuación y el
          banquillo cuenta la mitad.
        </p>
        <p className="card-note">
          El comando <code>efa verify</code> contrasta la media calculada aquí con la que
          devuelve el propio mercado de Fantaking. Si la correlación cae, es que el baremo ha
          cambiado — y es mejor enterarse por ahí que por un fichaje.
        </p>
        <p className="card-note">
          Contrastado en la jornada 1: cuadraban al decimal los 159 jugadores y los 14
          entrenadores de los partidos del 24 de septiembre. El bonus de victoria suma siempre:
          un −1 con victoria queda en −0,9, no en −1,1.
        </p>
        <FormulaCheckNote />
      </div>

      <ProjectionModel />

      <OfficialData />

      <div className="grid grid-2" style={{ marginTop: 16 }}>
        <article className="card" id="metricas">
          <h2 className="card-title">Las métricas, una a una</h2>
          <dl className="card-note" style={{ display: "grid", gap: 10, margin: 0 }}>
            <Definition term="Proyección">
              Minutos esperados × puntos por minuto × rival × campo, calibrado. Solo baja si el
              jugador está en el parte de lesiones o lleva tres partidos de su club sin debutar. El detalle y cuánto acierta, en{" "}
              <a href="#proyeccion">el modelo de proyección</a>.
            </Definition>
            <Definition term="Umbral de revalorización">
              Los puntos con los que un precio no se mueve. Sale de ajustar la variación real de
              cada jornada cerrada contra lo que puntuó y lo que costaba
              {meta.priceModel
                ? ` (${meta.priceModel.source}: explica el ${percent(meta.priceModel.r2)} de las variaciones)`
                : ""}
              , y queda en torno a 1,1 veces el precio: más alto cuanto más caro es el jugador.
            </Definition>
            <Definition term="Horquilla y techo">
              Lo que hace <strong>si juega</strong>: suelo y techo son los percentiles 25 y 75, y el
              p90 es el techo que importa para el capitán. Salen de los errores reales de esta
              temporada, por nivel de proyección: quien proyecta 20 puntos se aleja más de su
              cifra que quien proyecta 5, y la cola de arriba es más larga que la de abajo. El
              riesgo de que no juegue va aparte, en la probabilidad de jugar; antes iba mezclado
              y la horquilla de una duda no significaba nada.
              {bandCheck
                ? ` Puesta a prueba hacia delante (cada jornada, solo con las anteriores; ${num(bandCheck.n, 0)} partidos), entre suelo y techo cae el ${percent(bandCheck.inside)} de los resultados, cuando tendría que ser la mitad, y el ${percent(bandCheck.aboveP90)} pasa del p90: se queda algo estrecha.`
                : ""}{" "}
              La del entrenador es exacta: solo puede sacar seis cifras.
            </Definition>
            <Definition term="En pista, on/off y quintetos">
              Se reconstruye quién está en pista cada segundo con los cambios del jugada a
              jugada oficial. En la J1 los minutos cuadran con el boxscore a menos de 30
              segundos en los 240 jugadores. Las posesiones se estiman como tiros + 0,44 ×
              libres − rebotes ofensivos + pérdidas.
            </Definition>
            <Definition term="Mapa de tiro">
              Coordenadas de cada tiro de campo (API oficial), repartidas en diez zonas con las
              medidas FIBA y comparadas con la media de la liga en esa zona, todo de esta temporada.
            </Definition>
            <Definition term="Lo que concede cada club">
              Puntos fantasy por partido de los rivales de cada puesto, encogidos hacia la media
              de la liga con 5 partidos. Es lo que colorea el calendario fantasy.
            </Definition>
            <Definition term="Puntos por crédito">
              Proyección dividida entre precio. Es el ratio que decide casi todo: 18 puntos a
              12 créditos rinden peor que 12 puntos a 7.
            </Definition>
            <Definition term="Regularidad (suele hacer)">
              Se enseña en puntos: entre qué cifras ha caído la mitad de sus partidos (percentiles
              25 y 75). Para ordenar a los jugadores se usa uno menos el coeficiente de variación
              (desviación entre media), que no depende de cuánto puntúe cada uno: de ahí sale el
              percentil. Con menos de tres partidos no se da.
            </Definition>
            <Definition term="Probabilidad de subir">
              La probabilidad de que juegue y, jugando, puntúe lo bastante para que el precio
              suba al menos una décima. Quien no juega pierde 0,1, así que una duda tiene poca
              probabilidad de subir aunque juegue bien cuando juega.
            </Definition>
            <Definition term="Cuota de minutos">
              Porcentaje de los minutos de su equipo que juega. Señal de rol más limpia que
              los minutos absolutos, que se inflan con las prórrogas.
            </Definition>
            <Definition term="Calendario">
              Diferencial medio (por 100 posesiones) de los tres próximos rivales, con
              penalización por jugar fuera. Se enseña como puesto entre los veinte clubes: 100
              es el calendario más duro, 0 el más fácil y 50 el del medio. El diferencial de
              cada club es el de esta temporada.
            </Definition>
            <Definition term="Plan de cambios (Mi equipo)">
              Desde tu plantilla, los fichajes (hasta 4, entrenador incluido, o ilimitados en
              ventana) que más suben la puntuación real, dentro de tu presupuesto (valor de tu
              plantilla + caja) y del tope de club. Búsqueda en haz con cambios sueltos y por
              parejas, contrastada con el óptimo exacto por programación entera: igual en 26 de
              30 plantillas de prueba y 0,1 puntos por debajo de media. Los roles se recolocan
              tras cada cambio y el reparto de roles se comprueba contra fuerza bruta en cada
              integración.
            </Definition>
            <Definition term="Lo que menos te renta">
              Puntos que aporta cada crédito en el sitio que ocupa: capitán ×2, quinteto y sexto
              ×1, banquillo ×0,5. Lo que paga tu plantilla es su rendimiento en su sitio, no su
              valor de mercado.
            </Definition>
            <Definition term="Índice de chollo">
              En qué percentil del mercado cae lo que proyecta cada uno <strong>por encima de lo
              normal a su precio</strong>. «Lo normal» es la recta proyección–precio de los
              jugadores disponibles: un 95 es alguien que da más puntos de más que el 95 % del
              mercado. Con las plazas fijas, es la cuenta que hace el presupuesto. Hasta
              noviembre de 2026 era una suma de cinco percentiles que en la práctica repetía la
              columna de puntos por crédito y premiaba a los caros; la regularidad, el rol y la
              probabilidad de subir tienen ahora su propia columna. Los entrenadores se ordenan
              entre ellos.
            </Definition>
          </dl>
        </article>

        <article className="card" id="cruce">
          <h2 className="card-title">Cruce de identidades</h2>
          <p className="card-note">
            Los identificadores de Fantaking y de la EuroLeague no tienen nada que ver. El
            único puente es nombre + equipo, con acentos, apellidos compuestos y nombres
            abreviados de por medio. El emparejamiento va en cascada, de más fiable a menos, y
            lo que no llega al mínimo de parecido se deja sin cruzar en vez de inventarse.
          </p>
          <div className="table-wrap" style={{ marginTop: 10 }} tabIndex={0} role="region" aria-label="Métodos de cruce">
            <table className="data is-compact">
              <caption className="sr-only">Jugadores emparejados por cada método de cruce</caption>
              <thead>
                <tr>
                  <th scope="col">Método</th>
                  <th scope="col" className="num">Jugadores</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(byMethod)
                  .sort((a, b) => b[1] - a[1])
                  .map(([method, count]) => (
                    <tr key={method}>
                      <td>{METHOD_LABEL[method] ?? method}</td>
                      <td className="num">{count}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
          {unmatched.length ? (
            <p className="card-note" style={{ marginTop: 12 }}>
              <strong>{unmatched.length} sin cruzar.</strong> No es que el emparejamiento
              dude: es que esos jugadores no están en el censo oficial de la temporada, porque
              su club no los ha inscrito en la Euroliga (lesiones largas, canteranos, fichajes
              pendientes). El Fantasy los lista igual. En cuanto los inscriban aparecerán: el
              censo se vuelve a descargar en cada captura.
            </p>
          ) : null}

          {lowConfidence.length ? (
            <>
              <p className="card-note" style={{ marginTop: 12 }}>
                Emparejados por una vía con margen de error, que conviene mirar a mano:
              </p>
              <ul className="card-note" style={{ margin: 0 }}>
                {lowConfidence.map((row) => (
                  <li key={row.fantaking_id}>
                    {row.fantaking_name} ({row.fantaking_team}) → {row.official_name} ·{" "}
                    {num(row.match_confidence, 0)}
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="card-note" style={{ marginTop: 12 }}>
              De los {meta.matched} cruzados, ninguno lo hizo por una vía dudosa:{" "}
              {percent(meta.matchRate)} del mercado está identificado con garantías.
            </p>
          )}
        </article>
      </div>

      <div className="card" style={{ marginTop: 16 }} id="limites">
        <h2 className="card-title">Límites que conviene tener presentes</h2>
        <ul className="card-note" style={{ margin: 0, maxWidth: "72ch" }}>
          <li>
            La fórmula de revalorización no es pública. El modelo de precio se reajusta en cada
            captura con las variaciones reales de las jornadas ya cerradas
            {meta.priceModel ? ` (ahora, ${meta.priceModel.source}: ${num(meta.priceModel.n, 0)} casos)` : ""}.
            Con los puntos reales clava la variación; lo que no se puede clavar es cuántos va a
            hacer, así que la revalorización esperada es orientativa. A los entrenadores que
            juegan después de la captura no se les estima el precio pendiente.
          </li>
          <li>
            Las lesiones salen de hasta tres partes públicos (BasketNews, RotoWire y Basketball
            Sphere); un parte de más de 48 horas no se usa.{" "}
            {injurySources.length
              ? `Ahora mismo: ${injurySources
                  .map((src) => `${src.source}${src.fetchedAt ? ` (${dateTime(src.fetchedAt)})` : ""}`)
                  .join(", ")}.`
              : "Ahora mismo no hay ninguno al día."}{" "}
            Una baja proyecta 0 y un probable, el 75 %. Una duda cuenta lo que han jugado esta
            temporada las dudas que llevaban los mismos partidos fuera: cerca de la mitad si jugó
            el último y una de cada cuatro si lleva tres o más sin jugar.
          </li>
          <li>
            La horquilla de la plantilla suma a los jugadores como si fueran independientes. Los
            de un mismo equipo se mueven juntos (si el equipo pierde de 30, fallan todos), así
            que la real es algo más ancha.
          </li>
          <li>
            Los turnos permiten cambiar de capitán entre días. La consola elige el que más
            proyecta; no calcula el valor de esperar a ver el primer turno.
          </li>
          <li>
            Sin la temporada anterior, la fuerza de cada equipo se apoya en sus partidos de este
            año y en el valor de mercado de su plantilla. Con diez jornadas aún se mueve bastante.
          </li>
        </ul>
      </div>

      <p className="card-note" style={{ marginTop: 20 }}>
        Última generación de datos: {dateTime(meta.generatedAt)} · {meta.players} jugadores ·{" "}
        {meta.priceSnapshots} capturas de precio ·{" "}
        {meta.performanceSource.games} partidos analizados
        {meta.performanceSource.isBaseline ? ` (${meta.performanceSource.source})` : ""}.
      </p>
    </section>
  );
}

/** El modelo de proyección y su backtest, con las cifras del último
 *  `efa backtest` (meta.modelBacktest), no copiadas a mano. */
function ProjectionModel() {
  const bt = meta.modelBacktest ?? null;
  // La muestra de la tabla: esta temporada en cuanto la anterior deja de contar.
  const season = bt?.season ?? bt?.current;
  const current = bt?.current;
  const published = bt?.published;
  const coach = bt?.coach;
  const match = meta.matchModel;
  const buckets = season?.byGames ? Object.entries(season.byGames) : [];
  return (
    <div className="card" style={{ marginTop: 16 }} id="proyeccion">
      <h2 className="card-title">El modelo de proyección</h2>
      <div className="card-note" style={{ maxWidth: "76ch", display: "grid", gap: 8 }}>
        <p style={{ margin: 0 }}>
          <strong>Si juega:</strong> minutos esperados × puntos por minuto × rival × campo, y el
          resultado, calibrado (más abajo).
        </p>
        <ul style={{ margin: 0, display: "grid", gap: 4 }}>
          <li>
            <strong>Minutos:</strong> media de sus partidos de esta temporada, con más peso a los
            últimos (vida media de 3).
          </li>
          <li>
            <strong>Puntos por minuto:</strong> su ritmo de la temporada encogido con un colchón de
            100 minutos hacia una referencia que mezcla lo que descuenta su precio (75 %) y la media
            de su puesto (25 %).
          </li>
          <li>
            <strong>Rival:</strong> lo que concede ese rival a su puesto frente a la media, a medio
            peso y encogido con 8 partidos. <strong>Campo:</strong> lo que se puntúa de más en casa.
          </li>
          <li>
            <strong>Lesiones:</strong> la proyección se enseña entera y solo baja si el jugador
            está en el parte (baja, duda o probable). Hasta diciembre de 2026 se descontaban
            también los partidos que cada uno se había perdido, y eso castigaba a los recién
            fichados y a los que volvían de una lesión. Quien lleva dos o más partidos sin jugar
            y no sale en ningún parte se avisa al lado de la cifra, sin tocarla; con tres o más
            no se recomienda como fichaje. La única excepción es quien lleva tres o más partidos
            de su club en el mercado y nunca ha debutado: de esos juega uno de cada veinte y su
            proyección se descuenta en esa medida.
          </li>
          <li>
            <strong>Entrenador:</strong> solo puntúa por el marcador. Cada club tiene una fuerza
            (margen medio ajustado por campo, encogido con 6 partidos hacia el que corresponde al
            valor de mercado de su plantilla), el
            margen esperado es la diferencia más{" "}
            {match ? `${num(match.homeAdvantage)} puntos de ventaja de campo` : "la ventaja de campo"}, y
            el resultado se reparte como una normal
            {match ? ` de ${num(match.marginSd)} puntos de dispersión` : ""}. De ahí la
            probabilidad de ganar y sus puntos esperados.
          </li>
        </ul>
        {season ? (
          <p style={{ margin: 0 }}>
            <strong>Cuánto acierta.</strong> Se predice cada partido de la temporada{" "}
            {season.code.slice(1)}-{String(Number(season.code.slice(1)) + 1).slice(-2)} solo con los
            anteriores ({num(season.n, 0)} partidos). Error medio:
          </p>
        ) : null}
      </div>
      {season ? (
        <div className="table-wrap" style={{ marginTop: 10, maxWidth: 620 }} tabIndex={0} role="region" aria-label="Backtest de la proyección">
          <table className="data is-compact">
            <caption className="sr-only">Error medio del modelo, del anterior y de la media, según los partidos jugados antes</caption>
            <thead>
              <tr>
                <th scope="col">Partidos jugados antes</th>
                <th scope="col" className="num">n</th>
                <th scope="col" className="num">Este modelo</th>
                <th scope="col" className="num">Su media</th>
              </tr>
            </thead>
            <tbody>
              {buckets.map(([bucket, row]) => (
                <tr key={bucket}>
                  <td>{bucket.replace("-99", " o más").replace("-", " a ")}</td>
                  <td className="num">{num(row.n, 0)}</td>
                  <td className="num">
                    <strong>{num(row.v2, 2)}</strong>
                  </td>
                  <td className="num">{num(row.mean ?? null, 2)}</td>
                </tr>
              ))}
              <tr>
                <td>
                  <strong>Total</strong>
                </td>
                <td className="num">{num(season.n, 0)}</td>
                <td className="num">
                  <strong>{num(season.v2.mae, 2)}</strong>
                </td>
                <td className="num">{num(season.mean?.mae ?? null, 2)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      ) : null}
      <div className="card-note" style={{ maxWidth: "76ch", marginTop: 10, display: "grid", gap: 6 }}>
        {season ? (
          <p style={{ margin: 0 }}>
            Donde más gana es al principio, que es cuando la media propia no existe: con 1 a 3
            partidos se equivoca bastante menos que la media. La forma
            de los últimos cinco no entra: probado en jornadas pasadas, darle peso empeoraba el error.
          </p>
        ) : null}
        {current?.ablation && current.v2 ? (
          <p style={{ margin: 0 }}>
            <strong>Qué aporta cada pieza.</strong> Error medio con todo, {num(current.v2.mae, 2)}.
            Sin el ajuste de rival, {num(current.ablation.noOpponent ?? null, 2)}; sin el de campo,{" "}
            {num(current.ablation.noHome ?? null, 2)}; sin ninguno,{" "}
            {num(current.ablation.plain ?? null, 2)}; con los minutos de toda la temporada en vez de
            los recientes, {num(current.ablation.seasonMinutes ?? null, 2)}. Son diferencias de
            centésimas: rival, campo y minutos recientes se enseñan en la ficha porque entran en la
            cifra, pero lo que de verdad gana a la media es encoger hacia el precio y el puesto
            cuando hay pocos partidos, y el parte de lesiones.
          </p>
        ) : null}
        {current?.calibration ? (
          <p style={{ margin: 0 }}>
            <strong>Calibración.</strong> El modelo abre demasiado el abanico: lo real frente a lo
            proyectado tiene pendiente {num(current.calibration.slope, 2)}, no 1 (
            {num(current.calibration.n, 0)} partidos). Es regresión a la media sin terminar: a quien
            proyecta mucho se le pasa y a quien proyecta poco se le queda corto. La cifra que se
            publica lleva esa recta aplicada (real ≈ {num(current.calibration.intercept, 2)} +{" "}
            {num(current.calibration.slope, 2)} × proyectado), ajustada en cada captura con el
            backtest.
            {current.topBias
              ? ` En quien proyecta 15 o más (${num(current.topBias.n, 0)} casos), el exceso baja de ${num(current.topBias.raw, 2)} a ${num(current.topBias.calibrated, 2)} puntos, medido hacia delante.`
              : ""}
            {current.v2c
              ? ` El error medio casi no cambia (${num(current.v2c.mae, 2)} frente a ${num(current.v2.mae, 2)}) y el orden de los jugadores, nada: lo que se corrige es la cifra de los candidatos a capitán y el total del once óptimo.`
              : ""}
          </p>
        ) : null}
        {current?.frozenFromRound ? (
          <p style={{ margin: 0 }}>
            <strong>Una advertencia sobre esta tabla.</strong> Los colchones, topes y pesos del
            modelo se ajustaron mirando las jornadas anteriores a la {current.frozenFromRound}, así
            que el error medido en ellas es optimista: el modelo ya había visto esos resultados.
            Desde la jornada {current.frozenFromRound} no se ha tocado nada.{" "}
            {current.afterFreeze
              ? `En lo jugado desde entonces (${num(current.afterFreeze.n, 0)} partidos${current.afterFreeze.n < 400 ? ", muestra aún corta" : ""}), el error es ${num(current.afterFreeze.v2.mae, 2)}${current.afterFreeze.mean ? ` frente a ${num(current.afterFreeze.mean.mae, 2)} de la media` : ""}.`
              : "Aún no hay partidos posteriores con los que medirlo."}{" "}
            La prueba limpia es la de abajo: lo que se publicó antes de cada jornada.
          </p>
        ) : null}
        {published && published.rounds.length ? (
          <>
            <p style={{ margin: 0 }}>
              <strong>Lo que publicamos frente a lo que pasó.</strong> Antes del primer partido
              de cada jornada se guarda la proyección que enseña la web, de todo el mercado y
              con la probabilidad de jugar dentro; quien no juega cuenta como 0. Es la cifra que
              de verdad le llega a quien ficha.
            </p>
            {/* La tabla jornada a jornada vive en /acierta, con gráficos: aquí
                se duplicaba y en el móvil no cabía (siete columnas). */}
            <p style={{ margin: 0 }}>
              Las jornadas 2 y 3 son las que publicó la web antes de la auditoría del 5 de
              octubre, con la duda al 50 %: de ahí el sesgo al alza. Aun así, la proyección
              acierta más que la media de cada jugador y, sobre todo, ordena mejor el mercado.
            </p>
          </>
        ) : current && current.n > 0 ? (
          <p style={{ margin: 0 }}>
            Esta temporada, {num(current.n, 0)} partidos predichos: {num(current.v2.mae, 2)} de error
            medio
            {current.prior_mean ? ` (la media del año pasado, ${num(current.prior_mean.mae, 2)})` : ""}.
            Con tan pocas jornadas la cifra aún se mueve mucho.
          </p>
        ) : null}
        {coach && coach.n > 0 ? (
          <p style={{ margin: 0 }}>
            Entrenadores ({num(coach.n, 0)} partidos): {num(coach.model, 2)} de error medio con el
            modelo de partido frente a {num(coach.mean, 2)} con su media.
          </p>
        ) : null}
        {published && published.rounds.length > 1 ? (
          <p style={{ margin: 0 }}>
            Jornada a jornada, en gráficos: <Link href="/acierta">¿Acierta HoopIQ?</Link>
          </p>
        ) : null}
        {bt ? (
          <p style={{ margin: 0 }} className="muted">
            Backtest del {dateTime(bt.generatedAt)}; se repite en cada captura.
          </p>
        ) : null}
      </div>
    </div>
  );
}

/** Qué se usa de la Euroliga y qué no. Lo que no entra en la proyección no
 *  entra porque en el backtest no mejora el error, o porque ya está dentro de
 *  otra cifra (la puntuación fantasy ya es la valoración más el bonus). */
function OfficialData() {
  const rows: Array<[string, string, string]> = [
    [
      "Boxscore de cada partido",
      "Puntos, rebotes, asistencias, robos, pérdidas, tapones puestos y recibidos, faltas recibidas y cometidas, tiros de campo y libres fallados (la puntuación fantasy, partido a partido); minutos, titular, más/menos y valoración; rebotes ofensivos y defensivos y tiros de 2 y de 3 (para los índices de equipo)",
      "Intentos de «accuracy» y el segundo indicador de titular",
    ],
    [
      "Estadísticas avanzadas por jugador",
      "Tiro verdadero (TS%), tiro efectivo (eFG%), % de rebote ofensivo y defensivo, ratio de asistencias, pérdidas por posesión, tiros libres por tiro, dobles-dobles y titularidades (percentiles en la ficha)",
      "% de rebote total, asistencias/pérdidas, posesiones, ratios de intentos de 2 y de 3, triples-dobles, victorias y derrotas, y todo el bloque de reparto de puntos (qué parte viene de libres, de 2 y de 3)",
    ],
    [
      "Jugada a jugada",
      "Quién está en pista cada segundo: on/off, quintetos, minutos por cuarto y en los finales apretados",
      "—",
    ],
    [
      "Tiros con coordenadas",
      "Mapa de tiro en diez zonas frente a la media de la liga",
      "—",
    ],
    [
      "Calendario y resultados",
      "Rival, campo, fecha y turno de cada partido; marcadores y prórrogas (puntos del entrenador y modelo de partido)",
      "—",
    ],
    [
      "Censo",
      "Posición, altura, país, edad, dorsal, foto y club de jugadores y entrenadores",
      "—",
    ],
  ];
  return (
    <div className="card" style={{ marginTop: 16 }} id="datos-oficiales">
      <h2 className="card-title">Qué se usa de la Euroliga</h2>
      <p className="card-note" style={{ maxWidth: "76ch" }}>
        La <strong>proyección</strong> solo usa minutos, puntuación fantasy partido a partido, puesto,
        lo que concede cada rival a ese puesto, el campo, el calendario y el parte de lesiones. La
        puntuación fantasy es la valoración oficial (PIR) más el 10 % si gana su equipo, así que
        «lo que concede el rival» ya es, en la práctica, la valoración que permite a cada puesto. Los
        porcentajes avanzados describen al jugador en su ficha, pero no entran en la cifra: ya
        están dentro de lo que puntúa por minuto.
      </p>
      <div className="table-wrap only-wide" style={{ marginTop: 10 }} tabIndex={0} role="region" aria-label="Datos oficiales usados">
        <table className="data">
          <caption className="sr-only">Qué se usa y qué no de cada fuente de la Euroliga</caption>
          <thead>
            <tr>
              <th scope="col">Fuente</th>
              <th scope="col">Se usa</th>
              <th scope="col">Se descarga pero no se usa</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([source, used, unused]) => (
              <tr key={source}>
                <td style={{ fontWeight: 600, whiteSpace: "nowrap" }}>{source}</td>
                <td className="is-text" style={{ whiteSpace: "normal", minWidth: 260 }}>{used}</td>
                <td style={{ whiteSpace: "normal", minWidth: 200 }} className="muted is-text">
                  {unused}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <dl className="official-list only-narrow">
        {rows.map(([source, used, unused]) => (
          <div key={source}>
            <dt>{source}</dt>
            <dd>{used}</dd>
            {unused !== "—" ? (
              <dd className="official-unused">
                <span>No se usa:</span> {unused}
              </dd>
            ) : null}
          </div>
        ))}
      </dl>
    </div>
  );
}

function Definition({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div>
      <dt style={{ fontWeight: 640, color: "var(--ink)" }}>{term}</dt>
      <dd style={{ margin: "2px 0 0" }}>{children}</dd>
    </div>
  );
}

