# DESIGN.md · HoopIQ

Manda en lo visual. Si una pantalla y este archivo no coinciden, se cambia uno de
los dos a propósito. Dirección elegida por Gaizka el 1 de enero de 2027: «La
presentación» (B).

## La idea

Cada jugador sale a la pista como en la presentación de un partido: solo, a
pantalla completa, con el color de su club y su apellido enorme detrás. Los datos
van debajo, sobre el fondo, y son tres.

**Por lo que se recuerda HoopIQ:** la pantalla entera cambia al color del club
según pasas de jugador.

## De cerca y de lejos

Una lista no es otra pantalla: es la misma baraja vista desde más lejos.

- **De cerca**: un jugador ocupa la pantalla y se desliza al siguiente.
- **De lejos**: todos, como cromos de tres en tres, con la misma cifra que ordena.
- Se pasa de una a otra sin perder el sitio: la foto elegida viaja entre las dos.
- Lo que ordena (fichar, capitán, entrenador, suben, minutos) es común a ambas.

## La pista

El escenario de una pantalla (`.is-pista`) y la cabecera comparten color,
`--pista` y `--pista-tinta`. En Mercado es el club del jugador que se mira; en Mi
equipo, el del capitán. Sin nadie, la pista es blanca.

En Mi equipo la cifra de cada placa es lo que de verdad suma en ese sitio: el
capitán ya doblado, el banquillo ya a la mitad. El fondo lo repite: color entero
si suma entero, hasta media altura si suma la mitad.

## El duelo

Cuando hay que elegir entre dos, la pantalla se parte en los dos colores con una
grieta en diagonal (`Corner` en `compare/Duel.tsx`). Cada dato es una franja con la
misma grieta, movida hacia el que pierde: se ve quién gana antes de leer. Se usa
entre dos jugadores y entre dos clubes. Nunca se suman franjas para dar un ganador.

El próximo partido de un club es la misma escena (`team/MatchScene.tsx`): en el móvil
la grieta corta en horizontal y en escritorio en vertical. Los diez partidos de la
jornada, en `/equipos`, son franjas. El escudo va siempre sobre un círculo blanco.

## Las burbujas

En la ficha, las medias flotan alrededor de la foto (`player/Bubbles.tsx`): disco del
color del texto de la pista y cifra del color del club. El aro se llena según a cuántos
de su puesto supera, y el movimiento lo repite: no hay movimiento que no diga algo. Lo
que se pulsa está quieto; flota el dibujo.

## Un puesto, no un percentil

«3.º de 20» se entiende; «p88» no. Un equipo se cuenta con puestos y con una escalera
de veinte casillas (`team/Profile.tsx`), y solo con los rasgos en los que se sale.

## Cómo se enseña a un jugador

Siempre estas cinco cosas, en este orden de importancia: **foto, nombre, club,
proyección y precio**. Según el sitio:

| Sitio | Foto | Nombre | Club | Cifras |
|---|---|---|---|---|
| Escenario y ficha | `carteles/`, recortada, sobre el color del club | Apellido en cartel detrás; completo debajo | Fondo de color y texto | Tres, en cartel |
| Cromo | `cromos/`, recortada, sobre el color del club | Apellido | Fondo de color | La que ordena, arriba a la izquierda; precio debajo |
| Fila de tabla o buscador | `fotos/`, 36 px | Completo | En texto | Alineadas a la derecha |

Sin foto (entrenadores), el escudo sobre un círculo blanco. La foto no se
recorta en círculo, no lleva sombra ni brillo. Duda y baja se dicen con palabras,
no solo con color.

## Tipografía

| Nombre | Tamaño | Para |
|---|---|---|
| `--t1` | 12 | Etiquetas y pies |
| `--t2` | 14 | Secundario y tablas |
| `--t3` | 16 | Texto, botones y campos |
| `--t4` | 20 | Nombre de jugador y subtítulo |
| `--t5` | 24 | Título de sección |
| `--t6` | 32 | Cifra |
| `--t7` | 40 | Cifra protagonista |
| `--cartel` | 48 a 88 | Título de página; un apellido puede ser mayor |

- **Anton** (`--font-cartel`): títulos de página, apellidos y cifras grandes.
  Nunca por debajo de 24 px ni en frases largas.
