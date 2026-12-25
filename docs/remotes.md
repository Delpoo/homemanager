# Remotes · aprender, diseñar y diagnosticar

La biblioteca de Remotes reúne los controles RF existentes y los controles IR aprendidos. Se consulta por `homemanager/remotes/library`, con el mismo acceso para administradores y lectores autorizados que el resto de HomeManager.

## Compatibilidad RF

Remotes proyecta la biblioteca RF cargada por HomeManager, incluidos los datos de versión 1 convertidos por la migración existente. Lee los controles de versión 2 en su ubicación habitual, `.storage/homemanager.rf`. Conserva sus identificadores, botones, partes, roles, ajustes y diseños. Las ediciones RF aparecen en la proyección al volver a consultarla.

Si el archivo RF no se puede escribir (disco lleno, por ejemplo), todo comando que cambia un control RF responde `rf_save_failed` y la biblioteca queda como estaba. Los controles IR y los propios responden `ir_save_failed` en el mismo caso. Un control RF guardado que esta versión no puede leer queda en el archivo tal como estaba, aunque se guarden otros: no aparece en la lista ni se puede pulsar, cuenta para el límite de 64 y su identificador no se da a otro (`invalid_rf`).

La API `homemanager/rf/*`, el gestor de RF, su transmisión y captura, el eco, las entidades, los vínculos y el diseñador siguen usando la biblioteca RF existente. Al volver a una versión anterior, HomeManager sigue leyendo ese mismo archivo RF.

## Contrato de lectura

La respuesta contiene `remotes`, una lista de controles. `source` identifica la biblioteca de origen (`rf` o `ir`). La pareja `(source, id)` distingue dos registros con el mismo identificador. Cada botón agrega `command_type` (`rf_rcswitch` o `ir_raw`). El identificador del botón es estable dentro de su control y el diseño lo usa por referencia. La variante se identifica por botón para permitir que un futuro control visual combine transportes.

La biblioteca expone los botones con nombre, icono y huella. El emisor IR y la señal completa quedan en el backend. La ficha avanzada exige una sesión de administrador y sirve los datos bajo demanda, también para exportar. Las API de lectura y pulsación habituales conservan sus permisos y omiten las señales.

## Señal IR para ESPHome IR Proxy

El almacén privado de IR, `.storage/homemanager.ir` versión 1, contiene los controles por identificador en `remotes`. El control guarda una referencia estable al emisor ESPHome, con una selección opcional por botón. Cada botón guarda la señal con los siguientes campos.

- `timings_us` guarda la secuencia completa en microsegundos. Las marcas son positivas, las pausas negativas y la secuencia empieza con una marca. Se conservan el orden, las pausas entre tramas y la última duración. El modelo admite hasta 4096 tiempos y 2 segundos por señal.
- `carrier_hz` guarda la portadora en Hz como entero. `0` representa una señal sin modulación. Una señal con portadora desconocida guarda `null` y queda pendiente de asignación antes de poder enviarse.
- `carrier_source` identifica si la frecuencia es `known`, `estimated` o `unknown`.

## Aprender un botón

1. Abrí **Controles RF → Infrarrojos** como administrador y elegí un receptor y un emisor. Se puede usar un mismo nodo para ambas funciones si anuncia las dos capacidades.
2. Iniciá la captura y pulsá una vez el botón del mando original. La ventana escucha durante 15 segundos y se cierra con la primera secuencia válida del receptor seleccionado.
3. Revisá la portadora. El proxy devuelve los tiempos de la señal y la interfaz propone 38 kHz como estimación editable. Si conocés la frecuencia, indicá el valor en Hz y marcala como conocida.
4. Probá la señal si querés observar la reacción del aparato. Después guardala como botón de un control nuevo o existente. La captura temporal dura dos minutos y se usa una sola vez para guardar.
5. Pulsá el botón guardado para enviar la secuencia completa una vez al emisor elegido. **Enviado** indica que se pidió la emisión. La reacción del equipo se comprueba por separado.

**Capturar varios botones** recoge hasta ocho señales distintas en una ventana. Pulsá y soltá cada botón por separado y revisá la lista antes de guardar. Las capturas de lote duran cinco minutos. En el modo libre RF, la lista de lecturas confirmadas de la sesión permite revisar los botones pendientes sin perder el recorrido guiado.

HomeManager usa la conexión ESPHome que ya administra Home Assistant. La disponibilidad de IR depende de que esa versión de Home Assistant pueda cargar el nodo y exponer sus capacidades IR Proxy. En particular, Home Assistant 2026.2.3 puede seguir ejecutando HomeManager y RF, pero su integración ESPHome estándar carece de la plataforma infrarroja. El flujo funciona con un solo receptor. Un segundo receptor puede usarse fuera del flujo como diagnóstico opcional.

