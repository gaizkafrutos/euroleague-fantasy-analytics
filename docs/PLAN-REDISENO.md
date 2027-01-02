# HoopIQ · Plan de rediseño y mejoras

Este archivo es el encargo completo. Vive en `docs/PLAN-REDISENO.md`. **Todo se hace en una sola conversación.** Lo técnico lo haces seguido, sin esperarme. En las tareas de diseño te paras al terminar cada una y esperas mi visto bueno. Si la conversación se compacta o se corta, vuelve a leer este archivo y sigue por donde marque «Estado».

Soy Gaizka, el dueño del proyecto. No soy programador experto: explícame las decisiones en lenguaje normal y dime las cosas directamente, aunque no me gusten.

---

## 1. Qué quiero conseguir

Hoy HoopIQ parece varios dashboards juntos dentro de una web. Quiero que parezca hecha por un estudio de diseño profesional: que buscar, comparar y fichar jugadores se sienta vivo, con transiciones cuidadas y una identidad propia.

El usuario juega al EuroLeague Fantasy Challenge, casi siempre desde el móvil y con una mano. Viene a decidir **a quién fichar, a quién vender y a quién poner de capitán**. Cada pantalla tiene que ayudarle a tomar una de esas decisiones.

**Esto me gusta y se queda:**
- El vídeo de la portada.
- El titular de la portada que entra en cortina, palabra a palabra.
- En la ficha de jugador, la foto en el centro con las estadísticas alrededor.

**Esto no lo quiero:** fondo crema con acento naranja por defecto, filas de cajas iguales, tarjetas para todo, degradados decorativos, textos grandilocuentes ni animaciones que retrasen al usuario.

---

## 2. Reglas

### Forma de trabajar
1. Trabaja en la rama `rediseno`, con un commit por bloque terminado, y súbela para que Vercel genere la *preview*. **Nunca hagas push a `main` ni la fusiones sin que yo escriba «publica»:** `main` se publica sola.
2. Un bot hace commits de datos en `main` varias veces al día. Trae `main` a tu rama de vez en cuando. No edites a mano `web/src/data/` ni `data/`.
3. **Cuándo sigues solo y cuándo me esperas:**
   - **Sigues solo:** tareas 0, 1, 2 y 12 (preparación, errores, proyecciones y auditoría). También las pruebas, el rendimiento y los arreglos técnicos de cualquier tarea.
   - **Esperas mi visto bueno:** tareas 3 a 11, las de diseño. Al acabar cada una, enséñame el resultado y no empieces la siguiente hasta que te diga que sí. Si te pido cambios, los haces y me lo vuelves a enseñar.
   - Dentro de una tarea de diseño no me pares por detalles: decide tú, termínala y enséñamela entera.
4. **Además, pregunta siempre antes de:** pagar algo, borrar trabajo que no se recupera, cambiar las reglas del juego en `lib/squad.ts`, tocar credenciales o publicar.
5. Si una petición mía perjudica la velocidad, la accesibilidad o la claridad, aplica la alternativa que mejor conserve la idea y dímelo.
6. No inventes datos ni métricas. Si una cifra no se puede justificar, no se enseña.
7. Al terminar cada tarea, actualiza «Estado» y escríbeme un mensaje corto: qué ha cambiado, enlace a la *preview* y qué probar en mi iPhone. En las de diseño, añade capturas de móvil y escritorio, las decisiones que has tomado y la pregunta «¿Le das el visto bueno?».
8. Si te mando un cambio a mitad de algo, atiéndelo primero y retoma.

### Qué no se puede romper
- **Arquitectura:** Next.js (App Router), React y CSS propio en `web/src/app/styles/`. Sin backend ni base de datos: la web lee JSON generados por el pipeline de Python.
- **Dependencias:** hoy solo hay `next`, `react` y `react-dom`. Aprobadas: `@vercel/analytics` y, si de verdad hace falta, `gsap` (con `@gsap/react`). Primero intenta cada efecto con CSS y View Transitions. Si usas GSAP, cárgalo solo en la página y el momento que lo necesite: el núcleo con ScrollTrigger y Flip pesa unos 53 KB. Ninguna otra librería sin preguntarme.
- **Seguridad:** la política CSP de `web/next.config.mjs` solo permite recursos propios. Nada de scripts, fuentes ni imágenes de terceros nuevos.
- **Token:** `FANTAKING_TOKEN` nunca aparece en código, logs ni capturas.
- **Imágenes:** el plan gratuito de Vercel limita las transformaciones de `next/image`. Para listas y tarjetas usa miniaturas estáticas del pipeline (`pipeline/efa/thumbs.py`), no más variantes.
- **Pruebas:** `web/e2e/` usa textos y clases actuales (`.cancha`, `.tok`, `.nm`, `a.eq-row`, `dl.cancha-figures`…). Si cambias el marcado, adapta la prueba a la misma comprobación. Nunca la borres ni la debilites para que pase.

