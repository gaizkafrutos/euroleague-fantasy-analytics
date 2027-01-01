# HoopIQ

Web de análisis del EuroLeague Fantasy Challenge: cruza los precios del juego
con las estadísticas oficiales para decidir a quién fichar, vender y poner de
capitán. Se usa sobre todo en el móvil.

- `pipeline/` (Python, paquete `efa`): descarga datos, calcula métricas y
  proyecciones, y escribe los JSON de `web/src/data/`.
- `web/` (Next.js, App Router, CSS propio en `src/app/styles/`): los lee al
  compilar. Sin backend ni base de datos.

## En curso: el rediseño

El encargo, las reglas y el estado de cada tarea están en
[docs/PLAN-REDISENO.md](docs/PLAN-REDISENO.md). Léelo antes de tocar la web.
Si existe `DESIGN.md`, manda en lo visual.

- Se trabaja en la rama `rediseno`. **Nada de push ni fusión a `main` hasta que
  Gaizka escriba «publica»**: `main` se publica sola.
- Un bot hace commits de datos en `main` varias veces al día. No edites a mano
  ni subas regenerados `web/src/data/`, `data/` ni `web/public/fotos/`.
- Las tareas de diseño (3 a 11) esperan visto bueno, una a una.
- Dependencias de la web: `next`, `react`, `react-dom`, `@vercel/analytics` y,
  solo si hace falta, `gsap`. Ninguna más sin preguntar.
- No se cambian las reglas del juego de `web/src/lib/squad.ts`.
- `FANTAKING_TOKEN` no aparece nunca en código, logs ni capturas.
- Ninguna cifra inventada: si no se puede justificar, no se enseña.
- Móvil primero: 375, 390, 430 y 1280 px. Zonas táctiles de 44 px.
- Textos en español, concretos y sin eslóganes.

## Comandos

```bash
# Web (desde web/)
npm run dev
npm run typecheck && npm test && npm run verify:squad && npm run build
npm run test:e2e            # necesita el build hecho
node scripts/medir.mjs      # peso, LCP, CLS e INP; necesita `next start -p 3100`

# Pipeline (desde la raíz)
python -m pytest pipeline/tests -q
ruff check pipeline
python -m efa build         # regenera los datos; no los subas en esta rama
```

Las pruebas de `web/e2e/` no se borran ni se debilitan: si cambia el marcado, se
adapta la misma comprobación.