Las operaciones de descubrimiento, captura, prueba y guardado exigen permisos de administrador. Los lectores autorizados pueden pulsar botones IR guardados. Cada captura IR queda asociada a la sesión que la abrió. La vista previa usa un identificador temporal y un resumen digital.

## Diseñar y vincular

**Editar control** permite renombrar y borrar controles o botones IR, cambiar iconos y ajustar el emisor o la portadora. **Volver a aprender** conserva el identificador del botón y sus referencias en el diseño. **Editar diseño** abre el mismo diseñador que usa RF. Los botones IR son entidades `button` con identidad estable para automatizaciones. La pulsación conserva su naturaleza de comando y la respuesta física queda separada.

En la ficha de un símbolo del plano, agregá el módulo **Control** y elegí **Control IR en el panel**. También puede encontrarse automáticamente a través de la entidad de un botón IR. Los vínculos RF conservan su campo y su comportamiento. El catálogo incorpora `irRemoteId` como campo opcional. Para volver a una versión cuyo catálogo es anterior a ese campo, restaurá la copia anterior a la creación de vínculos IR.

## Ficha de señal

La ficha está disponible durante el aprendizaje y después en **Editar control → Ficha técnica**. Durante el aprendizaje, **Probar** deja disponible la última preparación para compararla con la captura antes de guardar. Las pestañas **Resumen**, **Señal**, **Decodificación**, **Emisión** y **Pruebas** separan la evidencia. La línea temporal permite hacer zoom, desplazarse, elegir una trama, alinear al primer pulso, marcar un intervalo y exportar el gráfico en SVG o PNG. Las tramas se infieren a partir de las pausas largas, y el histograma cuenta pulsos y pausas por rango. La ficha conserva la secuencia exacta al cambiar de vista.

El decodificador muestra campos cuando reconoce RCSwitch, NEC, AEHA o RC6 en modo 0. Una captura puede analizarse aunque su protocolo quede desconocido. El visor distingue tiempos recibidos, campos decodificados, ajustes configurados y estimaciones. Una portadora seleccionada para reproducir y la frecuencia nominal de un receptor son ajustes, no mediciones de la luz o la radio.

La ficha compara la captura original, la preparación del adaptador y las observaciones posteriores. Para IR, la preparación usa el mismo objeto de señal que se entrega al método nativo del proxy. Para RF, los tiempos se reconstruyen con los parámetros del servicio y el contrato del paquete ESPHome existente. El resultado describe la representación enviada al adaptador. La cuantización del transmisor y la recepción física se observan aparte.

Al enviar una prueba se puede elegir **Auto-eco** en el mismo nodo o **Receptor independiente B** en otro nodo. Cada ventana se abre para esa prueba y la recepción debe corresponder al nodo seleccionado. Un receptor puede oír otros mandos dentro de la ventana. La comparación informa diferencias de signo, longitud y duración por intervalo con una tolerancia del mayor valor entre 120 µs y 25 %. Los bloques y repeticiones ausentes sólo pueden interpretarse dentro de la ventana y los límites del receptor. El estado indeterminado o sin eco permite seguir con el flujo normal.

En **Pruebas → Comprobar con la cámara del teléfono**, comprobá primero el destello de un mando IR que funcione. Luego apuntá al LED del transmisor y solicitá una prueba. Algunas cámaras filtran infrarrojos. Si la cámara tampoco ve el mando, probá con la frontal u otro teléfono y registrá **No concluyente** si persiste. Se puede registrar **Emisión visible**, **No visible** o **No concluyente**. Ver luz indica actividad en el LED. La secuencia, la portadora, los tiempos y la respuesta del aparato requieren evidencia aparte. HomeManager guarda sólo la observación elegida y las notas opcionales, sin pedir acceso a la cámara.

El almacén privado `.storage/homemanager.signals` conserva originales RF aprendidos, hasta ocho pruebas u observaciones por botón y los datos para volver a dibujar una comparación guardada. Los originales IR están en `.storage/homemanager.ir`. La miniatura se deriva de los tiempos y tiene versión. Los botones anteriores al analizador siguen disponibles, con el original indicado como desconocido cuando sólo quedan el código o la forma guardada. El archivo de diagnóstico tiene una cuota de 12 MiB de datos serializados y **Limpiar historial** permite liberar pruebas conservando el botón y su captura. Un problema de almacenamiento del diagnóstico se informa aparte de la emisión.

## Controles del programa nuevo

El programa nuevo ve todos los controles en una sola lista. Cada control tiene un identificador `rf:<id>`, `ir:<id>` o `hm:<id>` y una forma de enviar (`how`):

