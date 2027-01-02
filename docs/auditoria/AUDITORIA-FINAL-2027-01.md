# Auditoría final del rediseño · 2 de enero de 2027

Rama `rediseno`, antes de publicar. Hecha sobre el build de producción en local,
con Chromium y con WebKit (el motor de Safari) con perfil de iPhone. No se ha
probado en un iPhone de verdad.

## Imprescindible antes de publicar

| Qué | Estado |
|---|---|
| Elegir la paleta. Después: pasarla a `01-tokens.css`, borrar las demás y el selector, y cambiar iconos, tarjeta de compartir, `brand.ts`, `themeColor` y la barra de estado de la app instalada | **Pendiente de Gaizka** |
| Elegir el movimiento de las burbujas de la ficha | **Pendiente de Gaizka** (puesto: las dos cosas) |
| Ficha: con las barras de Safari a la vista y un apellido corto (Nunn), las burbujas de abajo tapaban la frase del aro | Corregido, con prueba |
| Ficha: al fichar, el aro de confirmación se quedaba fuera de la pantalla y la página se podía mover 48 px de lado | Corregido, con prueba; los demás botones anchos, también |
| Comparar sin JavaScript era una pantalla vacía, y la página no tenía título hasta cargar | Corregido |

## Recomendable

1. **Probarlo en un iPhone.** El teclado, las barras de Safari y el ahorro de
   batería solo se ven ahí.
2. **Comparar es la página más lenta:** 2,4 s hasta ver las fotos en un móvil
   medio; el límite es 2,5 s. Cumple, pero sin margen.
3. **Songaila (Zalgiris) no tiene foto oficial.** Sale el escudo. El pipeline
   vuelve a mirar cada tres días.
4. **Quitar el puente de las fotos de entrenador** (`withPhoto` y
   `coach-thumbs.json`) cuando el bot haya regenerado `players.json` una vez
   desde `main`.
5. **Si falla la carga de datos en Comparar** se pide recargar; un botón de
   reintentar sería más cómodo.
6. `colors` y `club_colors.csv` ya no los usa la web: el color sale de
   `lib/club-colors.ts`. Se dejan porque el fichero está hecho a mano.

## Ideas

- Avisar de quién sube de precio antes de que cierre la jornada.
- Compartir tu equipo como imagen.
- Con un mes de visitas, mirar qué pantallas se usan y recortar Acierto si casi
  nadie pasa de la primera mitad.

## Lo que se ha comprobado

- **Recorrido en iPhone (WebKit, 390×700):** entrar, mercado, fichar, buscar,
  ficha, duelo, veredicto, mi equipo, completar, cambios, análisis, equipos y
  volver atrás. Cero errores en la consola.
- **Enlaces:** 1.142 direcciones y 790 imágenes propias, todas responden.
  Jugador, club y página que no existen dan 404 con salida.
- **Casos raros:** equipo guardado corrupto, jugadores que ya no existen,
  direcciones mal escritas, el mismo jugador dos veces, filtros sin resultados,
  datos que no cargan y sin JavaScript. Ninguno rompe la página.
- **Accesibilidad:** 16 páginas × 5 paletas × 2 anchos, sin fallos graves de axe.
- **Pruebas:** 34 de la web, 217 del pipeline, comprobación de reglas del juego
  y 93 en navegador (Chromium y WebKit).

### Velocidad frente a la línea base

Móvil simulado, mismo método (`web/scripts/medir.mjs`).

| Página | JS + CSS | LCP | CLS | INP |
|---|---|---|---|---|
| `/` | 201 → 211 KB | 2,3 → 1,1 s | 0,002 | — |
| `/mercado` | 214 → 224 KB | 1,4 → 1,5 s | 0,015 | 168 → 136 ms |
| `/mi-equipo` | 226 → 235 KB | 1,3 → 1,2 s | 0 | **600 → 96 ms** |
| `/comparar` con dos | 202 → 223 KB | 1,2 (sin jugadores) → 2,4 s | 0,006 | 32 → 104 ms |
| `/equipos/RED` | 205 → 220 KB | 1,3 → 1,3 s | 0 | 96 ms |
| `/jugador/3770` | 208 → 219 KB | 2,0 → 1,6 s | 0 | 48 → 72 ms |

El límite era un 10 % más de peso. Comparar se pasa por 1 KB, que son las
paletas a prueba: se van al elegir. Su LCP no es comparable con el de la base,
que se midió con la página vacía.

### Seguridad

Revisión de la rama: **ninguna vulnerabilidad explotable.** Mirado: HTML
insertado sin escapar (todo sale de constantes o de datos propios), parámetros
de la dirección (solo números), descargas del pipeline (dominio fijo para las
fotos de entrenador), CSP (sin terceros nuevos en producción), flujos de
GitHub y credenciales (ninguna en la rama). `npm audit`: 0 avisos. De refuerzo,
los apellidos que van dentro de un script en Comparar ya no podrían cerrarlo.

### Limpieza

- Fuera 9 imágenes, tres componentes, varias funciones y tipos, y el CSS de
  insignias y percentiles, que no usaba nadie.
- El pipeline ya no calcula parciales por cuarto ni quintetos: no se enseñaban.
  `teams.json` pasa de 98 a 46 KB cuando lo regenere el bot.
- Dependencias: `next`, `react`, `react-dom` y `@vercel/analytics`. Ni `gsap` ha
  hecho falta.