- **Archivo** (`--font-title`, `--font-num`): títulos de sección y cifras en columna.
- **Schibsted Grotesk** (`--font`): todo lo demás.

Excepciones escritas: titular y relato de la portada, cabecera de la ficha (hasta
la tarea 10) y
los textos dentro de gráficos, que van en unidades del dibujo.

## Color por función

Viven en `web/src/app/styles/01-tokens.css`. Cambiar de paleta es tocar ese bloque.

| Función | Variables |
|---|---|
| Fondo | `--bg`, `--bg-raised`, `--bg-sunken`, `--line`, `--line-strong` |
| Texto | `--ink`, `--ink-2`, `--ink-3` |
| Acción y dato destacado | `--brand`, `--on-brand` (azul con texto blanco) |
| Sube / baja | `--pos`, `--neg`, siempre con signo o palabra |
| Club | `--club`, `--sobre`, de `web/src/lib/club-colors.ts` |
| Logotipo | `--logo`, el color de la acción. El naranja no se usa en ningún sitio |

La paleta es **Día azul**, elegida por Gaizka el 2 de enero de 2027: blanco, tinta
azul marino y acción en azul. El resto del color lo ponen los clubes. Ningún
componente lleva colores sueltos: usa variables, también en los gráficos (`--mark`
para lo que acompaña, `--brand` para el protagonista). Todo texto cumple AA; lo
comprueba `npm test`. Iconos, tarjeta de compartir y barra del navegador repiten
esos colores en `lib/brand.ts`. La portada, en el móvil, va en azul marino
(`--noche`): el texto está escrito sobre el vídeo.

## Antes un dibujo que una frase

- Una razón es una cifra con dos o tres palabras debajo (`.cifras`) y, si es buena
  o mala, una flecha con su color (`ui/Arrow.tsx`).
- Un puesto entre los 20 es una barra que se llena, con el escudo en la punta.
- Una parte de un total es una barra o un aro; lo normal de la liga, una raya.
- Una cuenta es una cascada: cada paso empieza donde acabó el anterior.
- Las explicaciones largas van plegadas o en Metodología. Ninguna se pierde.

## Espacio, formas y sombra

- Espacios: 4, 8, 12, 16, 24, 40. Margen lateral: 16 en el móvil, 24 en escritorio.
- Radios: 4 (piezas pequeñas), 8 (campos), 14 (paneles) y píldora (botones y filtros).
- Sombra: solo en lo que flota (menús y resultados del buscador).

## Movimiento

| Variable | Valor | Para |
|---|---|---|
| `--pulsa` | 120 ms | Todo lo pulsable cede al tocarlo |
| `--cambia` | 200 ms | Cambio de estado |
| `--pasa` | 340 ms | Cambio de página, foto que viaja |
| `--sale` | curva de salida | Entradas |
| `--bota` | curva con rebote | Solo al confirmar |

- **Fichar** es lo único que celebra: se llena de verde, salta y suelta un aro.
- **Cambio de página** (`--pasa`, 340 ms): cabecera y barra quietas; lo nuevo es una
  hoja opaca que entra por la derecha al avanzar y por la izquierda al volver, y
  tapa a lo anterior. Nunca se funden dos páginas: se superponen los textos. Foto y
  escudo viajan a su destino. Lo hace `motion/page-move.ts` con elementos normales:
  nada de `view-transition` en la web, que en el motor de Safari deja el texto de la
  página nueva quieto encima del de la vieja.
- Con «reducir movimiento» no se anima nada y todo funciona igual.

## Prohibido

- Crema, naranja como color de interfaz y cajas con borde para agrupar.
- Un jugador sin foto o sin el color de su club en una pantalla de decisión.
- Más de tres cifras junto a una foto grande.
- Degradados (salvo el velo del vídeo de la portada), brillos, cristal esmerilado, sombras decorativas.
- Tamaños, colores o radios sueltos fuera de las variables.
- Textos que no quepan y se corten con puntos suspensivos en un nombre principal.
- Eslóganes y cifras que no se puedan justificar.

**Prueba final:** tapa el logo. Si podría ser la web de otra empresa, no está.