- `learn`: los controles RF e IR de siempre, cargados tal como están, sin conversión.
- `ha`: cada botón ejecuta una acción de Home Assistant (`service`, `target`, `data`). Al guardar se comprueba que la acción exista, que lo nombrado en el objetivo exista y que la acción acepte el objetivo y los datos. Los datos no admiten plantillas. La acción se ejecuta con el contexto de quien pulsa, así que Home Assistant aplica los permisos de esa persona.
- `none`: botones de una plantilla todavía sin señal. Aprender uno por IR o RF convierte el control en un control IR o RF con su mismo `hm:<id>`. Los demás botones esperan en el lienzo del diseño (`wanted`).

Estos controles propios se guardan en `.storage/homemanager.controls`. Todo control lleva `updated_at`. Al guardar se puede enviar `expected_updated_at` con el valor leído. Si el control cambió mientras tanto, la respuesta es `revision_conflict` y no se guarda nada. Sin ese campo, cada guardado se comporta como antes. También lo aceptan `rf/remote/save`, `rf/remote/delete`, `rf/button/save`, `rf/button/delete`, `rf/parts/save`, `rf/layout/save`, `remotes/ir/remote/edit`, `remotes/ir/button/edit`, `remotes/control/parts/save` y `remotes/absolute`, que entonces devuelven el `updated_at` nuevo, salvo cuando el control se borró.

El mensaje de un `revision_conflict` es `updated_at:` seguido del valor que el control tiene ahora. `updated_at:null` dice que no hay ninguno con el que comparar:

- **El control ya no existe.** Alguien lo borró después de leerlo. Es el caso habitual, igual para RF, IR y los controles propios. Reintentar con otro valor no sirve: hay que volver a leer la lista y, si se quiere conservar lo editado, guardarlo como un control nuevo.
- **El control existe y nunca tuvo `updated_at`.** Se guardó antes de que existieran las revisiones, no cambió desde entonces y se envió un valor que nunca tuvo. Volver a leerlo da `null`, y ése es el valor que hay que enviar.

Enviar `expected_updated_at: null` significa «lo leí sin `updated_at`». Sólo `rf/remote/save` con un `remote_id` propio lo toma además como «lo estoy creando», salvo que ese identificador sea de un control RF antiguo que se leía con `null` y después cambió o se borró: entonces es un conflicto y no se crea nada. Para crear a propósito un control con ese identificador, no envíes `expected_updated_at`. Un control IR antiguo leído con `null` y borrado después responde `remote_not_found`, porque sus comandos nunca crean.

