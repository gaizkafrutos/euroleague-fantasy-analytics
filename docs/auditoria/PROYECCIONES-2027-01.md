# ¿Sirven las proyecciones y los gráficos?

1 de enero de 2027, con las jornadas 2 a 20 de la 2026-27. Todo se mide con lo
que la web publicó **antes** de cada jornada (`data/processed/predictions/`).
Cualquier regla nueva se ha probado jornada a jornada, solo con las anteriores.
Entre corchetes, el intervalo del 95 %: si cruza el cero, no está demostrado.

## Lo importante

1. **La web ayuda, sobre todo, a elegir entrenador.** Es la única decisión donde
   la ventaja es grande. En fichar es pequeña pero real; en capitán, probable pero
   sin demostrar.
2. **El error medio engaña.** La fórmula simple falla menos porque se queda corta
   a propósito, no porque elija mejor.
3. **El modelo de jugadores es casi igual de bueno que una cuenta de dos líneas.**
   Se queda, porque no pierde en nada, pero no merece más horas.
4. **El 100 % a quien no está en el parte compensa, con una excepción:** los
   canteranos que nunca han debutado. Salían entre los mejores chollos.
5. **La comprobación de la fórmula fallaba por un redondeo.** El baremo no ha
   cambiado.

## 1. Por qué la fórmula simple falla menos

El 38 % de los jugadores acaba la jornada con 0 puntos y unos pocos pasan de 30.
Con resultados así, para tener poco error *medio* conviene proyectar de menos. La
«media × probabilidad de jugar» lo hace: se queda 0,59 puntos corta por jugador.

De la J7 a la J20 la diferencia es de 0,10 puntos (4,39 la web, 4,29 la simple).
Casi toda sale de gente que no ficharía nadie:

| Proyección de la web | Casos | Error web | Error simple | Parte de la diferencia |
|---|---|---|---|---|
| Hasta 2 puntos | 1.598 | 1,19 | 0,92 | 0,09 de 0,10 |
| De 2 a 6 | 1.176 | 5,04 | 4,97 | 0,02 |
| Más de 6 | 1.992 | 6,57 | 6,59 | −0,01 |

A los 656 casos de quien nunca había jugado, la simple les da un 0 exacto porque no
tiene media. Eso solo ya explica casi toda la diferencia. Entre los que **sí jugaron**, la
web falla menos (6,01 frente a 6,07), y en los fallos grandes gana casi siempre
(error cuadrático de toda la temporada: −0,22 [−0,28, −0,16]).

## 2. Utilidad, decisión a decisión

La referencia es lo que haría cualquiera mirando la media de la temporada (con la
misma probabilidad de jugar).

| Decisión | Cómo se mide | Web | Referencia | Ventaja |
|---|---|---|---|---|
| **Entrenador** | Media de los cinco primeros | 11,1 | 7,5 | **+3,6 [+1,2, +6,0]** · 14 de 19 jornadas |
| **Capitán** | Media de los cinco primeros del mercado | 20,6 | 19,3 | +1,3 [−0,2, +2,6] · 12 de 19 |
| Capitán, dentro de una plantilla | 400 plantillas simuladas por jornada, J3–J20 | 18,1 | 17,9 | +0,2 [−0,1, +0,5] |
| **Fichar** | Puntos que saca el elegido a otro del mismo puesto y precio | 2,2 | 2,0 | +0,16 [+0,05, +0,29] · acierta el 60 % |
| Quién al banquillo | Plantillas simuladas | 89,0 | 88,8 | +0,19 [+0,04, +0,35] |
| **Vender** | Baja el precio de quien tiene < 15 % de subir | 81 % baja | 49 % de los que tienen > 35 % | Avisa bien |

Cómo leerlo:

- **Fichar:** acertar el 60 % parece poco, pero es lo que da este juego. Mirando
  solo el precio se acierta el 53 %. Lo que más ayuda no es el modelo, es no
  fichar por precio ni por los tres últimos partidos.
- **Capitán:** dentro de tu equipo suele salir el mismo con cualquier método.
- **Vender:** entre los de 6 créditos o más, quien tiene un 10 % o menos de subir
  (lesionados incluidos) pierde 0,28 créditos en tres jornadas, y el 86 % acaba más
  barato. Un crédito vale unos 1,2 puntos por jornada.
  Las caídas *fuertes* no se ven venir.
- **Entrenador:** la web exagera algo los extremos (cuando dice 14, salen 12,4).
  Está dentro del ruido y no cambia el orden: se vigila, no se toca.

### ¿El modelo de jugadores se gana su complejidad?

Por poco. Probé una cuenta mucho más simple, la media de cada uno acercada a lo
normal a su precio, entre quienes jugaron (J7–J20, 3.068 partidos):

