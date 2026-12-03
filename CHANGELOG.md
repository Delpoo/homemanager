# Changelog

## 0.16.0-beta.5 — beta

- **Clima en Ahora:** la plantilla toma exactamente la lectura que mide el aire de cada espacio. Antes podía tomar un ajuste del mismo aparato, por ejemplo la «temperatura mínima de confort» de un sensor (19 °C), en vez de la temperatura medida.
- **Si ya guardaste el panel Ahora** cuando traía ese error, «Volver a como venía» en Ajustes › Paneles lo arma de nuevo con las lecturas correctas.

## 0.16.0-beta.4 — beta

Lo que encontró la auditoría de la beta.3 en una casa real.

- **Clima en Ahora:** cada espacio toma la temperatura de su termómetro, aire, purificador o ventilador, nunca de una planta ni de un medidor. Se muestra con un decimal (o con la precisión que tenga en Home Assistant).
- **Purificador:** un símbolo vinculado a la lectura de un purificador (su PM2.5, por ejemplo) muestra el panel de purificador y lo maneja con su ventilador de Home Assistant.
- **Otras lecturas:** la pantalla de un aparato con panel vuelve a mostrar debajo las lecturas que no entran en el panel.
- **Home Assistant oscuro:** los botones de Paneles y Automatizaciones se ven bien también con el tema oscuro de Home Assistant (antes algunos quedaban blancos sobre blanco).
- **Escape:** cierra lo último que se abrió adentro (una lista, la lista de paneles, la hoja para agregar un bloque, el editor de un bloque, una automatización abierta o una pregunta) antes que la pantalla entera.

## 0.16.0-beta.3 — beta

Segunda etapa de la maqueta v23 en la app: Paneles, y lo que faltaba de la revisión de la v22. (La beta.2 no llegó a publicarse: su última verificación encontró el detalle de Escape que se corrige acá.)

- **Paneles:** Ahora y la pantalla de cada aparato están hechos de bloques, como en la maqueta: escena animada, valores, gráfica, control, interruptores, energía, alertas, prendido ahora, accesos, automatizaciones y temporizadores. Se editan en Ajustes › Paneles, con la vista previa en vivo: agregar, mover con las flechas, ocultar con el ojo, cambiar de tamaño y borrar.
  - El panel de un tipo de aparato (luz, ventilador, aire, cortina, purificador, planta) lo comparten todos los símbolos de ese tipo y sus datos apuntan a «este aparato»; un símbolo puede tener su propio panel.
  - Lo que trae cada panel es una plantilla que se puede cambiar entera. Los datos salen de Home Assistant; si un aparato no tiene un dato, el bloque lo dice en vez de inventarlo.
  - En Ahora, el lápiz abre Ajustes › Paneles en el panel Ahora.
  - La plantilla de Ahora trae Clima con un valor por espacio y Energía con el medidor principal (el que más consume). Se rehace sola si cambian los espacios, las escenas o el idioma, mientras no la hayas cambiado.
  - Los comandos que se mandan desde un panel pasan por HomeManager: el plano los muestra como «enviados» hasta que Home Assistant confirma.
  - Los aparatos sin panel propio (medidores, sensores, los que sólo corren acciones) conservan su pantalla de siempre.
- **Automatizaciones en Ahora:** cada una tiene ▶ para correrla (se ve cada paso y cómo terminó según Home Assistant) y su llave para pausarla o activarla. En su ajuste se eligen cuáles se ven.
- **Temporizadores en Ahora:** los que corren, con el tiempo que falta, los atajos que elijas y «Otro».
- **Prendido ahora y Alertas:** «Espacio» es un desplegable con buscador. Prendido ahora no muestra consumo.
- **Forma de un botón:** es un desplegable con el símbolo de cada forma, ya no dos filas de botones. Al cambiar de forma, el botón toma el lugar que esa forma necesita: la perilla queda redonda (2 × 2) y la barra y los escalones, anchos.
- **Guardar al salir:** la ventana tiene «Descartar» a la izquierda y «Seguir editando» y «Guardar» a la derecha; en el teléfono van uno debajo del otro, con «Guardar» arriba. Ya no pregunta si hay cambios cuando no los hay.
- **Listas desplegables:** Escape apretado apenas se abre una lista cierra sólo la lista, nunca la pantalla de atrás.
- **Volver atrás:** en Paneles, al volver de un bloque seguís en el mismo lugar de la lista, y Paneles recuerda qué panel estabas editando.
- **Página de un control:** muestra sólo sus botones, con Editar, Probar y Duplicar. Aprender botones y las señales sin usar están en Editar.
- **Probar y Respuestas:** la pestaña del historial de un botón se llama «Respuestas».
- **Duplicar:** hace una copia exacta, con los mismos emisores, y pregunta antes.

## 0.16.0-beta.1 — beta

Primera etapa de la maqueta v23 en la app: Automatizaciones. Esta vez la pantalla no se redibujó: se trajo el mismo código de la maqueta (la app ahora usa el mismo motor de pantallas, Preact), así que los botones, los desplegables con buscador y los pasos funcionan igual que ahí.

- **Cuando:** a una hora (con los días de la semana), con el sol, cuando cambia un estado o cuando un valor pasa un límite. Cualquiera de ellos la arranca.
- **Sólo si:** condiciones en grupos de «Todas», «Alguna» o «Ninguna» (y / o / ni), con grupos dentro de grupos. Cada condición tiene una luz que dice si se cumple ahora.
- **Hacer:** un botón de un control aprendido, una acción de un aparato, avisar a un teléfono o dejar una alerta en Ahora, esperar, y «si… / si no…».
- **Todo sale de tu Home Assistant:**
  - los aparatos y sensores con sus estados reales, agrupados por espacio;
  - la unidad se muestra sólo si Home Assistant la da;
  - cada aparato ofrece sólo lo que acepta (brillo, velocidad, posición, volumen, los modos y límites de temperatura de tu aire);
  - los teléfonos son los de la app de Home Assistant.
- **Probar ahora, Historial y `</>`:**
  - «Probar ahora» la corre en Home Assistant y dice cómo terminó según su propio registro;
  - «Historial» muestra sus últimas corridas;
  - `</>` muestra lo que queda guardado en Home Assistant.
- **Temporizadores, en la misma pantalla:** «en 30 minutos, apagar el aire». Se elige el aparato (o un control aprendido), qué hace y en cuánto; se ven los que corren con el tiempo que falta y se cancelan con la ✕. Corren dentro de Home Assistant: siguen aunque cierres la app y vuelven después de un reinicio (si se pasó la hora mientras estaba apagado, corre al volver, salvo que se haya pasado por más de 15 minutos).
- **Se guarda sola mientras la editás**, como en la maqueta. Las automatizaciones de la versión anterior no se traen (se reconfiguran).
- **Desplegables:** el valor de la derecha (una lectura o un estado) ya no se sale de la fila en el teléfono, y una lista se abre hacia arriba sólo si entra entera (si no, hacia abajo, donde se puede desplazar). Corregido también en la maqueta.

## 0.15.0-beta.3 — beta

Lo que quedaba después de instalar la beta.2 en la casa del propietario.

- **Avisar al teléfono:** cada alerta (en la ficha del símbolo y en Ajustes › Alertas) puede elegir un teléfono de la app de Home Assistant. Al guardar el plano, HomeManager deja una automatización de Home Assistant que manda el aviso, así llega con la app cerrada; si la alerta deja de avisar, la automatización se borra. Nunca envía comandos.
- **Energía:** el pico sale en kW («9,87 kW») y lo de hoy con un decimal («567,7 kWh»); el texto del máximo ya no queda encima del gráfico.
- **Tele, robot y cortina como la maqueta:** la tele muestra qué está viendo, su volumen, las entradas y cuánto estuvo prendida hoy (con su gráfico); su control tiene el volumen como una tecla doble con el número, silenciar y anterior · reproducir · siguiente. El robot muestra su estado y batería arriba, una tecla grande para limpiar o pausar, «A la base» y «Encontrar». La cortina tiene 0, 25, 50, 75 y 100 % debajo de sus teclas y su control dice la posición.
- **Nombres:** la succión y otras opciones de Home Assistant se ven como palabras («Standard», no «standard»).
- **Plano y espacios:** el aviso al crear áreas de Home Assistant entra en una línea.