| Comando | Permiso | Resultado |
| --- | --- | --- |
| `homemanager/remotes/controls` | Administrador o lector seleccionado | `{controls}`: nombre, icono, botones (`{id, name, icon, fn, part, part_kind, part_entity, has_signal}`, abajo), diseño de las pantallas anteriores (`layout`) y de la interfaz nueva (`design`, `null` si no tiene), nombre del emisor y `updated_at`. Sin códigos, señales, acciones ni ajustes |
| `homemanager/remotes/controls/subscribe` | Administrador o lector seleccionado | Evento `{}` cada vez que cambia un control o la entidad de una parte RF (al crearse o al cambiar de id). Deja de avisar a quien deja de ser lector |
| `homemanager/remotes/press` `{control_id, button_id}` | Administrador o lector seleccionado | `{result: "sent", via: "rf" \| "ir" \| "ha", emitter}`. Un botón sin señal responde `no_signal` |
| `homemanager/remotes/control/get` `{control_id}` | **Administrador** | El control con la acción, el objetivo y los datos de cada botón |
| `homemanager/remotes/control/save` `{control_id?, control, expected_updated_at?}` | **Administrador** | Crea (sin `control_id`) o cambia un control `ha` o `none` |
| `homemanager/remotes/control/delete` `{control_id, expected_updated_at?}` | **Administrador** | Borra un control `ha` o `none`. Su identificador no se reutiliza |
| `homemanager/remotes/control/learn` `{control_id, button_id, ir \| rf, expected_updated_at?}` | **Administrador** | Primer botón aprendido de un control `none`, con una captura de `remotes/ir/capture` o `rf/capture` |
| `homemanager/remotes/control/design/save` `{control_id, design, expected_updated_at, app_version}` | **Administrador** | Guarda el diseño que dibuja el Editor de la interfaz nueva, igual para `rf:`, `ir:` y `hm:`; `design: null` lo quita. Responde `{updated_at}`. No toca el `layout` ([abajo](#diseño-de-la-interfaz-nueva)) |
| `homemanager/remotes/absolute/send` `{control_id, command, fields?}` | Administrador o lector seleccionado | Aire de estado completo: `send`, `run-program`, `resend`, `preset` o `powerful`. Responde como `absolute/state` |
| `homemanager/remotes/absolute/state` | Administrador o lector seleccionado | `{controls}`: estado, programas, diseño, nombre del emisor y `updated_at`. Sin señales ni configuración |
| `homemanager/remotes/absolute/state/subscribe` | Administrador o lector seleccionado | El mismo `{controls}` al suscribirse y después de cada cambio |

### Diseño de la interfaz nueva

`design` es `{controls: [pieza…], canvas: {…}, tmpl}`, tal como lo edita la interfaz (`control_design.py`). Se guarda junto al control y lo acompaña: al cambiarle el nombre, al duplicarlo y al aprender el primer botón de un control `none`.

- **Lo que se comprueba:** hasta 64 piezas y 64 KB. Cada pieza lleva un `id` propio (minúsculas, dígitos, `-` o `_`) y una función (`fn`). Los botones que nombra por id (`buttons`, `holdButton` y los pasos de `sequence`) son del control o `""`, un lugar vacío. Si algo no cumple, responde `invalid_design` y no se guarda nada. Lo demás se guarda como llegó, también lo que esta versión no conoce.
- **Los `cmds` no se comprueban:** son nombres, también de botones que todavía no se aprendieron.
- **Un botón borrado** aparece en la lista como `""` donde el diseño lo nombraba.
- **`expected_updated_at` es obligatorio,** a diferencia de los comandos anteriores: nadie guarda sobre un diseño que no leyó. Un diseño nunca vuelve a crear un control borrado.
- **`app_version`** es la versión con la que se construyó el panel, como al guardar una casa. Otra versión responde `version_mismatch`.
- **Un diseño guardado que esta versión no puede leer** aparece como `null` y se conserva. Guardar otro encima responde `design_unreadable`; sólo `design: null` lo quita.

### Función de cada botón

Cada botón dice qué hace (`fn`), con un nombre del catálogo del esquema (`docs/app-schema.md`, «A function and its parts»): `power`, `power.on`, `temp.up`, `acMode.cool`, `coverPad.open`, `speed.3`… Así las teclas del programa nuevo encuentran el botón por lo que hace y no por su identificador.

- Los botones IR, los de los controles `hm:` y los botones RF sin rol guardan su propia función. Un botón RF con rol en una parte toma la del rol (`on` → `power.on`, `off` → `power.off`, `toggle` → `power`, `speed_<n>` → `speed.<n>`, `speed_up` → `speed.up`, `speed_down` → `speed.down`, `direction` → `direction`). Si además tiene una función propia, gana la propia.
- Se pone al guardar o aprender el botón: en cada botón de `remotes/control/save`, en `button` de `rf/button/save`, en `remotes/ir/save` y en `changes` de `remotes/ir/button/edit`. Si no se envía, el botón conserva la que tenía. `null` o `""` la quita. Una función que el catálogo no tiene responde `invalid_function` y no se guarda nada.
- Un botón que el diseño espera guarda en el lienzo la función que tendrá (`wanted[].fn`). Al aprender el primer botón de un control `none`, el aprendido conserva su función y los demás la conservan en el lienzo. Un botón aprendido para uno que se esperaba toma su función.

En la lista, cada botón es `{id, name, icon, fn, part, part_kind, part_entity, has_signal}`. `fn` es la función propia, si no la del rol, si no `""`. `part`, `part_kind` (`fan` o `light`) y `part_entity` (la entidad de esa parte en Home Assistant) dicen a qué parte RF pertenece. En un botón suelto los tres son `""`. Un botón RF con dos roles aparece una vez por rol, con el mismo `id`. `has_signal` es `true` sólo si el botón se puede enviar. Es `false` en un botón que el diseño espera, en un botón `hm:` sin acción y en un botón IR cuya portadora todavía es desconocida.

`homemanager/remotes/absolute` sigue siendo el comando del administrador para crear, configurar y diseñar. Los botones de los controles `ha` con acción también son entidades `button`. Los errores de una acción de Home Assistant se distinguen de la regla de lectores: `ha_unauthorized`, `unknown_service`, `invalid_target`, `invalid_ha_command` y `ha_command_failed`.

## Comprobación

Las pruebas cubren las dos versiones de almacenamiento RF, los permisos, la privacidad y el envío RF por su API histórica. Las pruebas IR usan señales sintéticas para verificar selección, guardado, recarga y envío con la portadora y las pausas originales. La prueba de la entrega es un único recorrido desde aprender hasta volver a pulsar desde el plano, con diagnóstico optativo. La validación física y los hallazgos del reproductor de Athom están registrados por separado. [Evidencia de investigación](remotes-evidence.md)
