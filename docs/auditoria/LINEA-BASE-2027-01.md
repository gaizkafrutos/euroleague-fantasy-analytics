# Línea base antes del rediseño (1 de enero de 2027)

Medida con `web/scripts/medir.mjs` sobre `main` (ef624bd): Chromium a 390 px, CPU
cuatro veces más lenta y red de 1,6 Mb/s. Mediana de tres cargas. El INP sale de
unos toques simulados: sirve para comparar antes y después, no es el de usuarios
reales.

| Página | HTML | JS + CSS inicial | LCP | CLS | INP |
|---|---|---|---|---|---|
| `/` | 18 KB | 201 KB | 2,3 s | 0,002 | — |
| `/mercado` | 95 KB | 214 KB | 1,4 s | 0 | 168 ms |
| `/mi-equipo` | 61 KB | 226 KB | 1,3 s | 0 | **600 ms** |
| `/comparar` | 23 KB | 202 KB | 1,2 s | 0 | 32 ms |
| `/equipos/RED` | 26 KB | 205 KB | 1,3 s | 0 | — |
| `/jugador/3770` | 38 KB | 208 KB | 2,0 s | 0 | 48 ms |

Las cifras de peso son algo menores que las del plan porque aquí un KB son 1.024
bytes y no se cuenta el JS para navegadores antiguos, que ningún móvil actual
descarga. Lo que vale es comparar siempre con la misma herramienta.

El único dato fuera de objetivo es el INP de Mi equipo: al pulsar «Montar el
mejor equipo», el cálculo del once bloquea la pantalla.