## 0.15.0-beta.2 — beta

Auditoría completa contra la maqueta v18 con la cuenta del propietario: lo que todavía era de antes pasa al formato nuevo, y la app deja de trabarse.

- **Símbolos como la maqueta:** círculo blanco con ícono de línea fina; alrededor sólo lo que el aparato dice ahora: anillo que se llena, número dentro, luz de estado, relleno de la cortina, resplandor de la luz prendida y un texto corto debajo («Cerrada», «28,1°», «1,39 kW»). Cada tipo de aparato arranca con el aspecto de la maqueta. Un aparato que Home Assistant no alcanza muestra puntos alrededor y «Sin conexión».
- **Íconos nuevos en toda la app:** los mismos íconos de línea de la maqueta en la barra de arriba, paneles, Ajustes y Controles; Home Assistant dibuja sólo los que no tienen equivalente (marcas, por ejemplo).
- **Nada de lo viejo en el plano:** sin los puntos naranja de «falta vincular» fuera de la edición, sin las píldoras «— · —», sin los atajos fijados al lado del símbolo y sin agrupar símbolos en «2». Los botones al lado de un símbolo aparecen al tocarlo o al acercar su espacio.
- **Tocar y mantener:** tocar abre siempre su pantalla y mantener su control, como la maqueta; un control viejo cuyo aparato ya no existe no da error: abre la pantalla.
- **Datos en el símbolo (F2):** el módulo Indicadores es la lista de la maqueta: cada dato con su lectura, cómo se muestra (texto, globo, anillo, relleno, borde, luz o color del ícono), lugar, rango, grosor, colores por rango o por estado y «Probar un valor», con la vista previa del símbolo arriba.
- **Animaciones:** módulo nuevo en la ficha (al prender, mientras está prendido, color, al cambiar un valor y velocidad), con vista previa que se prende y se apaga; Ajustes › Apariencia las sigue apagando todas.
- **ⓘ Partes del símbolo:** arriba a la izquierda del plano; muestra el símbolo grande con un número en cada parte y qué es cada una.
- **Teléfono:** la casa entera muestra sólo los espacios con su nombre, clima y alertas; al tocar uno se acerca.
- **Control infrarrojo:** su página es igual a la de radio (Editar, Emisor y ajustes, Aprender un botón, Escucha con y Botones aprendidos con editar, enviar, historial y borrar).
- **Estado de la casa:** marca los símbolos con ajustes de versiones anteriores (valores viejos, atajos fijados, controles cuyo aparato ya no está) y los quita con un toque.
- **Velocidad:** el plano y el panel Ahora se redibujan sólo cuando cambia algo que muestran, como mucho unas tres veces por segundo; cada pantalla lee sólo su aparato. En una casa real pasó de trabarse un cuarto del tiempo a no trabarse.
- **Detalles:** temperaturas y potencias redondeadas («35,2°», «926 W»); la tarjeta Energía toma el medidor de toda la casa aunque esté en un espacio y dibuja su gráfico; el número de alertas ya no tapa el nombre del espacio; la flecha › de cada control abre su página; los títulos de grupo de Ajustes se ven.
- **Controles como la maqueta:** el estilo Normal es el grafito oscuro de la maqueta, con un color por función (prender en rojo, opciones en violeta, niveles en azul…); los símbolos del plano siguen el estilo general.
- **Pantallas por tipo:** aire (dial, modos, ventilador, oscilar, programas, gráfico), luz, cortina, tele, robot, ventilador, clima, puerta y fuga, y **Energía** (lo que usa ahora, hoy y el pico; un botón por circuito para graficarlo; hoy, 7 o 30 días; «Quién usa más»).
- **Control completo de Home Assistant:** cada aparato de Home Assistant (aire, luz, cortina, tele, robot, ventilador) tiene su control completo sin crear nada. Se edita en el editor de controles a pantalla completa, con los diseños Clásico, Moderno y Avanzado, y sus piezas van al plano. Reemplaza a los «botones de Home Assistant» de antes.
- **Ficha del símbolo:** «?» en cada módulo con su ayuda; Aspecto con el nombre de cada fila y el tamaño por espacio siempre a mano; Dispositivo como una tarjeta con su lápiz; Más opciones como módulo (ID, movilidad, posición y fuente de estado con Aplicar); gestos y animaciones con íconos compactos.
- **En el plano (hasta 4 piezas):** cada pieza con su vista previa y forma, orientación, tamaño S a XL, lugar (8 puntos alrededor del símbolo), qué muestra, cuándo se ve (siempre, al acercar o al tocar el símbolo), estilo, esquinas, relieve, colores, opacidad, si crece con el símbolo y si queda fija. Arriba, el símbolo con sus piezas alrededor.
- **Estilo y lienzo:** el estilo primero, después columnas, filas, separación, esquinas y colores; se fueron los temas y plantillas de la 0.13.

## 0.15.0-beta.1 — beta

La maqueta v18 aprobada, llevada a la app. Sin traspasos de lo viejo: lo que se sacó, se sacó, y lo nuevo se configura de nuevo.

- **Barra de arriba:** sólo la casa, el aviso ⚠ de alertas (naranja o rojo; lleva a las alertas de Ahora), la hora, el lápiz y ⚙. Sin barra de actividad, sin luna y sin pantalla completa.
- **Moverse por la casa:** ⌂ ‹ › arriba a la izquierda con el nombre del espacio y sus alertas; los nombres de los espacios en el plano (con el clima cuando su sensor no está a la vista); + y − y el botón de capas (Controles, Sensores, Energía, Infraestructura) abajo a la derecha. Sin la columna de espacios ni las flechas en los bordes.
- **Panel Ahora:** tarjetas de alertas, clima, energía (total, gráfico y quién consume más), lo que está prendido y accesos directos. Tocar una fila abre la pantalla de ese aparato.
- **Tocar y mantener:** tocar un símbolo abre su pantalla; mantenerlo apretado (o clic derecho) abre la pestaña «Control» con su control completo. Cada pantalla termina con la actividad de hoy, el diagnóstico plegado y «Abrir en Home Assistant».
- **Editar el plano:** franja fina «Editando el plano» con Deshacer, Rehacer, Descartar y Guardar; «Editar | Usar» para probar los controles sin salir; + abre «Agregar aparato» (los de Home Assistant por espacio, con buscador, o un dibujo sin vincular).
- **Ficha del símbolo:** tacho y ✕ arriba; «Aspecto» como módulo con el estilo propio del símbolo y el color en un botón; gestos como grupos de íconos; alertas dentro de la ficha (cómo se ven, simular, y cada alerta editable ahí); «Conexión» en el módulo Dispositivo. Se fueron «Panel avanzado» y los atajos viejos «Junto al símbolo».
- **Ajustes:** Plano y espacios (tarjeta del plano, espacios, imágenes con el ojo para elegir cuál se ve, Home Assistant), Panel Ahora con las mismas tarjetas, Apariencia en filas de íconos con Animaciones, Tamaño y vista inicial, Alertas (para toda la casa y por aparato) y Automatizaciones. Cinco estilos: sin «Futurista».
- **Controles:** la página de cada control de radio con Editar, Temporizadores, ¿Respondió?, Duplicar, Emisor y ajustes y En Home Assistant; «Aprender un botón» ahí mismo y los botones aprendidos con enviar, historial y borrar. Si el emisor está desconectado, el aviso lo dice.
- **Lo que se conserva de antes, aunque la maqueta no lo mostraba:** un símbolo cuya única función era su acción la ofrece en su pantalla («Ejecutar acción»); cada símbolo puede quedar fuera de las alertas para toda la casa (en su módulo de alertas y con «Símbolos que cubre» en Ajustes › Alertas); vuelve «Resaltar al detectar»; el nombre y el ícono de cada botón aprendido se cambian en «Emisor y ajustes»; en modo edición, tocar el nombre de un espacio abre sus ajustes.
- **Arreglos vistos al probar:** los nombres de los espacios quedan debajo de los símbolos y no les roban el toque; «Deshacer» funciona mientras la ficha está abierta; el interruptor de capas de Apariencia responde; la pestaña «Control» sigue los valores en vivo; las alertas viejas de un símbolo se abren desde su ficha; mover un símbolo ya no borra su vínculo con un panel viejo; «Aprender botones» sin receptor explica qué falta en vez de quedar gris.