### Móvil primero
Diseña a 390 px y luego amplía. Comprueba 375, 390, 430 y 1280 px. Zonas táctiles de 44 px como mínimo, sin scroll horizontal y con nada tapado por la barra inferior, el teclado o el notch.

### Movimiento
- Respuesta al pulsar: 100-160 ms. Cambios de interfaz: menos de 300 ms. Solo la portada puede ir más lenta.
- Anima `transform`, `opacity` y, para las cortinas, `clip-path`, con curvas definidas como tokens.
- Nada bloquea al usuario: si toca otra cosa a mitad de animación, responde.
- Con `prefers-reduced-motion`, sin desplazamientos ni bucles.
- Todo movimiento continuo se para fuera de pantalla.

### Velocidad
Referencia del 1 de enero de 2027, comprimido y sin contar imágenes:

| Página | HTML | JS + CSS |
|---|---|---|
| `/` | 19 KB | 213 KB |
| `/mercado` | 97 KB | 228 KB |
| `/mi-equipo` | 58 KB | 240 KB |
| `/comparar` | 22 KB | 215 KB |
| `/equipos/RED` | 26 KB | 217 KB |
| `/jugador/3770` | 38 KB | 221 KB |

- La carga inicial de una página no puede subir más de un 10 % en JS + CSS. Lo que pase de ahí se carga después, sin bloquear, y como máximo 60 KB más por página.
- Objetivos en móvil: LCP < 2,5 s, CLS < 0,1, INP < 200 ms.

### Definición de «terminado»
Un bloque solo está terminado si:
- Pasan `npm run typecheck`, `npm test`, `npm run verify:squad`, `npm run build` y `npm run test:e2e` en `web/`. Si tocas el pipeline, también `python -m pytest pipeline/tests -q` y `ruff check pipeline`.
- Has abierto la web en el navegador, la has usado como un usuario y has corregido lo que se vea mal, en móvil y en escritorio. Una captura fija no basta para juzgar una animación: míralas en marcha.
- El peso sigue dentro del límite.

### Herramientas que debes usar
Úsalas cuando aporten algo. Si alguna no está disponible, dímelo y sigue.

| Para | Usa |
|---|---|
| Ver y usar HoopIQ mientras trabajas | navegador integrado o Claude en Chrome |
| Medidas de móvil, capturas y pruebas repetibles | Playwright, que ya está en `web/` |
| Entrar en webs de referencia y analizarlas | Claude en Chrome o navegador integrado |
| Dirección visual, jerarquía, crítica | skill `impeccable` |
| Recetas de animación con valores probados | `docs/referencias/tecnicas-motionsites/` (ver tarea 3) |
| Pulsación de botones, curvas, detalle de animación | skill `emil-design-eng` |
| Varias versiones de una pieza para elegir | skill `prototype` |
| Sensación de app en el móvil, teclado, áreas seguras | skill `mobile-native` |
| Rendimiento de React/Next | skill `vercel-react-best-practices` |
| Contraste y accesibilidad | skill `design:accessibility-review` |
| Revisar cálculos y gráficos | skills `data:validate-data` y `data:data-visualization` |
| Antes de decir «hecho» | skill `verification-before-completion` |
| Documentación de Next.js, React, Playwright | conector Context7, con la versión de `package.json` |
| Previews, errores y visitas | conector Vercel, **solo lectura** |

No instales skills, plugins ni MCP nuevos sin preguntarme. No uses dos skills de diseño a la vez para la misma decisión. Si dos skills se contradicen, manda este archivo y después `DESIGN.md`.

---

## 3. Qué hay que hacer

Este es el orden recomendado. Puedes cambiarlo si tienes un motivo.

