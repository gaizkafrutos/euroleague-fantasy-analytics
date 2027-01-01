# EuroLeague Fantasy Analytics

Herramienta de análisis del **EuroLeague Fantasy Challenge**: cruza los precios
en créditos del juego oficial con las estadísticas reales de la EuroLiga para
responder a la única pregunta que importa antes de fichar — *¿quién rinde más
de lo que cuesta?*

**[Ver la web](https://hoopiq-fantasy.vercel.app)** ·
[Metodología](https://hoopiq-fantasy.vercel.app/metodologia) ·
[Guía de uso](docs/USO.md)

---

## El problema

Estadísticas de baloncesto hay de sobra. Lo que no existe públicamente es la
otra mitad del cálculo: **el precio**. Sin precio no hay análisis de Fantasy,
porque 20 puntos a 18 créditos son un mal fichaje y 12 puntos a 5 créditos son
un chollo.

El Fantasy Challenge no publica API. Su frontend (una app Flutter) habla contra
`fantaking-api.dunkest.com`, donde la EuroLiga es la competición 49. Ese
endpoint, con un token de sesión propio, devuelve el mercado entero (unos 360
jugadores y entrenadores) con su cotización. Ese fue el bloqueante del proyecto y es lo que resuelve el pipeline.

El segundo hallazgo cambió el alcance: Fantaking **documenta su baremo de
puntuación**. Reimplementarlo sobre los boxscores oficiales permite reconstruir
los puntos fantasy de **cada partido por separado**, no solo la media que
devuelve el mercado. Y sin eso no se puede medir varianza, forma reciente ni
cambios de rol — que es justo donde está la ventaja.

## Qué hace

- **Explorador de mercado** — los ~360 jugadores y entrenadores con precio,
  proyección, puntos por crédito, índice de chollo y revalorización esperada.
  Ordenable por todo, filtrable por posición, equipo y presupuesto.
- **Nube precio-rendimiento** — con la recta del umbral de revalorización:
  quien está por encima sube de precio si rinde lo que proyecta.
- **Ficha de jugador** — primero lo que sirve para decidir (si sube o baja de
  precio, próximos rivales y de dónde sale su proyección, con la horquilla de
  lo que hace si juega), luego lo que ha hecho partido a partido y, plegado, su
  perfil de juego: mapa de tiro, minutos en pista y eficiencia.
- **Consola de equipo** — valida las reglas del juego mientras montas la
  plantilla, señala a quién le estás pagando de más y propone el mejor
  recambio que cabe en tu presupuesto. Funciona con tu equipo real (si
  configuras el token) o en modo manual para cualquiera.
- **Mejor equipo para tu presupuesto** — en Mi equipo, con los créditos que
  tengas: 4 bases / 4 aleros / 2 pívots, entrenador y máximo de 6 por club. Se
  calcula en el navegador y queda a menos de un punto del óptimo exacto, que
  el pipeline resuelve por programación entera y sirve de referencia.
- **Próximo partido de cada club** — probabilidad de ganar, margen esperado y
  lo que daría su entrenador, para elegirlo sin abrir fichas.
- **Metodología abierta** — cada métrica explicada, con su fórmula y sus
  límites. Si una recomendación no se puede justificar, no sirve para decidir.
- **¿Acierta?** — antes de cada jornada se guarda lo que publica la web y
  después se compara con lo que pasó: error, orden, sesgo, calibración de la
  probabilidad de jugar y lo que puntuó el once óptimo, frente a una línea
  base y con intervalos. [Verlo](https://hoopiq-fantasy.vercel.app/acierta).

## Arquitectura

```
┌─────────────────────────┐   ┌──────────────────────────┐
│  api-live.euroleague.net│   │ fantaking-api.dunkest.com│
│  pública, sin auth      │   │ token personal           │
│  clubes · plantillas    │   │ precios en créditos      │
│  calendario · boxscores │   │ roster personal          │
└───────────┬─────────────┘   └────────────┬─────────────┘
            │                              │
            └──────────────┬───────────────┘
                           ▼
              ┌─────────────────────────┐
              │  pipeline (Python)      │
              │  cruce de identidades   │
              │  fórmula de puntuación  │
              │  métricas y optimizador │
              └───────────┬─────────────┘
                          ▼
              data/raw/**  (histórico versionado en git)
              web/src/data/*.json  (lo que consume la web)
                          ▼
              ┌─────────────────────────┐
              │  web (Next.js)          │
              │  JSON importado en build│
              │  sin backend, sin BD    │
              └─────────────────────────┘
```

El histórico de precios se **commitea al repositorio**. Para 350 jugadores por
38 jornadas el volumen es trivial, queda versionado y auditable, y evita una
base de datos gestionada que en el plan gratuito se pausa por inactividad.

## Puesta en marcha

```bash
git clone https://github.com/gaizkafrutos/euroleague-fantasy-analytics
cd euroleague-fantasy-analytics

# Pipeline
pip install -e ./pipeline
python -m efa ingest-official        # datos oficiales: no necesita token

# Sin token, para ver la web funcionando con precios de mentira:
python -m efa demo
python -m efa build

# Con token (ver docs/TOKEN.md):
export FANTAKING_TOKEN="1234567|..."
python -m efa demo --clear
python -m efa snapshot
python -m efa build

# Web
cd web && npm install && npm run dev
```

## Comandos

| Comando | Qué hace | ¿Token? |
|---|---|---|
| `efa ingest-official` | Clubes, plantillas, calendario y boxscores | no |
| `efa snapshot` | Captura el mercado de precios | **sí** |
| `efa roster` | Descarga tu equipo fantasy | **sí** |
| `efa discover` | Mapea qué endpoints de Fantaking responden | **sí** |
| `efa build` | Genera los JSON que consume la web | no |
| `efa verify` | Contrasta la fórmula con los datos del juego | no |
| `efa backtest` | Mide el acierto del modelo y calibra proyección y horquillas | no |
| `efa injuries` | Descarga los partes de lesiones | no |
| `efa demo` | Precios de demostración para desarrollar sin token | no |
| `efa refresh` | `ingest` + `snapshot` + `build` de una vez | opcional |

## Decisiones de diseño

**Por qué se recalcula la puntuación en vez de usar la media del mercado.**
El endpoint solo da medias. Una media de 15 puede ser un jugador que hace 15
todas las semanas o uno que alterna 4 y 26 — y para un Fantasy con 4 fichajes
por jornada no son en absoluto lo mismo. Recalcular desde los boxscores da la
distribución completa.

**Por qué el cruce de identidades va en cascada y no con un solo fuzzy match.**
Atribuir las estadísticas de un jugador a otro no rompe nada: simplemente
miente, en silencio. La cascada va de más fiable a menos, registra con qué
método se emparejó cada jugador, y lo que no llega al umbral se deja sin cruzar
y se reporta en `data/processed/unmatched_players.csv`.

**Por qué el índice de chollo mide una sola cosa.**
Es el percentil de los puntos que proyecta cada jugador por encima de lo normal
a su precio (`metrics.value_over_price`). Empezó como una suma ponderada de
cinco percentiles; al auditarla resultó ser la columna de puntos por crédito con
otro nombre (correlación 0,97) y premiaba a los caros. Una cifra que se explica
en una frase vale más que una que suena sofisticada.

**Por qué la proyección va calibrada y con horquilla.**
El modelo abría demasiado el abanico: lo real frente a lo proyectado tiene
pendiente 0,8, no 1. La recta se ajusta con el propio backtest y se aplica a lo
publicado; no mejora el error medio, pero quita el exceso de quien más proyecta,
que es donde se elige al capitán. La horquilla sale de los errores reales por
nivel de proyección y se prueba hacia delante: la metodología dice cuánto cubre
de verdad, aunque no llegue al 50 % que promete.

**Por qué solo el parte de lesiones baja la proyección.**
Antes se multiplicaba por la probabilidad de jugar estimada con los partidos
recientes, y eso castigaba a los fichajes nuevos y a quien volvía de una lesión.
Ahora, sin parte, la proyección sale entera; quien lleva partidos sin jugar se
avisa con un texto y no se recomienda. Las dudas sí cuentan según las veces que
acabaron jugando casos como el suyo (`efa/playmodel.py`). La excepción es quien
lleva tres o más partidos de su club en el mercado sin debutar: juega uno de
cada veinte, y con la cifra entera salía entre los mejores chollos.

**Por qué el backtest desconfía de sí mismo.**
Los parámetros se ajustaron mirando las primeras jornadas, así que el error
medido en ellas es optimista. `PARAMS_FROZEN_ROUND` marca desde cuándo no se ha
tocado nada y el error posterior se publica aparte. La prueba que cuenta es la
de las predicciones archivadas antes de cada jornada (`efa/published.py`).

**Por qué se guarda la temporada anterior.**
Solo hace de referencia en las primeras jornadas, y la web lo indica cuando
ocurre. Desde la sexta jugada (`PRIOR_SEASON_ROUNDS`), todas las estadísticas y
proyecciones salen de la temporada en curso; de la anterior quedan únicamente
identidades (censo y fotos).

## Verificación

```bash
python -m pytest pipeline/tests -q   # fórmula, cruce de identidades, optimizador
python -m efa verify                 # contrasta contra los datos reales del juego
cd web && npm run typecheck && npm test && npm run build
npx playwright test                  # páginas a 375 y 1280 px: consola, scroll y axe
```

Las versiones de Python con las que se ha probado están en
`pipeline/constraints.txt` (`pip install -e "./pipeline[dev]" -c pipeline/constraints.txt`).

`efa verify` compara la media calculada aquí con la columna `fpt` del propio
mercado de Fantaking, y también la media de cada una de las 11 acciones del
baremo y la de los entrenadores. Cuenta cuántos jugadores cuadran al decimal
(264 de 284 el 12-11-2026) y falla si el error medio se sale de margen o si más
de uno de cada diez se aparta más de 0,15 puntos: es la señal de que el baremo ha cambiado, y conviene enterarse por ahí
y no por un fichaje. El resultado sale en la metodología de la web. A unos
pocos jugadores el juego les apunta menos faltas que el acta oficial (no
recoge técnicas ni antideportivas en algunos partidos): se cuentan aparte.

`efa backtest` publica además lo que la web proyectó antes de cada jornada
frente a lo que pasó (`data/processed/predictions/`, ver `efa/published.py`):
error, sesgo, orden y calibración de la probabilidad de jugar y de subir.

## Automatización

`.github/workflows/snapshot.yml` captura el mercado cada dos horas (al minuto 23,
UTC), regenera los datos y los commitea; Vercel redespliega con el push. GitHub
arranca los crons programados con horas de retraso, así que la frecuencia es lo
que acota lo viejos que pueden llegar a estar los precios. Una captura idéntica a la anterior no se guarda. Si el juego aún no
ha aplicado la revalorización de la última jornada, `efa build` lo detecta, avisa
en la web y usa el precio pendiente. Si la captura falla (token caducado), las
estadísticas oficiales se commitean igual pero la ejecución sale en rojo.

`.github/workflows/ci.yml` corre tests, lint, comprobación de tipos, build de la
web y un escaneo que falla si algo con forma de token entra en el repositorio.

## Aviso

Proyecto personal, sin ánimo comercial y sin relación con Euroleague Basketball
ni con Fantaking. Los [términos del
juego](https://fantaking.gitbook.io/euroleague-fantasy-challenge-rules) no
prohíben la automatización pero piden uso no comercial. El pipeline hace cuatro
peticiones por captura, una cada dos horas. Los nombres, escudos y fotos son
propiedad de sus titulares y se usan solo para identificar a jugadores y
equipos.

## Licencia

MIT — ver [LICENSE](LICENSE).