| | Error medio | Error cuadrático | Orden |
|---|---|---|---|
| Modelo de la web | 5,996 | 7,600 | 0,423 |
| Media acercada al precio | 6,004 | 7,623 | 0,414 |
| Media a secas | 6,093 | 7,782 | 0,400 |
| Modelo + precio + media, recalculado cada jornada | 6,002 | 7,599 | 0,423 |

La diferencia entre las dos primeras no está demostrada. Donde el modelo sí marca
distancia es al empezar la temporada (J2–J6: 6,43 de error cuadrático frente a
7,10). **Decisión:** se queda como está. Cambiarlo movería todas las cifras sin
mejorar ninguna decisión. Tampoco vale la pena seguir afinándolo.

## 3. El 100 % a quien no está en el parte

Juega el 89 % en J19–J20 (438 casos), pero no todos son iguales (J8–J20):

| Quién | Casos | Juega |
|---|---|---|
| Jugó el último partido | 2.741 | 92 % (96 % si cuesta 8 o más) |
| Se perdió el último | 109 | 55 % |
| Se ha perdido dos | 32 | 31 % |
| Nunca ha debutado y lleva tres partidos o más en el mercado (J5–J20) | 169 | 5 % |

| Regla (J7–J20) | Error medio | Error cuadrático | Orden |
|---|---|---|---|
| La de ahora | 4,56 | 6,462 | 0,601 |
| **Descontar a quien nunca ha debutado** | 4,48 | 6,427 | 0,608 |
| Además, 92 % a todos los demás | 4,45 | 6,435 | 0,607 |
| Además, descontar ausencias recientes | 4,41 | 6,413 | 0,611 |

**Aplicado:** quien lleva tres o más partidos de su club en el mercado y nunca ha
debutado cuenta al 5 %. Hoy son cuatro: Vossenberg, Susic, Jerkic y Lonati.
Proyectaban 5 puntos a 4 créditos y tenían un 88 o un 89 sobre 100 en el índice de chollo.
Un fichaje recién llegado sigue contando entero, como pediste en diciembre.

**No aplicado:**
- El 92 % general: baja a casi todos lo mismo, así que no cambia ninguna decisión.
- Descontar ausencias recientes: mejora un poco (0,014), pero afecta a unos trece
  jugadores por jornada, es lo que quitaste en diciembre y la web ya los avisa y no
  los recomienda.

## 4. `formulaCheck.ok = false`

Falsa alarma. Había dos cosas:

- **Lo que fallaba:** la comparación de entrenadores. Una media de 3,25 el juego la
  enseña como 3,3, y Python la redondeaba a 3,2. Tras 20 jornadas les pasaba a siete
  a la vez. Ya se compara sin redondear antes.
- **Lo que iba a fallar pronto:** se exigía que el 85 % cuadrase al decimal, y esa
  cifra solo puede bajar. Cada falta técnica que el juego no recoge descuadra a un
  jugador para el resto de la temporada. Ahora se exige que el 90 % quede a 0,15
  puntos o menos; hoy es el 96 %.

No es aflojar por aflojar: simulé cambiar medio punto el valor de cada una de las
once acciones y en todos los casos salta (el 96 % cae al 75 % o menos).

## 5. Inventario de gráficos y cifras

«5 s» es si se entiende en cinco segundos sin leer la nota. Lo marcado con ✔ ya
está hecho; lo demás entra en la tarea de diseño indicada.

### Mercado
| Qué | Decisión | 5 s | Veredicto |
|---|---|---|---|
| Mejores chollos | Fichar | Sí | Se queda. Los seis primeros sacan +3,2 [+1,6, +4,6] a lo normal a su precio |
| Van a subir | Fichar | Sí | Se queda. Suben el 55 % frente al 36 % general, y además puntúan +3,3 |
| Rol al alza | Fichar | A medias | Se queda, +1,4 [+0,5, +2,4]. Falta decir mejor qué mide |
| Para capitán | Capitán | Sí | Se queda. El «techo» sobra: sale de la proyección y ordena igual |
| Entrenadores | Entrenador | Sí | Se queda y **sube de sitio**: es lo que mejor hace la web (tarea 6) |
| Los más regulares | Fichar | Sí | **Eliminada ✔.** +0,6 [−1,0, +2,2]: no demuestra nada |
| «regular 19 %» en cada fila del móvil | — | No | **Eliminada ✔** |
| «revalor. ▲ 0,1» en cada fila | Vender | No | Casi todos dicen 0,1. Cambiar por «probable que baje», solo a quien le toque (tarea 6) |
| Puntos por crédito e índice de chollo | Fichar | No | Son casi lo mismo. Dejar uno a la vista (tarea 6) |
| Nube precio-proyección | Fichar | Sí | Vista secundaria |