### 0. Preparación
1. La copia del ordenador está en una rama antigua (`claude/auditoria-4`, del 22 de diciembre). Cambia a `main`, tráela al día y crea desde ahí la rama `rediseno`. No borres ramas ni archivos sin guardar. Incluye este archivo en el primer commit.
2. Crea un `CLAUDE.md` corto en la raíz: qué es el proyecto, comandos, reglas de este plan y enlace a él.
3. Tu estudio de referencias irá en `docs/referencias/`, que ya existe. El repositorio es público: añade esa carpeta a `.gitignore` para no publicar capturas de otras webs.
4. Mide la línea base (peso, LCP, CLS e INP en móvil) de las seis páginas de la tabla y guarda capturas a 390 y 1280 px.
5. Analítica: está activada en Vercel, pero la web no lleva el componente y por eso marca 0 visitas. Añade `@vercel/analytics` en `web/src/app/layout.tsx` y comprueba que la CSP no lo bloquea.


---

### 1. Errores y base técnica

**1.1 Buscadores.** Hay cuatro, cada uno con su código: cabecera (`ui/PlayerSearch.tsx`), Mi equipo (`team/SquadSearch.tsx`), Comparar (`compare/Comparator.tsx`) y Mercado (`market/MarketExplorer.tsx`).

*Mi error:* en el móvil, al escribir en el de «Mi equipo» y tener que bajar, se vuelve loco con el teclado y no funciona bien.

- Reprodúcelo antes de tocar nada y dime la causa. Pistas, sin confirmar: los resultados salen debajo de los filtros y quedan bajo el teclado; al fichar se vuelve a enfocar el campo, lo que puede provocar un salto; la cabecera *sticky* y la barra inferior fija se mueven con el teclado; los resultados responden a `mousedown`, no a `pointer` o `click`; y nada usa `visualViewport`.
- Unifica la lógica: una sola búsqueda (tildes, apellido, club), un mismo teclado y un mismo comportamiento táctil. Cada buscador conserva su acción final.
- En el móvil, al escribir, el campo queda arriba y los resultados ocupan el hueco visible sobre el teclado, con su propio scroll. Deslizar no puede fichar a nadie por accidente.
- Añade pruebas táctiles de los cuatro. Playwright no simula el teclado real de iOS: dime exactamente qué probar en mi iPhone.

**1.2 Favicons, títulos, cabeceras y pies.** Revisa todo y corrige lo que falle. Ya detectado:
- El manifiesto solo tiene el SVG y un PNG de 180 px: faltan 192, 512 y *maskable*. Tampoco hay `favicon.ico`.
- `theme-color` es claro en toda la web, también en la portada, que es oscura; y el manifiesto usa el oscuro.
- No hay URL canónicas.
- Los enlaces internos del pie (`layout.tsx`) y uno de `metodologia/page.tsx` usan `<a>` en vez de `<Link>` y recargan la página entera.
- Comprueba título, descripción y tarjeta para compartir de cada tipo de página, también en fichas de jugador y club.


---

### 2. ¿Sirven las proyecciones y los gráficos?

Empieza por un informe en `docs/auditoria/`. Después aplica lo que demuestre ser mejor y deja fuera lo dudoso, explicando por qué.

**Punto de partida (datos del repo, 1 de enero de 2027):**
- En lo publicado antes de cada jornada, el error medio es de 4,45 puntos, frente a 5,19 de usar la media de cada jugador.
- Pero frente a «media × probabilidad de jugar», que es mucho más simple, no hay ventaja en error medio (4,45 frente a 4,41), y **la fórmula simple ha fallado menos en todas las jornadas de la J7 a la J20**. El modelo sí ordena algo mejor a los jugadores en el total (0,606 frente a 0,589) y evita mejor los fallos grandes. Explícame por qué y si el modelo se gana su complejidad.
- El once óptimo ha sumado 144,3 puntos de media, frente a 128,6 del de referencia, y le ha ganado en 11 de 19 jornadas.
- En diciembre ya se probó a ajustar parámetros, el marcador esperado y las bajas de compañeros: nada mejoró más de 0,03 puntos. **No repitas esa búsqueda** salvo que tengas una idea distinta.