## 0.14.0-beta.9 — beta

Dos detalles vistos en la cuenta del propietario después de instalar la beta.8.

- **«On the plan»:** cada pieza lleva el símbolo de su botón, uno que sale de su nombre o el de su tipo (nivel, gráfica, opciones…), y no la misma mano en todas.
- **Símbolo sin control:** en vez de una tarjeta «Full control · 0 pieces», dice «No control yet» con el botón «Create the control».

## 0.14.0-beta.8 — beta

Las cuatro diferencias con la maqueta que el propietario eligió (K a N, todas como la maqueta) y tres detalles vistos en su cuenta.

- **K · Paso 3 de la guía:** el botón que se está aprendiendo se ilumina en la vista previa (la opción exacta de una fila, o la flecha de un nivel) y la vista previa baja sola hasta él; el contador «3 / 22» queda fijo.
- **L · Lista del paso 3:** numerada y alineada a la izquierda.
- **M · Página «Controls»:** botón grande «Create a new control», «Emitters» con «Devices ›», «Learned remotes» en una tarjeta, cuatro recursos con su símbolo («Full-state air», «IR / RF library», «Timers and schedules», «Devices») y la fila «General style of the controls», que abre Ajustes › Apariencia. Ahí hay un estilo general nuevo: los controles sin estilo propio lo usan.
- **N · Ficha del símbolo › «Control»:** un solo módulo. «Sends via» (Home Assistant, IR o RF), «Learned remote», el control elegido con su vista previa, «Edit» (abre su editor) y «Open in Controls», «Add another control to this symbol» y «On the plan · N / 6» con un interruptor por pieza. Los botones y acciones de Home Assistant siguen, dentro de «Sends via › Home Assistant». El resumen cuenta todos los controles y las piezas en el plano.
- **Revisión final:** la página «Controls» usa las palabras de la maqueta («Create a new remote», «AC with full state», «Global style of the controls») y sus títulos van sin línea; en «On the plan», ⌄ abre los ajustes de la pieza en el plano y el lápiz la abre en el editor del control (como la maqueta); «Add another control» ocupa todo el ancho; el editor dice «General · Digital» cuando el control sigue el estilo general; la cortina pide «Open» antes que «Close»; las fechas y números de las gráficas salen en el idioma de la app y no en el del navegador; «Devices ›» y los colores de la ficha son más grandes para el dedo.
- **Detalles:** las piezas sin nombre dicen «Level» u «Options» en la ayuda; una fila de opciones sólo con texto pasa a dos renglones y letra más chica antes de cortar («Temperature Up»); una gráfica chica deja las fechas antes de cortarlas; las opciones del aire («Quiet», «Swing», «Off»…) están en inglés.

## 0.14.0-beta.7 — beta

Los diez errores de la tercera revisión de los controles y ocho mejoras chicas.

- **Nombres que no entran:** un botón ya no dice «Spe…» ni «Tim…». Si el nombre no entra al lado del símbolo, el símbolo va arriba; si tampoco, el botón muestra lo que lo distingue de los demás («1», «4H») o sólo el símbolo, con el nombre al pasar el mouse. Un botón sin símbolo usa dos renglones.
- **Botones redondos:** el nombre sólo se muestra si entra dentro del círculo; si no, queda el símbolo.
- **Textos:** «1 button» en singular y «Temperature · °C» en inglés en el aire de estado completo.
- **Guía:** el paso 4 arranca sin el aviso del último botón del paso 3.
- **«?» prendido:** se sigue viendo con el mouse encima.
- **Lista de controles:** las etiquetas RF e IR quedan en la misma columna; el lápiz de cada control de radio se ve siempre.
- **«Style and canvas»:** «From the theme» usa dos renglones en vez de cortarse.
- **Gráficas chicas:** las fechas no se parten; si no entran las dos, queda la más reciente.
- **Estilos:** en «Colourful» las barras de nivel son blancas y en «Glass» las letras tienen una sombra suave.
- **Editor en el teléfono:** la barra de arriba de la app tapaba ← y ✕; ahora el editor queda encima y las dos salidas se ven.
- **Teléfono:** una gráfica chica achica la línea antes de cortar su título, y la lista de botones de un control deja lugar para el nombre (sin la onda de la señal).
- **Segunda ronda de revisión:**
  - El lienzo del editor vuelve a acomodar los nombres cada vez que se redibuja: abrir un módulo dejaba «Winter / …» cortado.
  - La ayuda «?» lista todas las opciones («Auto, 1, 2, 3, 4, 5, Swing»), no repite botones en los grupos y dice «Up, down, left, right and OK» y «Numbers 0 to 9».
  - La cruz de la tele se llama «Up» y «Down» (decía «Top» y «Bottom», como los lugares del plano).
  - Una pieza que en 0.14.0-beta.4 quedó guardada como «Severity» se lee «Level».
  - En pantallas táctiles, las flechas de posición y tamaño, los colores y los botones de duplicar y quitar del editor son más grandes.
  - La onda de la señal se esconde también en la PC cuando le quita lugar al nombre del botón.
  - «Colour» en todos lados.