### Mi equipo
| Qué | Decisión | 5 s | Veredicto |
|---|---|---|---|
| Proyección real | Todas | No | Simplificar: «tu equipo apunta a 148 puntos» (tarea 7) |
| Gastado, Plantilla, Del mismo club | Fichar | A medias | Fusionar en una línea; avisar solo si algo no cumple |
| Frente al mejor | Fichar | Sí | Se queda, unido al plan de cambios |
| Horquilla de la jornada | Ninguna | No | Fuera de la primera vista: no cambia qué haces |
| De dónde salen los puntos | Capitán | A medias | Se queda, plegado |
| Lo que menos te renta | Vender | Sí | Fusionar con el plan de cambios |
| Fichajes que caben | Fichar | Sí | Fusionar con el plan de cambios |
| Plan de cambios | Fichar y vender | Sí | Se queda y pasa a ser lo principal |

### Ficha de jugador
| Qué | Decisión | 5 s | Veredicto |
|---|---|---|---|
| Globos de estadísticas | Fichar | Sí | Se quedan |
| Proyección, por crédito, próximo partido | Fichar | Sí | Se quedan, arriba |
| Suele hacer | Capitán | Sí | Se queda como descripción, no como consejo |
| ¿Sube o baja de precio? | Vender | A medias | Simplificar a la frase y la barra |
| Próximos partidos | Fichar | Sí | Se queda |
| Cómo sale su proyección | Confianza | No | Plegar |
| Partido a partido (barras y tabla) | Fichar | Sí | Barras a la vista, tabla plegada |
| Evolución del precio | Ninguna | Sí | Plegar: lo pasado no dice qué hará |
| De dónde salen sus puntos, en pista, mapa de tiro, eficiencia, rol | Ninguna directa | No | Siguen plegados |

### Equipos
| Qué | Decisión | 5 s | Veredicto |
|---|---|---|---|
| Próximo partido | Entrenador | Sí | Se queda y crece (tarea 9) |
| Plantilla | Fichar | A medias | Rehacer: quién importa, quién falta, quién es un chollo |
| Lo que concede | Fichar | Sí | Se queda, unido al calendario |
| Próximos cinco | Fichar | A medias | Fusionar con lo anterior |
| Cuatro factores, ataque y defensa | Entrenador | No | Fusionar en un perfil (tarea 9) |
| Por cuartos | Ninguna | Sí | **Eliminar:** el juego no puntúa por cuartos |
| Quintetos | Ninguna | No | **Eliminar:** muestra mínima. El más usado del Zvezda suma 39 minutos en 20 jornadas |

### Comparar y Acierto
| Qué | Decisión | 5 s | Veredicto |
|---|---|---|---|
| Tabla de comparación | Fichar | No | Se queda como «ver todos los datos» (tarea 8) |
| Las cuatro cifras de Acierto | Confianza | A medias | Se quedan |
| «¿De dónde viene la ventaja?» | Confianza | No | **Cambiada ✔** por «¿En qué decisiones ayuda?» |
| Error, orden, sesgo, once | Confianza | A medias | Se quedan. Las jornadas se pisaban en el móvil: **arreglado ✔** |
| Probabilidad de jugar | Confianza | Sí | Se queda. El texto decía que el tope era el 95 %, y ya no: **corregido ✔** |

**Un aviso para la tarea 8.** Pedías «techo» y «regularidad» como asaltos del
duelo. El techo sale directamente de la proyección, así que ganaría siempre el
mismo: no puede ser un asalto aparte. La regularidad describe el pasado pero casi
no predice. Propondré sustituirlos por minutos, rival y probabilidad de jugar.

## 6. Aportaciones nuevas, por valor y esfuerzo

1. **El entrenador de la jornada, en primer plano.** Valor alto, esfuerzo bajo. Es
   la ventaja mejor demostrada y hoy está en la tercera pestaña de Mercado. Tareas
   6, 7 y 9.
2. **«Véndelo antes de que baje».** Valor medio, esfuerzo bajo. Aviso en Mi equipo
   a quien tenga un 10 % o menos de subir, con lo que ha pasado con casos como el
   suyo. Tarea 7.
3. **Tu equipo frente al mejor posible.** Valor medio, esfuerzo medio. Los datos ya
   se calculan: falta contarlo como «puedes ganar 9 puntos con dos cambios». Tarea 7.
4. **Equivalentes más baratos.** Valor medio, esfuerzo bajo. En la ficha y al
   comparar: mismo puesto, proyección parecida, menos precio. Tareas 8 y 10.

**Descartado: capitán seguro frente a arriesgado.** Los irregulares hacen menos de 8
puntos más veces (34 % frente a 25 %) y pasan de 25 algo más (14 % frente a 10 %),
pero la diferencia de dispersión no está demostrada [−0,1, +2,2] y la media es la
misma. Como el capitán dobla, el mejor es siempre el que más proyecta.

## Qué se queda recalculándose solo

`efa backtest` mide desde ahora las cuatro decisiones en cada captura
(`pipeline/efa/decisions.py`) y la página Acierto las enseña. Como los datos los
genera el bot en `main`, **ese bloque y el descuento a los canteranos no se ven en
la *preview*: aparecerán con la primera captura después de publicar.**