**Qué hay que averiguar:**
1. ¿En qué decisiones ayuda de verdad: fichar, vender, capitán o entrenador? Mide cada una por separado, no solo el error medio.
2. Desde la J19, a quien no está en el parte de lesiones se le da un 100 % de probabilidad de jugar, y juega el 89 %. Viene de un cambio nuestro del 22 de diciembre. ¿Nos compensa esa simplificación o conviene matizarla?
3. Hoy `meta.formulaCheck.ok` es `false` (85,5 % de puntuaciones exactas). ¿Es un problema real o un umbral demasiado estricto?
4. Inventario de todos los gráficos y cifras: qué decisión apoya cada uno, si se entiende en 5 segundos y si se queda, se simplifica, se fusiona o se elimina.
5. Entre 3 y 5 aportaciones nuevas que mejoren decisiones, ordenadas por valor y esfuerzo, hechas con datos que ya tenemos. Ideas que puedes evaluar: capitán seguro frente a arriesgado, momento de vender antes de una bajada, o comparar tu equipo con el óptimo.

Cualquier cambio del modelo se valida solo con partidos anteriores a cada predicción y se adopta únicamente si mejora fuera de la muestra.


---

### 3. Dirección de diseño

Aquí es donde la web tiene que dar el salto. No diseñes de memoria: **sal a mirar trabajo de profesionales, úsalo y entiende por qué funciona.**

**3.1 Estudio de referencias.** Yo no te voy a pasar imágenes: **las referencias las buscas todas tú.** Entra con el navegador en **10-12 webs** y úsalas de verdad: baja, pulsa, abre menús, cambia de página, míralas también a 390 px. Reparte la búsqueda:
- 4-5 de deporte. Busca en `awwwards.com/websites/sports/`; algunas que aparecen ahí: Carlos Sainz, Žalgiris Arena, Jaguar TCS Racing. Mira también FC Porto Memorial.
- 3-4 premiadas por sus transiciones o interacción (Awwwards, FWA, Webby).
- 2-3 productos con muchos datos que no parecen un dashboard.

Si una web no carga o pide registro, cambia a otra. No te quedes con las primeras que salgan: descarta las que no aporten nada a HoopIQ. Para cada una, guarda capturas de lo que te interese y escribe en `docs/referencias/ANALISIS.md`:
- Enlace y qué sensación da en los primeros 5 segundos.
- El detalle que la hace parecer profesional: jerarquía, ritmo, tipografía, fotografía, espacio.
- Su movimiento, **medido y no a ojo**: qué se mueve, cuánto dura, con qué curva y qué lo dispara. Puedes consultar los estilos calculados y `document.getAnimations()`.
- Qué idea concreta nos llevamos, en qué pantalla de HoopIQ y cuánto costaría en rendimiento.

**Coge principios, no copies:** nada de código, textos, imágenes, logos ni composiciones enteras de otros.

**3.2 Técnicas de MotionSites.** En `docs/referencias/tecnicas-motionsites/` tienes una copia de sus guías de técnicas (licencia MIT; no hay nada que instalar). Lee `craft.md` e `INDEX.md`, y del resto solo el archivo que necesites: texto, scroll, profundidad, botones o composición. Posibles encajes: carrusel con profundidad y cambio de color para los jugadores, texto en cortina, botones con respuesta. Son ejemplos sueltos: adáptalos a nuestro React y CSS.
- Están pensadas para páginas de venta, y HoopIQ es una herramienta que se usa a diario: quédate con lo que ayude a decidir o dé respuesta, no con el espectáculo.
- No cargues sus vídeos, imágenes ni librerías externas: nuestra CSP los bloquea.
- Una técnica protagonista por pantalla y 2-3 de apoyo. Si todo se mueve, nada destaca.

**3.3 Decidir.** Crea tres direcciones muy distintas para la misma pantalla (Mercado en móvil) con datos reales. Distintas en estructura, tipografía y forma de enseñar al jugador, no solo en color. Ninguna puede ser crema + naranja + cajas, y la portada oscura con vídeo debe encajar. Critícalas como un director de arte exigente, enséñamelas funcionando en móvil, di en qué referencias se apoya cada una y cuál elegirías y por qué. **Elijo yo**, y puedo mezclar partes de varias.

**3.4 Escribir `DESIGN.md`** con la dirección que yo elija:
- La idea en dos frases y el rasgo por el que se recordará HoopIQ.
- Tipografía: una escala de 6-8 tamaños. Hoy hay 58 valores de `font-size` distintos.
- Color por función (fondo, texto, acción, sube, baja, club), preparado para cambiar de paleta sin tocar componentes.
- Espaciado, radios, sombras y curvas de movimiento, con muy pocos valores.
- Cómo se enseña siempre a un jugador: foto, nombre, club, precio y proyección.
- Lista de cosas prohibidas.