- **Mejoras chicas:** el lápiz de cada botón se ve siempre en la PC; el consumo ya no aparece dos veces en la luz y el ventilador Avanzados; «Auto, Low, Medium, High, Swing» con mayúscula; un botón sin símbolo propio toma uno de su nombre o queda sin símbolo (no la misma mano en todos); los desplegables («Tests and history», «Remote's settings», «Readings and more controls», «More options») tienen el estilo de los módulos; el editor se deja con ← o ✕ (sin el ✓ flotante); el teclado numérico es cuadrado con esquinas suaves; las barras se tocan en toda su altura y un toque entre dos barras elige la más cercana; la página de un control infrarrojo empieza con el control, como la de radio.

## 0.14.0-beta.6 — beta

Las diez diferencias con la maqueta v14 que el propietario eligió, y dos frases de la ayuda.

- **«?» arriba a la derecha:** la ayuda de un control completo está en su esquina, como en la maqueta; las vistas previas chicas no la muestran.
- **«Add a control» en el panel:** la lista con buscador, «All» y «Learned remotes» se abre dentro del panel del símbolo, debajo de sus controles, y no en una ventana en el medio.
- **Salir de la guía pregunta:** con botones ya aprendidos, la ✕ pregunta «Keep going», «Discard» (borra el control a medio hacer) o «Keep what was learned».
- **Lápiz en cada botón:** en Controles, los botones aprendidos y los que esperan con «!» tienen un lápiz que abre ese botón en el editor; uno que no está en el control se agrega como borrador.
- **«Bring from the library» siempre a la vista:** el paso 3 por infrarrojo tiene dos pestañas, «Learn with the remote» y «Bring from the library»; sin bibliotecas, lleva a agregar una y vuelve a la guía.
- **Modos sólo con símbolo:** en los diseños Moderno y Avanzado, los modos nuevos muestran los símbolos y el nombre aparece al pasar el mouse; el Clásico conserva las palabras del control físico.
- **Paso «Gestures»:** también en interruptores, modos, listas y atajos («Al mantener apretado»: nada u otro botón), además de botones y niveles.
- **«Design» dice cuál está en uso:** por ejemplo «Advanced», «Advanced · edited» o «Custom»; la tarjeta del diseño en uso dice «In use».
- **Elegir bibliotecas:** cada biblioteca de «My libraries» tiene un interruptor para reconocer con ella o no, y la línea «Recognise while learning» cuenta cuántas están prendidas.
- **Cuatro programas de ejemplo:** un aire de estado completo trae Dormir, Humedad, Ahorro y Rápido (en el idioma de Home Assistant), que se pueden cambiar o borrar; uno que ya existía sin programas los recibe una vez.
- **Ayuda «?»:** una lista de opciones sin nombres propios usa los de sus botones, y un atajo de un paso dice «sends one step».

## 0.14.0-beta.5 — beta

Arreglos de la revisión de calidad de los controles 0.14 (plan, maqueta v14 y capturas en inglés).

- **«More» y «Level» en inglés:** el último módulo de «Edit remote» y el menú «⋯» de Automatizaciones decían «Up»; el tipo de botón «Nivel» decía «Severity» en el catálogo, en los botones aprendidos y en la ayuda. Las palabras con dos sentidos ahora se traducen según dónde están.
- **Ayuda «?»:** los números van en la esquina de afuera de cada pieza, como en la maqueta, y ya no tapan el nombre; el «?» se ve con el color de la app y el cartel que lo nombra se va al alejar el mouse.
- **«Next» no se apaga:** en la guía por infrarrojo, pasar el mouse por «Next» ya no lo pone gris pálido.
- **Modos sin cortes:** si los nombres de los modos no entran (por ejemplo «Fan only»), el segmento muestra sólo los símbolos y el nombre aparece al pasar el mouse.
- **Guía por radio más limpia:** en el paso 3 queda el círculo «Tap to listen» y «Skip»; se fueron el selector de modo, la frase, el campo con el nombre y el «Start» aparte.
- **Salir del editor pregunta:** la ✕ y la tecla Esc de «Edit remote», como ←, preguntan antes de salir con cambios sin guardar.
- **Reconocer una señal no traba Home Assistant:** la comparación con las bibliotecas corre aparte y descarta enseguida las señales de otro largo.
- **Pestañas del catálogo:** «Levels» e «Info» entran enteras.
- **Valores y gráficas al editar:** la cuadrícula punteada ya no se ve a través de «Indoors», «Power use» y las gráficas.
- **«Use automatic layout»:** el botón de la pregunta dice lo que hace, en vez de «Back».

## 0.14.0-beta.4 — beta

Arreglos de la prueba de 0.14.0-beta.3 con la cuenta real, en inglés.

- **Plantillas en el idioma de la app:** los botones y piezas de la guía «Control nuevo» (por ejemplo «Speed +», «Timer», «Mode») se nombran en el idioma de Home Assistant. Un botón aprendido con el nombre en español se sigue reconociendo, y «Traer de la biblioteca» encuentra los mismos botones en cualquier idioma.
- **Catálogo traducido:** las pestañas Groups, Levels and lists y Special, y las entradas On / off, App button, Colors, Chart y Air control.
- **«Editar control» se llama así:** el panel que se abre desde un símbolo ya no dice «Diseñador de controles».
- **Volver al símbolo:** ← en «Editar control» abierto desde un símbolo vuelve a ese símbolo, en vez de ir al menú de Ajustes.
- **Guía sin empezar:** si la guía se cierra en los pasos 1 o 2, al volver a Controles aparece la lista; con botones ya aprendidos, sigue donde quedó.

## 0.14.0-beta.3 — beta

Resto de los controles nuevos (maqueta v14): editar con borrador, guía para crear un control, programas del aire, bibliotecas propias y rutinas.

- **Editar control:** el editor trabaja sobre un borrador. Nada se guarda hasta tocar Guardar; Deshacer y Descartar cambios vuelven atrás, y al salir con cambios pregunta si guardar, descartar o seguir editando. El botón dice «Editar», no «Diseñar».
- **Botón nuevo:** un solo catálogo en cinco pestañas (Botones, Grupos, Niveles y listas, Información y Especiales). Cada pieza se arma por pasos (qué botón es, forma y tamaño, aspecto, qué hace, gestos, qué muestra y en el plano); un paso con cambios sin aceptar queda marcado y se puede aceptar o descartar uno por uno o todos juntos.
- **Botones por aprender:** una plantilla puede dejar botones que todavía no se aprendieron. Quedan en el control con «!», no envían nada y se aprenden ahí mismo.
- **Control nuevo:** guía de cinco pasos: tipo de aparato (o sin plantilla), diseño de partida (Clásico, Moderno o Avanzado), aprender los botones de a uno con la vista previa llenándose (saltear, repetir o traer de la biblioteca), botones extra y nombre. El diseño se puede cambiar después sin perder lo aprendido.
- **Aire con estado completo:** la pantalla del aire y «Reenviar estado» como piezas del control; hasta 6 programas (por ejemplo «Noche») que dejan el aire como se guardó con un toque.
- **Mis bibliotecas:** un archivo de catálogo IR revisado se guarda como biblioteca propia (hasta 8). Al aprender un botón IR, si la señal se parece a uno de una biblioteca, se ofrece su nombre; en la guía, «Traer de la biblioteca» trae de una vez los botones que el diseño pide.
- **Rutinas:** los botones de Home Assistant del aparato del símbolo (por ejemplo las rutinas de un robot) aparecen en Especiales › Rutinas y se agregan como tarjetas grandes.
- **Controles del símbolo:** lista con cada control (radio o infrarrojo) y una ✕ para quitarlo; «Agregar un control» abre un selector con buscador y las pestañas Todos y Controles aprendidos.
- **Ayuda «?»** debajo del control: numera las piezas y dice qué hace cada una.
- **Arreglos:** un ícono que no existía en la pantalla de Controles; «Traer de la biblioteca» ya no se corta en el teléfono.

Los campos nuevos (`wanted` del lienzo, piezas `screen` y `programs`, programas del aire) son opcionales y se validan en la tarjeta, la integración y el esquema. Se agrega el almacén `homemanager.ir_libraries`. Un control guardado con 0.14.0-beta.2 se ve y funciona igual. Antes de actualizar, conservar una copia completa de Home Assistant.

## 0.14.0-beta.2 — beta

Arreglo de la primera prueba con controles reales.

- **Formas de nivel:** barras, termostato y ventana se ofrecen sólo a las piezas que tienen niveles (nombres, números o un botón por nivel). Una pieza que sólo sube y baja ya no queda vacía; si tenía guardada una de esas formas, se dibuja como antes.
- **Barras en una pieza alta:** se apilan de abajo hacia arriba, como un medidor, en vez de quedar en fila sin lugar.

## 0.14.0-beta.1 — beta

Primera parte de los controles nuevos (maqueta v14) y un filtro para el ruido de fondo de los receptores RF.

- **Forma de cada pieza:** la pieza conserva lo que hace y cambia cómo se dibuja: termostato con dial, barras de nivel, modos en segmentos con indicador, ventana (persiana enrollable, veneciana, vertical, dos cortinas o una cortina, con el lado donde se junta), interruptor, luz, botón redondo, cuadrado o píldora, número grande y medidor. El teclado numérico, la reproducción, los colores y la cruceta pueden quedar detrás de un botón («123» o «⋯»). Cada forma envía los mismos botones que la pieza original.
- **Seis estilos de botones:** Normal, Digital, Retro, Colorido, Cristal y Futurista, para todo el control (con color de acento) o para una pieza. Los temas y plantillas de 0.13 siguen disponibles; sin estilo elegido, el control se ve igual que antes.
- **Movimiento del símbolo:** gira, gira lento, titila, flota, late o se mece, mientras la pieza está activa o siempre. En Modos, cada opción tiene su color y su movimiento. Con «reducir movimiento» del sistema, todo queda quieto.
- **RF:** una trama que no se decodifica cuenta como ruido de fondo si más de la mitad de sus pulsos duran menos de 150 µs o si al menos uno de cada ocho dura menos de 100 µs. Se informa cada 5 s como máximo, no genera muestra ni gráfico y la pantalla de aprender muestra un único símbolo quieto. Una señal real que no se reconoce queda fija mientras dura el aviso.

Los campos nuevos (`form`, `style`, `accent`, `symAnim`, `symWhen`, `win`, `winSide` y `options[].color`/`.anim`) son opcionales y se validan en la tarjeta, la integración y el esquema. Un control guardado con 0.13 se ve y funciona igual. Antes de actualizar, conservar una copia completa de Home Assistant.

## 0.13.0-beta.3 — beta

Tercera parte del plan 0.13: Alertas, Mantenimiento y ayuda, Avanzado repartido, Automatizaciones, plano en metros y controles de estado absoluto.

- **Alertas** (antes Reglas): se arman como una frase (lectura, condición, límite y duración), con cómo se ven, dónde y una vista previa con el valor actual. Guía de cinco pasos; las incluidas aparte.
- **Automatizaciones:** Cuando → Hacer → Comprobar → Si falla. Se guardan como automatizaciones de Home Assistant. Comprobar mira el consumo de cada aparato y reenvía hasta N veces, nunca sin datos del medidor; si falla, alerta en el símbolo y en Ahora. La ★ las pone como botón arriba de Ahora.
- **Plano en metros:** una regla mide una pared conocida; desde ahí se ven metros al dibujar y m² por espacio.
- **Mantenimiento y ayuda:** Estado de la casa con filtros y arreglos con un toque; Datos y copias; Ayuda con buscador, temas y estados.
- **Avanzado repartido:** las acciones se editan desde el Control de cada símbolo, las que nadie usa aparecen en Estado de la casa y un panel avanzado pasa al diseñador. Los datos guardados siguen valiendo.
- **Controles:** controles de estado absoluto (Mitsubishi Electric 144 bits) con modos, lamas, SMART SET, POWERFUL COOL, temporizador del mando y horarios de HomeManager; biblioteca IR local (Flipper-IRDB, SmartIR, IRremoteESP8266) con procedencia; gráficas de Recorder de 1 h a 30 días; guardar una captura mientras se prueba.
- **Arreglos:** valores redondeados como se leen; los botones de un equipo se llaman por lo que hacen; menús y textos en inglés revisados.

Los campos nuevos (`pinnedAutomations`, `planWidthMetres`, gráficas y procedencia) son opcionales y se validan en la tarjeta, la integración y el esquema. Se agrega el almacén `homemanager.absolute_remotes`; para volver a una versión anterior después de usarlo, restaurar la copia completa. Antes de actualizar, conservar una copia completa de Home Assistant y una exportación del hogar. Las pruebas físicas RF/IR con los equipos siguen pendientes; enviar una señal no confirma el estado físico.

## 0.13.0-beta.2 — beta

Segunda parte del plan 0.13, con los arreglos de la prueba del propietario en Home Assistant.

- **Configuración:** menú cuaderno con acceso a cada sección; abrir Controles mientras se edita cierra Configuración.
- **Plano y espacios:** formas con puntos, unir, restar, intersecar y cortar; mover, escalar, girar y voltear, con deshacer y cancelar. Se siguen leyendo las formas y rectángulos anteriores. Seleccionar un nombre o una fila conserva el foco para mover con las flechas y soltar con Escape.
- **Diseñador de controles:** apariencia, niveles, modos, teclas de marca y bloques de dirección, números, reproducción y colores. Duplicar controles RF e IR conserva señales y diseño, con destino configurable. Los campos esperan a que termine cada guardado para no descartar una edición rápida.
- **Piezas junto al símbolo:** colocar hasta seis piezas del control en el plano, moverlas, cambiar tamaño y apariencia, fijarlas y accionarlas fuera del modo edición.
- **Equipos:** RF e IR de una misma placa se muestran juntos. Se mantienen el aprendizaje, la prueba y los destinos explícitos.
- **Arreglos:** guardar la ficha y colocar piezas funciona con los formularios de Home Assistant; las piezas nuevas conservan sus proporciones; los niveles cíclicos envían en la dirección de la tecla pulsada y las piezas siguen las lecturas que cambian sólo de atributo.

Los campos nuevos son opcionales. Se conservan las funciones, acciones y datos anteriores; enviar RF/IR no confirma el estado físico. El paquete incluye el nuevo validador del diseñador. Antes de actualizar, conservar una copia completa de Home Assistant y una exportación del hogar. Las pruebas físicas RF/IR y en teléfono/tablet reales siguen pendientes.

## 0.13.0-beta.1 — beta

Plan 0.13: rediseño con maqueta aprobada por el propietario. Versión de prueba: falta su validación.

- **Menús y Configuración:** ☰ con todas las secciones; Configuración y los editores abren en un panel al costado del plano (nunca pantalla completa), con íconos y ayudas al pasar el mouse que se pueden apagar. Arriba, ☀/🌙 y el selector de casa.
- **Controles RF e IR (incluye #107):** panel al costado con RF e IR juntos; aprender con anillo de escucha (RF e IR por ESPHome IR Proxy); paso Probar con 👍/👎 y ajustes; comprobaciones con la ficha técnica; diseñador libre con grilla a medida, perilla, preset, gráfico, botones de marca, colores y forma.
- **Ficha del símbolo:** ícono, nombre y espacio arriba; interruptor Infraestructura; tamaño y opacidad en %; formas con dibujos; paletas de colores y Mi paleta; módulos como tarjetas.
- **Indicadores:** anillo, borde, color del ícono, LED y número a partir de cualquier lectura, con colores por rango o estado y vista previa.
- **Plano y espacios:** herramientas en íconos (dibujar, agregar parte, dividir, unir, borrar) y un solo lugar para plano, espacios, imágenes y áreas de Home Assistant.
- **Ahora:** bloques como tarjetas con su contenido en vivo y galería. **Tamaño y vista** sin textos.
- **Arreglos:** importar reconoce el archivo por su contenido; tocar otro símbolo cambia la ficha; barras de desplazamiento finas; campos con mejor contraste; dos filtros (Dispositivos e Infraestructura) y marca de vínculo que no tapa el ícono.

Los datos anteriores se conservan: los campos nuevos (diseño libre e indicadores) son opcionales y se validan igual en la integración, la tarjeta y el esquema. Pendiente en esta beta: Alertas, Automatizaciones, Mantenimiento y Avanzado con el nuevo diseño; IR sin prueba física de extremo a extremo; base de controles IR. Antes de actualizar, guardar una copia completa de Home Assistant ([procedimiento](docs/release-beta2.md)).

## 0.12.0-beta.1 — beta

Plan 0.12 (#99): las observaciones del propietario y las auditorías del 2026-11-04, en seis lotes.

- **Más claro y seguro al editar:** Cancelar al crear un dispositivo, copia de recuperación si se cierra la página, modo edición en ámbar con cuadrícula y mantener pulsado en el teléfono, y aviso cuando queda poco espacio al guardar.
- **Configuración ⚙:** secciones agrupadas que dicen para qué sirven, Estado de la casa con lo que no funciona, Almacenamiento con limpieza de imágenes e historial, reglas base en una fila por tipo, Ahora editable, alternativas del plano rediseñadas, y ayuda con índice y glosario.
- **Símbolos:** ficha con base y módulos, todas las lecturas que quieras, formato de valores (decimales, colores, rangos), tamaño, transparencia y forma, tamaño según el zoom y vista inicial ⌂, y marca de vinculado.
- **Controles:** atajos a los programas del robot y escenas, gestos que abren apps, páginas o eligen entre varias, y diseñador con piezas visibles. Pantalla completa ⛶ reemplaza al modo pared.
- **Espacios:** el resaltado sigue sólo el contorno exterior y «Fusionar formas de este espacio» en Editar zonas.

Se conservan los datos y controles anteriores. «Panel nativo» ahora se llama «Panel avanzado». Enviar RF no confirma el estado físico. Sin probar: teléfono y tablet reales, apps reales desde un gesto, y actualizar y volver atrás en una casa real. Antes de actualizar, guardar una copia completa de Home Assistant ([procedimiento](docs/release-beta2.md)).

## 0.11.0-beta.2 — beta

Rediseño completo E01–E13. Conserva beta.1 y agrega módulos independientes, gestos configurables, Reglas editables, iconos y color compartidos; diseñador común RF/HA y aprendizaje guiado; alternativas claras/oscuras del plano; Ahora editable y navegación de PC/modo pared.

Los controles, acciones y datos anteriores se conservan. Enviar RF no confirma el estado físico. Las reglas funcionan durante la sesión; las imágenes de alternativas no siguen archivos externos y no se purgan al quitar una alternativa. Para trasladar imágenes se utiliza la copia con imágenes.

Antes de actualizar o volver atrás: [procedimiento de prueba y recuperación](docs/release-beta2.md). Auditoría independiente, ensayo completo de actualización/restauración y pruebas físicas pendientes. Esta candidata no acredita aprobación funcional ni publicación.

Versionado [SemVer](https://semver.org/lang/es/). La versión vive en `package.json` y se replica en `custom_components/homemanager/manifest.json`; `tests/versioning.test.mjs` falla si divergen o si esta lista no empieza por la versión actual. Las releases las publica sólo el propietario (ver [docs/versioning.md](docs/versioning.md)).

## 0.11.0-beta.1 — beta

Versión de prueba del rediseño E01 a E04. Incluye también las mejoras que se incorporaron desde 0.10.0-beta.1 y todavía no se habían publicado. Falta la validación del propietario y el recorrido independiente en vivo.

- **Más plano a la vista:** en la computadora, las fichas se abren al costado; en el teléfono, en una hoja ampliable. Se puede probar una edición antes de guardarla y deshacer el cambio (E01).
- **Pantallas más claras:** Ajustes, Vincular, espacios, zonas, ayuda, actividad, Almacenamiento y RF tienen una vuelta clara y conservan lo escrito. Las confirmaciones quedan para preguntas de sí o no; las herramientas de zonas caben en el teléfono (E02).
- **Capas y alertas:** los cuatro símbolos de capas se pueden minimizar u ocultar y recuerdan la elección. El contador de alertas sigue visible aunque esté en cero; los textos y nombres son más claros (E03).
- **Dispositivos:** controles y lecturas ordenados, resumen de consumo cuando hay datos, seis canales de energía y detalles que se pueden desplegar. Dirección vuelve a decir **Normal/Inversa** y modos como **Noche** aparecen traducidos sin cambiar lo que se envía al equipo (E04).
- **Actividad más útil:** las lecturas continuas de los medidores ya no llenan el historial. La barra y el plano se ajustan a la altura disponible, también al editar o abrir la barra lateral de Home Assistant (#41).
- **Importar una copia antigua:** antes de reemplazar el hogar con un JSON, se avisa qué vínculos, avisos u opciones se perderían y se pide exportar una copia actual (#46).
- **Plano vinculado:** el dibujo puede actualizarse desde un archivo en Home Assistant. Los cambios sencillos ofrecen Deshacer; los que requieren decisiones se revisan antes de aplicarlos (#47).
- **Conectar mi casa:** permite vincular espacios con áreas de Home Assistant y elegir qué dispositivos agregar al plano. Crear áreas requiere una acción explícita; no se cambian de área los dispositivos existentes (#50).
- **Limpieza:** se quitaron textos y partes que ya no se usaban y se aclaró que lo único que se importa de afuera es el dibujo (#53).

Esta beta no instala cambios por sí sola ni acredita pruebas con equipos reales. Antes de actualizar, guardá una copia de seguridad completa de Home Assistant para poder volver a la versión anterior.

## 0.10.0-beta.1 — beta

Primera parte de la etapa 0.10 de [docs/roadmap.md](docs/roadmap.md), *Una sola casa*: **el SVG es sólo una imagen de fondo y las zonas son de la app**.

- **Editor de zonas** (*Ajustes del plano → Editar zonas*, el `+` de la barra o *Editar forma en el plano*): el dibujo de fondo y todas las zonas encima. *Nueva zona*, *Agregar rectángulo*, *Quitar rectángulo*, mover y cambiar de tamaño, renombrar, *Fusionar con…* y *Eliminar zona*. Los bordes se enganchan con los cercanos.
- **Aplicar** es un solo paso de deshacer y antes muestra qué dispositivos cambian de espacio, para destildar los que deban quedarse. **Cancelar** deja el plano como estaba.
- **Una zona puede tener forma de L:** se arma con varios rectángulos fusionados y se ve como una sola, sin costura. Un punto en el hueco de la L no le pertenece. Al importar un SVG, cada zona se convierte en rectángulos. Campo opcional `rooms[].rects`; un plano anterior sigue igual.
- **Diagnóstico** en *Ajustes del plano*: qué plano y qué datos hay guardados, cada problema con su arreglo, y un botón para aplicar los arreglos seguros.
- **Corregido:** mover un icono ya no impide guardar. Las posiciones se guardan en una grilla fina, sin decimales infinitos.
- **Corregido:** la barra ya no muestra, en el uso diario, un espacio sin forma y sin dispositivos. En modo edición siguen todos, para poder arreglarlos.
- *Nuevo espacio* y *Editar forma en el plano* abren ahora el editor de zonas, que reemplaza al rectángulo suelto anterior.

## 0.9.0-beta.5 — beta

Quinta parte de la etapa 0.9 de [docs/roadmap.md](docs/roadmap.md): **avisos por categoría** (D21).

- **Avisar si**, en la ficha de un Medidor o una Planta: hasta 4 condiciones (menos de, más de, durante cuánto tiempo) con su nivel, *alerta* o *aviso*. En una Planta se sugieren, apagadas, las habituales (humedad del suelo, luz, temperatura).
- **Alerta:** elegí si cuenta como alerta o como aviso. Un sensor de agua, humo o gas alerta siempre, sea cual sea su categoría.
- **Presencia y aperturas:** *Resaltar al detectar*, sin contar como alerta.
- El plano, la barra de espacios, el aviso de arriba y *Ahora* muestran rojo o ámbar según el nivel. Si Home Assistant se desconecta, los avisos se ocultan sin darse por resueltos.
- En Controles RF, cancelar una confirmación devuelve el foco donde estaba, y los grupos de opciones usan todo el ancho.
- Campos opcionales `display.alerts` y `display.highlight`. Un plano anterior sigue igual.

## 0.9.0-beta.4 — beta

Cuarta parte de la etapa 0.9 de [docs/roadmap.md](docs/roadmap.md): **el mismo diseño en RF y Ajustes, y espacios creados en la app**.

- **Controles RF, Equipos ESPHome, la confirmación y *Nuevo hogar*** con el diseño de la maqueta, en claro y oscuro. El comportamiento, los envíos y el YAML para pegar no cambian; *enviado* y *en el aire* siguen sin confirmar la reacción del equipo. En el móvil, los botones del control ya no cortan sus nombres.
- **Ajustes del plano como página:** secciones al costado (arriba en el móvil), los problemas siempre arriba, el plano con su miniatura y los espacios en una lista que muestra dónde está cada uno, se toca para editarlo y se ordena arrastrando o con las flechas del teclado.
- **Nuevo espacio:** en modo edición, el `+` de la barra de espacios (o *Nuevo espacio* en Ajustes) dibuja un rectángulo sobre el plano; se ajusta y se crea con su nombre. Un plano con dibujo pero sin zonas lo ofrece al entrar en edición.
- **Importar un SVG** que trae otra zona para un espacio dibujado a mano ofrece usarla, desmarcado por defecto.
- La ventana de cada espacio, con el diseño nuevo.

## 0.9.0-beta.3 — beta

Tercera parte de la etapa 0.9 de [docs/roadmap.md](docs/roadmap.md): **editor de espacios** (D22).

- En modo edición, tocar un espacio en la barra abre su ventana con:
  - **Encuadre al 100 %**: Ajustado, Normal o Amplio, para la vista por espacio;
  - **Saltear al navegar**: un espacio de paso, como un pasillo, no recibe flechas ni deslizamientos;
  - **Flechas desde este espacio**: un interruptor por destino, para quitar las que sobran;
  - **Editar forma en el plano**: un rectángulo con ocho tiradores, que también se mueve con el teclado; *Aplicar forma* o *Cancelar*, y se deshace con *Deshacer*;
  - **Volver a la zona del SVG**, para un espacio dibujado a mano.
- La vista por espacio respeta el encuadre, los espacios salteados y las flechas ocultas.
- Campos opcionales `rooms[].frame` y `rooms[].nav`. Un plano anterior sigue igual.

## 0.9.0-beta.2 — beta

Segunda parte de la etapa 0.9 de [docs/roadmap.md](docs/roadmap.md): **espacios propios y vista por espacio** (D22).

- **Vista por espacio:** un botón junto al zoom encuadra al 100 % el espacio que está en el centro. Fuera de su borde, unas flechas sin fondo apuntan al centro de cada espacio al que se puede ir, con su ángulo real, y son más chicas y tenues cuanto más lejos está. *Casa* vuelve al plano completo.
- **Tocar** una flecha no hace nada; **mantenerla** muestra el nombre; **tirar de ella hacia atrás** viaja, con una transición y sin recargar. Un **deslizamiento** rápido del plano trae el espacio del otro lado, o rebota si no hay ninguno. Enter y las flechas del teclado también viajan.
- *Flechas* y *Deslizar* se activan por separado y quedan recordados en el navegador.
- **Cada espacio puede tener su forma propia** (`rooms[].shape`). Al importar un plano, cada zona del SVG se guarda como forma de su espacio: un plano posterior sin esa zona ya no deja espacios huérfanos. Mientras la zona existe, se sigue usando su contorno exacto.
- Renombrar un espacio ya no borra su forma.

## 0.9.0-beta.1 — beta

Primera parte de la etapa 0.9 de [docs/roadmap.md](docs/roadmap.md): **categorías** (D21).

- **Categoría de cada dispositivo**, elegible arriba de la ficha: Interruptor, Equipo, Control remoto, Medidor, Planta, Alerta, Presencia o Infraestructura. Arranca con la que sugiere la app, y al vincular otro dispositivo propone la suya, salvo que ya hayas elegido una.
- La categoría decide cómo se ve el símbolo y qué hace tocarlo, y **la ficha muestra sólo lo suyo**: un medidor o una planta eligen qué muestra el símbolo (icono, valor o los dos) y no tienen editor de botones; Interruptor, Equipo y Control remoto conservan sus controles y el control RF.
- Lo que una categoría oculta no se borra.
- Desaparece el campo técnico *Tipo de dispositivo*.
- Campo opcional `display.category`. Un plano de 0.8 sigue igual.

## 0.8.0-beta.2 — beta

Segunda parte de la etapa 0.8 de [docs/roadmap.md](docs/roadmap.md): la pantalla de cada dispositivo y la columna *Ahora*.

- **Pantalla del dispositivo:** tocar un sensor, un medidor, un equipo o infraestructura abre su pantalla, con hasta 3 valores destacados, todas sus lecturas útiles agrupadas, sus controles, actividad y diagnóstico plegados. En escritorio ocupa la columna derecha; en el móvil, una hoja que se desliza.
- Un medidor de 6 canales se ve como una tabla: *Ahora* y *Hoy* por canal.
- Un aire muestra la temperatura objetivo, sus modos y el encendido. Si Home Assistant sólo **supone** su estado (aires IR o RF), la pantalla dice *Estado estimado* y no marca ningún modo como actual.
- **Ahora:** alertas, clima por espacio, equipos activos con apagado rápido y energía; sólo aparecen las secciones con datos, y se filtra por el espacio elegido.
- **⋮ → Apariencia:** Automático (sigue a Home Assistant), Claro u Oscuro. La elección queda en este navegador.
- *Abrir en Home Assistant* sólo para administradores.

## 0.8.0-beta.1 — beta

Primera parte de la etapa 0.8 de [docs/roadmap.md](docs/roadmap.md): dispositivos primero, con nombres de persona.

- **Vincular un dispositivo** en dos pasos: primero el dispositivo de Home Assistant, agrupado por espacio, con búsqueda por nombre, espacio, fabricante y modelo, y las pestañas *Todos* y *Sin ubicar*; después la lectura principal, ya sugerida, y hasta 3 lecturas adicionales con su valor actual. Un medidor de 6 canales aparece como una sola fila.
- **Nombres de persona:** el nombre que le diste al dispositivo, y lecturas sin repetirlo (*Canal 1 · Potencia*). Nunca un `entity_id` ni guiones bajos, salvo en *Buscar cualquier entidad*.
- No se ofrecen las entidades de diagnóstico, configuración, ocultas ni desactivadas.
- Un medidor muestra en el plano su lectura principal y la primera adicional (*23,4° · 52 %*).
- Campos opcionales `bindings.deviceId` y `bindings.readings`. Un plano de 0.7 sigue igual, y su ficha ofrece vincular el dispositivo de su entidad.
- El selector de iconos muestra *Cambiar icono* en lugar del nombre técnico.

## 0.7.0-beta.1 — beta

Etapa 0.7 de [docs/roadmap.md](docs/roadmap.md): base visual, tipos de símbolo y respuesta a cada toque (D20).

- **Aspecto propio:** paleta clara y oscura de HomeManager (salvia, marfil y grafito) y logo; el azul de Home Assistant ya no aparece dentro del plano.
- **Barra superior:** logo, nombre del hogar, barra de actividad, alertas, reloj y menú ⋮. La administración (editar, ajustes, hogares, almacenamiento, controles RF) pasa al menú y sólo la ven los administradores.
- **Riel de espacios** con iconos: a la izquierda en pantallas anchas y abajo en el móvil, con un contador rojo de alertas y un punto si algo está encendido. Elegir un espacio oscurece el resto del plano y dibuja su contorno real.
- **Símbolos por tipo** (actuador, equipo, sensor, medidor, mando, infraestructura): los medidores muestran su valor (*23,4°*, *1,79 kW*); un anillo indica lo encendido; la marca de salud aparece sólo si hay un problema. Campos opcionales `rooms[].icon`, `display.archetype` y `display.show`.
- **Alertas:** fuga, humo, gas, CO y problema; batería baja y equipos no disponibles hace más de 10 minutos. Se ven en el símbolo, en su espacio y en la barra; tocar la alerta encuadra el equipo.
- **Actividad:** cada comando ocupa una línea que pasa de *Enviado* a *en el aire* y a *confirmado* sólo con una medición independiente, o a *No se pudo enviar*. Historial de los últimos 50.
- **Capas** con icono y nombre; *Infraestructura* empieza apagada.
- **Importar un plano** muestra *Revisar cambios* antes de aplicar: dispositivos que cambian de espacio, espacios sin zona (fusionar, conservar o quitar), zonas nuevas, ambiguos y fuera de zona. *Revisar espacios con el plano* repara el plano guardado, y Ajustes avisa si hay espacios sin zona. Todo se deshace en un paso y se guarda con *Guardar*.
- **Espacios desde el riel** en modo edición: renombrar, icono, fusionar en otro y quitar. Un dispositivo fijo bloquea su posición, pero su espacio se puede cambiar desde la ficha.

## 0.6.0-beta.1 — beta, sin publicar

Los símbolos del plano se usan por cómo se tocan, no por formularios (D18).

- **Controles del dispositivo** (contrato V2, campos opcionales `controls`, `tap`, `display.size` y `display.pinned`): cada dispositivo tiene controles elegidos por cómo se usan, no por lo que controlan: **pulsador**, **ciclo** (2 a 4 acciones, cada toque envía la siguiente y el símbolo muestra el icono de la última), **deslizador** (el valor de una entidad, o de 2 a 12 pasos), **subir / bajar** y **selector**. Lo que hace cada paso es una acción del plano.
- **Tocar** ejecuta el control elegido (o abre el panel); **mantener pulsado**, el clic secundario o Mayús+Intro abren siempre el panel, con todos los controles. Desaparecen los 4 accesos al mantener pulsado y el círculo **⋯**. Un plano de 0.5 sigue funcionando igual: su acción principal es el toque y sus accesos aparecen como controles del panel.
- **En el plano:** hasta 3 controles fijados junto al símbolo (por ejemplo un pulsador y un deslizador vertical) y tamaño chico, mediano o grande. Cada envío lo dice junto al símbolo: *Enviado: Apagar*.
- **Ficha del dispositivo:** guardar, eliminar, mover y restablecer valores sugeridos con iconos; guardar cierra la ficha. Un dispositivo nuevo empieza con controles sugeridos y visibles (encender / apagar como ciclo) que se pueden cambiar. Selector de iconos con búsqueda y sugerencias; el de entidades muestra sugerencias sin escribir nada y se desplaza. La ayuda **ⓘ** va junto a su campo. *Medido* se explica en su ayuda, sin casilla de verificación.
- **Eco RF** ([docs/rf-manager.md](docs/rf-manager.md)): alrededor de cada envío, los receptores con el paquete (el propio Athom incluido) escuchan un momento; si oyen el mismo código, el símbolo dice *en el aire ✓*. Es evidencia de emisión, no de que el equipo lo recibió. Sin cambios de firmware.
- Arreglos: tras mantener pulsado, el toque siguiente ya no se pierde; el panel abierto al mantener pulsado con ratón ya no se cierra al soltar.
- El diseñador RF nombra sus elementos con el mismo vocabulario (pulsador, subir / bajar, deslizador por pasos, selector).

## 0.5.0-beta.1 — beta, sin publicar

Plan 0.5: el plano y los controles RF se usan como una app, sin formularios técnicos a la vista.

- **Editor del plano centrado en el mapa** (parte A): botón **+** flotante, ficha emergente del dispositivo (nombre, icono, entidad, espacio), *Más opciones* para lo técnico, **Ajustes del plano** aparte, ayuda **?** en los campos no obvios, eliminar con ventana de confirmación y *Nuevo hogar* con **Cancelar**. Al vincular una entidad se crea la acción principal.
- **Controles RF libres** (D17, [docs/rf-manager.md](docs/rf-manager.md)): un control es nombre e icono; los botones se aprenden en cualquier orden, con estado en vivo y aviso de señal no reconocida. Se confirma con 3 tramas iguales en una pulsación o dos pulsaciones a más de 0,3 s. Las pruebas cambian una cosa por vez y dicen qué cambió; el pulso se muestra como medido.
- **Partes y roles:** el ventilador y la luz de Home Assistant se arman con roles por parte; el *Apagar* de la luz ya no cae en el ventilador.
- **Diseñador del control:** botones, interruptores, −/+, selectores por pasos y de modos en una cuadrícula, para mover, redimensionar, editar y quitar.
- **Equipos RF:** todos los dispositivos ESPHome, el YAML exacto con **Copiar**, enlace a ESPHome Builder, receptor por defecto y prueba de recepción.
- **Accesos rápidos y control en el panel** (contrato V2, campos opcionales `quickActions` y `remoteId`): mantener pulsado un icono muestra hasta 4 accesos; el panel del dispositivo dibuja su control RF.
- La biblioteca RF pasa a la versión 2 con migración automática que conserva las entidades de 0.4. Cerrar la página durante una captura ya no produce un error en Home Assistant.

## 0.4.0-beta.1 — beta, sin publicar

Incluye 0.3.1. Primera versión para probar desde HACS el gestor de controles RF en una instalación real.

- **Gestor de controles RF** (D16, [docs/rf-manager.md](docs/rf-manager.md)): paquete ESPHome de envío y captura; decodificación RCSwitch con medición del pulso; biblioteca de controles en `.storage/homemanager.rf`; envío con cola por transmisor.
- **Asistente** en el panel lateral (*Controles RF*, administradores): captura botón por botón, prueba guiada que cambia una cosa por vez y detalle del control.
- **Entidades de HA** por control: `fan`, `light` y `button`, con estado asumido y corrección sin transmitir.
- **Selector por pasos** para ventiladores con 2–12 velocidades; cada parada envía, también la actual.
- **Selector de entidades:** primero lo operable; sin actualizaciones ni diagnósticos.
- Acciones de GitHub actualizadas: `actions/checkout` 7.0.1 y `actions/setup-node` 7.1.0.

## 0.3.1 — sin publicar

- Acceso privado por defecto; lectores elegidos desde las opciones de la integración.
- Carga global del frontend sólo con autorización explícita en las opciones.
- Validación completa V2 y perfil SVG estático en servidor; presupuesto de expansión en ambos lados.
- Suscripciones acotadas y limpieza al cancelar; cuotas globales de almacenamiento e historial con purga explícita.
- Guardados serializados y recuperación de fallos; documentos inválidos conservados en cuarentena.
- Paquete reproducible con lista de archivos permitidos y verificación final. Preparación manual de una release en borrador sólo después de superar toda la CI, con atestación y sin sobrescribir assets.

## 0.3.0 — sin publicar

Primera versión candidata para instalar en una vivienda real.

- **Producto único:** integración `homemanager` (almacenamiento con revisiones atómicas, historial de planos, panel lateral, bundle servido por la integración) + tarjeta + editor + paneles nativos, instalables como una sola integración HACS.
- **Contrato V2:** espacios definidos por cada instalación; migración automática y no destructiva desde V1.
- **Interacción espacial:** agrupación de dispositivos cercanos sin solapamientos, encuadre animado y resaltado de espacios, doble toque, pulsación larga, controles flotantes, hoja inferior en móvil.
- **Paneles nativos con capacidades reales:** brillo, temperatura de color, velocidad, modos, oscilación, dirección, posición, climatización y scripts con sus campos. Los comandos se muestran como enviados, nunca como confirmados sin evidencia.
- **Editor:** selector de entidades por nombre/área, alta en un paso desde una entidad con ubicación tocando el plano, gestión de espacios, reemplazo de plano con migración de posiciones, restauración de planos anteriores.
- **Tema e idioma:** variables de tema de Home Assistant (claro/oscuro/personalizado); español e inglés según el idioma del usuario.
- **Seguridad:** lectura para usuarios autenticados, escritura sólo administradores, validación del sobre en el servidor y rechazo de contenido activo en planos además de la sanitización del cliente.
- **Compatibilidad comprobada:** Home Assistant 2026.2.3 y 2026.10.4 (pruebas de integración y E2E en instancias locales desechables).