**Prueba final de cada pantalla:** si tapas el logo, ¿podría ser la web de cualquier otra empresa? Si la respuesta es sí, no está terminada.

---

### 4. Sistema, cabecera y transiciones

**4.1 Base visual.** Aplica la escala tipográfica y los tokens a toda la web. Elimina el CSS que quede sin uso.

**4.2 Botones.** Hoy solo tres elementos responden al pulsarlos y el resto solo cambia al pasar el ratón, así que en el móvil parece que no hacen nada. Todo lo pulsable debe responder al instante. Fichar a alguien merece una confirmación más especial que un filtro.

**4.3 Buscador de la cabecera.** Pasa a ser una lupa a la derecha. Al pulsarla, la barra se abre con una animación fluida, **con el cursor ya puesto y el teclado abierto**. En iOS eso exige enfocar el campo dentro del mismo toque: compruébalo. Se cierra con Escape, con un botón o tocando fuera, y el foco vuelve a la lupa. Mantén el atajo `/` en escritorio.

**4.4 Cambio de página.** Ahora es agresivo. Quiero una transición vistosa y profesional.
- Usa la integración de View Transitions de Next.js y React. Consulta en Context7 la guía exacta de la versión instalada.
- La cabecera y la barra inferior no se mueven. El contenido cambia según vayas hacia delante o hacia atrás.
- Efecto estrella: la foto del jugador viaja desde la lista hasta su ficha; el escudo, desde Equipos hasta el club.
- Arregla el salto entre la portada oscura y el resto claro: los colores cambian de golpe por `:root:has(.portada)`.
- Si el navegador no lo soporta, la navegación funciona igual, sin animación. Comprueba que atrás conserva la posición del scroll y los filtros.


---

### 5. Portada
`components/home/Portada.tsx`, `styles/06-portada.css`.

- **Se quedan** el vídeo y el titular en cortina.
- Revisa el texto: escribe 3 versiones del relato completo, deja puesta la mejor y enséñame las otras dos. Concreto, sin eslóganes vacíos y que se entienda qué hace HoopIQ en la primera pantalla. Corrige de paso «Tu once»: son diez jugadores y un entrenador.
- Mejora la fluidez al bajar: hoy las frases se encienden y apagan al cruzar el centro. Que el scroll se sienta continuo, sin secuestrarlo ni quedarse a tirones en un móvil normal.
- Rediseña el final, que ahora son tres enlaces de texto. Que enseñe algo vivo con datos del día, como el jugador de la jornada, y lleve a la acción.
- El vídeo no puede retrasar la primera imagen.

---

### 6. Mercado
`app/mercado/page.tsx`, `components/market/`.

Quiero que el usuario **sienta que está buscando jugadores**, no que lee una tabla que ya estaba ahí.

- Piensa 2 o 3 conceptos de exploración antes de programar y quédate con el más fuerte. Por ejemplo: partir de una necesidad («me falta un pívot y tengo 9 créditos»), descartar y guardar candidatos, o filtros que reorganizan la lista a la vista.
- La foto del jugador, mucho más grande y protagonista. Las miniaturas actuales miden 96 px de ancho y se verían borrosas: genera un segundo tamaño en `pipeline/efa/thumbs.py`, con su prueba, y cárgalas según aparecen. No sirvas los PNG originales: pesan entre 500 y 850 KB.
- Al filtrar u ordenar, los jugadores se recolocan con suavidad.
- Fichar desde la lista da respuesta inmediata y muestra cómo queda el presupuesto.
- Conserva la tabla completa y la nube para quien quiera todos los datos, como vista secundaria.
- Los filtros viven en la URL: se comparten y sobreviven al botón de atrás.

---

### 7. Mi equipo
`components/team/SquadConsole.tsx`, `components/team/squad/`.

- **La cancha:** que el quinteto luzca. Fotos grandes, posiciones creíbles sobre la pista, capitán inconfundible y proyección legible. Debe funcionar a 375 px sin amontonarse.
- **Despliegue de jugadores:** sexto hombre, banquillo y entrenador se distinguen de un vistazo por cuánto puntúan (100 % o 50 %).
- **Proyecciones y estadísticas:** ahora son cuatro bloques de cifras con letra pequeña. Empieza por la respuesta («tu equipo apunta a 148 puntos») y después qué puedo mejorar y cuánto gano.
- Fichar, quitar e intercambiar: el jugador se mueve hasta su sitio y el total cambia a la vista.
- El equipo vacío debe invitar a empezar, no enseñar ceros.
- No cambies las reglas de `lib/squad.ts`.

---

### 8. Comparar: un 1 contra 1
`components/compare/Comparator.tsx`.

Quiero que parezca que los dos jugadores **compiten para que los fiches**.

- El modo principal es un duelo de dos: fotos grandes enfrentadas, colores de cada club y una entrada con tensión al elegir al segundo.
- El duelo se libra por asaltos, pocos y decisivos: proyección, techo, valor por crédito, regularidad y calendario. En cada uno se ve quién gana y por cuánto.
- Un veredicto claro y justificado: «Ficha a X si buscas techo; a Y si buscas seguridad». Si están igualados, se dice. Nada de un ganador inventado a partir de una suma arbitraria.
- Termina en la acción: fichar al elegido.
- Sugiere rivales lógicos: mismo puesto y precio parecido.
- Hoy se admiten hasta cuatro. Con tres o cuatro, pasa a la tabla actual mejorada, y en el duelo ofrece «ver todos los datos». Los enlaces `?ids=` antiguos siguen funcionando.

---

### 9. Equipos
`app/equipos/[code]/page.tsx`, `components/team/NextMatch.tsx`.

- **Próximo partido:** fuera de la tarjeta. Que sea una escena inmersiva con los dos escudos, sus colores, la probabilidad y el margen esperado. Debe dejar claro que es una estimación, y unir la decisión que apoya: fichar o no al entrenador.
- **Plantilla:** ahora es una lista de nombres y números. Dale una vuelta con fotos, quién importa de verdad, quién está de baja y quién es un chollo.
- **Los cuatro factores:** me parecen puestos al azar. En realidad son un estándar del análisis de baloncesto (tiro, pérdidas, rebote ofensivo y tiros libres), pero si yo no lo entendí, los usuarios tampoco. Une esa sección con «Ataque y defensa» en un solo perfil del equipo que responda a dos preguntas: ¿cómo juega? y ¿qué significa para mis fichajes? Destaca lo más relevante y deja el resto de estadísticas disponible. Explícame tu selección.
- Revisa si «Próximos cinco», «Lo que concede», «Por cuartos» y «Quintetos» merecen su sitio, según la tarea 2.

---

### 10. Ficha de jugador
`app/jugador/[id]/page.tsx`, `styles/05-ficha-jugador.css`.

- Se queda la foto en el centro con las estadísticas alrededor.
- En la rama local `claude/marco` hay una prueba de octubre sin fusionar («el jugador sale del marco»). Mírala y dime si aprovecha algo.
- **Movimiento de las estadísticas:** quiero que floten un poco, como burbujas, o que un aro de color se mueva a su alrededor. Prueba las dos y una combinada, deja puesta la mejor y dime cómo ver las otras en la *preview*. Condiciones: el número siempre se lee, el aro sigue representando el percentil y no es solo adorno, el movimiento es mínimo, se para fuera de pantalla y se puede detener.
- Trae lo bueno de las demás pantallas: respuesta de botones, paso al duelo con un rival sugerido y estilo del próximo partido.
- Optimiza la página: es larga. Arriba, lo que decide; lo demás, plegado o más abajo.
- Comprueba nombres largos, jugadores sin foto, lesionados, recién llegados sin datos y entrenadores.

---

### 11. Paletas
Con el diseño cerrado, prepara **4 o 5 paletas muy distintas** y un selector visible solo en la *preview*, para verlas en todas las pantallas. Todas con contraste AA, también con los colores de los 20 clubes y en los gráficos. Incluye al menos una oscura completa y explica qué transmite cada una.

**Esta decisión es mía.** Dime cuál te parece mejor y espera. Cuando yo elija, elimina el selector y las paletas descartadas, y actualiza también iconos, tarjeta para compartir y `lib/brand.ts`.

---

### 12. Auditoría final
Revisa la web como si no la hubieras hecho tú:
- Qué sobra, qué se puede mejorar y qué falta para llegar a la excelencia.
- Recorrido completo en móvil: entrar, buscar, comparar, fichar y revisar el equipo.
- Velocidad frente a la línea base, accesibilidad, textos, enlaces, estados vacíos y errores.
- Código, CSS, imágenes y dependencias sin uso.
- `/security-review` sobre la rama.

Entrégalo ordenado por impacto: «imprescindible antes de publicar», «recomendable» y «ideas». Corrige lo imprescindible. **No fusiones con `main` hasta que te diga «publica».**

---

## 4. Estado

| Tarea | ¿Espera mi visto bueno? | Estado | Notas y decisiones |
|---|---|---|---|
| 0 · Preparación | No | Hecha | Rama `rediseno` desde `main` (ef624bd). Línea base en `docs/auditoria/LINEA-BASE-2027-01.md`; se mide con `web/scripts/medir.mjs`. Analítica puesta; empieza a contar visitas de producción cuando se publique. |
| 1 · Errores y base | No | Hecha | Un solo buscador (`components/search/SearchBox.tsx`, `lib/search.ts`): en el móvil, hoja a pantalla completa medida con `visualViewport`. INP de Mi equipo, de 600 a 40 ms. Iconos, canónicas y tarjetas por página. Falta probarlo con el teclado real de un iPhone. |
| 2 · Proyecciones y gráficos | No | Hecha | Informe en `docs/auditoria/PROYECCIONES-2027-01.md` (incluye el inventario de gráficos para las tareas 6 a 10). La web ayuda sobre todo a elegir entrenador. El modelo se queda. Descontado quien nunca ha debutado; arreglada la falsa alarma de la fórmula; fuera «Los más regulares». El bloque «¿En qué decisiones ayuda?» y el descuento se ven con la primera captura tras publicar. |
| 3 · Dirección de diseño | Sí | Hecha | Elegida la B, «La presentación»; deslizar jugadores se queda igual. La lista de abajo se cambia por una cuadrícula de cromos: la misma baraja vista de lejos (ya en `/mercado`). Normas en `DESIGN.md`. Fotos recortadas nuevas del pipeline: `carteles/` y `cromos/`. |
| 4 · Sistema y transiciones | Sí | Hecha | Toda la web en negro, acción en blanco, siete tamaños de letra más el de cartel. Lupa a la derecha. Transiciones en `components/motion/` y `styles/14-movimiento.css`. Con el botón atrás del navegador no hay animación, para recuperar al instante scroll y filtros. Falta probar el teclado en un iPhone real. El 1 de enero, Gaizka pidió rehacer el cambio de página (se superponían los textos): ahora la página nueva es una hoja opaca que tapa a la vieja. |
| 5 · Portada | Sí | Hecha | Siguen el vídeo y el titular. A petición de Gaizka (1 de enero): sin el fichaje del día, sin datos ni pie, y un relato épico de cuatro frases grandes que se mueven con el scroll. El vídeo va escrito en la página y arranca sin esperar al JavaScript. Visto bueno el 1 de enero. Después, a petición suya: el buscador del móvil no enseña nada hasta escribir y luego tapa la pantalla entera; todo probado también con el motor de Safari (`e2e/iphone.spec.ts`), que descubrió que el cambio de página seguía superponiendo textos y que el vídeo WebM se colgaba. |
| 6 · Mercado | Sí | Hecha | Una baraja con dos distancias: un jugador a pantalla completa o todos en cromos. La ordena la decisión (fichar, capitán, entrenador, suben, minutos). Filtros de nombre, puesto y precio en la dirección. Fichar enseña al momento plazas y presupuesto. La tabla y la nube quedan como vistas aparte (`?vista=tabla`, `?vista=grafico`) y se cargan al pedirlas. Pruebas en `e2e/mercado.spec.ts`, también con el motor de Safari. |
| 7 · Mi equipo | Sí | Hecha | La pista toma el color del club de tu capitán. Arriba, a cuánto apunta el equipo y cuánto ganas con cambios; debajo, quinteto en la cancha, sexto y entrenador al 100 % y banquillo al 50 %. Tocar a un jugador abre ficha, mover, capitán y quitar; tocar un hueco, el buscador en ese puesto. Vacío no enseña ceros. Los cálculos largos van en otro hilo (`lib/squad.worker.ts`). Visto bueno el 1 de enero. Los entrenadores ya llevan foto, de la plantilla de cada club en la web oficial (`ingest/coach_photos.py`). Pruebas en `e2e/equipo.spec.ts`, también con el motor de Safari. |
| 8 · Comparar 1 contra 1 | Sí | Aprobada | Dos mitades con el color de cada club, partidas por una grieta que baja por los cinco asaltos y se corre hacia el que pierde. Asaltos: puntos, puntos por crédito, minutos, calendario y opciones de subir de precio. «Techo» y «regularidad» no están: el techo sale de la proyección y daría siempre el mismo ganador, y la regularidad no predice (informe de proyecciones, punto 5). El veredicto no suma asaltos: mira quién puntúa más y cuánto cuesta de más. Con menos de un punto los da por igualados, porque medido en las jornadas 2 a 20 es cara o cruz (`docs/auditoria/duelo.py`). Con tres o cuatro sale la tabla de siempre. Pruebas en `e2e/duelo.spec.ts`. |
| 9 · Equipos | Sí | Aprobada | El próximo partido es una escena partida entre los dos clubes, con la grieta en la probabilidad; debajo, el margen esperado, que es una estimación, y si fichar o no al entrenador (su puesto entre los 20). Plantilla con fotos: delante los que más puntúan, detrás el resto con «Chollo» (5 % mejor del mercado) y «Duda», y aparte las bajas. **Selección de estadísticas:** «Cuatro factores», «Ataque y defensa» y «Lo que concede» son ahora dos preguntas. ¿Cómo juega? enseña ataque, defensa y solo los rasgos en los que está entre los 5 primeros o los 5 últimos, con su puesto (los percentiles no se entendían) y por qué importa en el Fantasy; las once cifras siguen en «Todas sus estadísticas». ¿Qué significa para tus fichajes? dice cuánto puntúan los suyos, qué puesto se lo lleva y a quién le conviene enfrentarse a ellos. Fuera «Por cuartos» y «Quintetos» (no ayudan a decidir, informe de proyecciones). «Próximos cinco» se une a lo que regala cada rival. En `/equipos`, arriba los diez partidos de la jornada. Pruebas en `e2e/club.spec.ts`. **Última vuelta:** los párrafos pasan a barras con el escudo en su puesto, el reparto por puesto contra lo normal de la liga y el mejor jugador dentro de un aro. |
| 10 · Ficha de jugador | Sí | Aprobada | Foto en el centro sobre el color del club, el apellido en cartel detrás y seis burbujas alrededor. **Movimiento:** probadas las dos ideas y la combinada; queda puesta la combinada: cada burbuja flota unos píxeles a su ritmo y una bola recorre el aro hasta su puesto, de una en una. Elegida por Gaizka; las otras dos, borradas. El aro es el percentil; al tocar una burbuja se lee con palabras («más que 99 de cada 100 aleros»). La zona que se pulsa no se mueve. Se para con un botón, fuera de la pantalla y con movimiento reducido. De `claude/marco` se aprovecha la idea (la figura sale de un plano de color y su corte cae justo en el borde), no el código: los recortes de `carteles/` ya vienen sin hueco debajo. Arriba, lo que decide: puntos, precio, si compensa y «Fichar». Después veredicto, rival sugerido con paso al duelo, próximo partido, precio y partidos; la cuenta de la proyección y el perfil, plegados. Entrenadores con sus propias burbujas. La foto ya no gasta transformaciones de `next/image`. Pruebas en `e2e/ficha.spec.ts`. **Última vuelta:** las razones son cifras con flecha; la cuenta de la proyección, una cascada en puntos (`player/Breakdown.tsx`); la del entrenador, su baremo con el margen esperado marcado. |
| 11 · Paletas | Sí | Segunda ronda: falta que Gaizka elija | Descartadas Noche (muy oscura) y Voltio (chillona); nada de naranja, tampoco en el logotipo de la web. **Día** pasa a ser la base (`01-tokens.css`). A prueba en `20-paletas.css`, con el botón «Pruebas»: **Día azul** (blanco, tinta marina, botones azules), **Césped** (blanco, verde oscuro y enlaces violeta; idea de Wimbledon), **Hielo**, **Lila** (lavanda y violeta; idea de Sorare), **Menta** (verde agua y petróleo), **Rosa claro** (Prensa suavizada) y **Prensa** (se queda hasta aclarar: Gaizka dijo que no y que sí en el mismo mensaje). Recomendada: Día azul. Al elegir: pasar la ganadora a `01-tokens.css`, borrar el resto y el selector, y cambiar iconos, tarjeta de compartir, `brand.ts` y `themeColor`. |
| 12 · Auditoría final | No | Hecha | Informe en `docs/auditoria/AUDITORIA-FINAL-2027-01.md`. Dos defectos de la ficha corregidos con prueba; seguridad sin hallazgos; 1.142 enlaces y 790 imágenes sin fallos. Falta elegir paleta, y que Gaizka escriba «publica». |
