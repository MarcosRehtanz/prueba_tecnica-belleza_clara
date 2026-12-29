# Ciruela — Manual para la dueña del estudio

Todo se maneja desde el navegador (computadora, tablet o celular). No hace falta saber nada de computación más allá de escribir y hacer clic. Los campos tienen `*` cuando el dato es obligatorio, y **nada se guarda sin que confirmes**: cada alta, cambio o baja muestra primero un resumen y espera que lo confirmes (el botón dice **Confirmar** o lo que vas a hacer: **Eliminar**, **Anular**, **Reabrir**…).

Para empezar: pedile a quien te instaló el sistema que corra `pnpm dev` y abrí `http://localhost:5173`.

**El menú:** en una pantalla ancha está siempre a la izquierda. En la tablet (o una computadora con pantalla angosta) se ve como una columna de íconos: con el mouse, el nombre aparece al pasar por encima; con el dedo, tocá el botón **☰** de arriba, que lo despliega completo con los nombres. En el celular, tocá **☰** arriba a la izquierda y el menú se desliza desde el costado; se cierra solo al elegir a dónde ir (o con la ✕).

**Tema claro u oscuro:** al pie del menú (en tablet y celular, dentro del menú desplegado) elegís **Claro**, **Oscuro** o **Sistema**. Con "Sistema" la pantalla sigue lo que tengas configurado en la computadora o el celular (por ejemplo, oscuro de noche). Tu elección queda guardada en ese navegador.

**Copia de seguridad:** de vez en cuando (por ejemplo, al cerrar la semana) pedile que corra `pnpm db:backup`. Guarda una copia de todos tus datos con la fecha y la hora; se puede hacer con el sistema abierto.

![Agenda semanal](docs/manual/01-agenda-semana.png)

## 1. Primero: tus servicios y empleadas

**Servicios** (menú de la izquierda): cada servicio tiene nombre, precio y categoría (Cabello, Uñas, Faciales, Depilación, Maquillaje, Corporal). No hay duración: sabés mejor que nadie que un mismo servicio sale distinto según la clienta.

- Botón **"Nuevo servicio"** → completás → **Agregar** → revisás el resumen → **Confirmar**. Los precios aceptan centavos (`19,99`).
- **"Editar"** en cualquier fila sirve también para **desactivarlo**: desmarcá "Servicio activo", guardá y confirmá. Un servicio inactivo no puede elegirse para citas nuevas, pero las citas viejas siguen intactas. Nunca se borra nada de la historia.

La lista muestra de a 10 servicios, con un buscador por nombre arriba y, para cada uno, cuántas citas cobradas tuvo y cuánto vendió en el mes en curso.

**Empleadas**: se crean y editan igual (sin buscador; se ven de a 9), con especialidad opcional, su estado activa/inactiva y su **comisión (%)**: la parte de lo cobrado en cada cita que le corresponde (por ejemplo, 40 %). Va de 0 a 100, sin decimales. Cada empleada se ve en una tarjeta con su comisión y lo que hizo en el mes (citas, facturado y comisión). Si después le cambiás el porcentaje, las citas que ya completó conservan el que tenía ese día: lo ya ganado no se recalcula. (Si reabrís una cita y la volvés a completar, toma el porcentaje de ese momento.)

![Servicios](docs/manual/09-servicios.png)

## 2. Agendar una cita

Desde **Agenda**, botón **"Nueva cita"** (se abre una pantalla completa; podés cerrarla con la ✕, el botón Cancelar o la tecla Escape).

1. **Clienta**: empezá a escribir su nombre o teléfono. Aparecen sugerencias mientras tipeás.
   - Si existe, hacé clic sobre ella (o llegá con las flechas ↑↓ y Enter).
   - Si no existe, elegí **"+ Nueva clienta"**: lo que escribiste pasa al campo Nombre; completá el teléfono. Se da de alta sola al guardar.
   - Si al escribir el teléfono de una clienta nueva ese número ya es de otra, aparece enseguida el aviso **"Ese teléfono ya es de (nombre)"** con el botón **"Usar a (nombre)"**: tocalo y la cita queda a nombre de ella, sin crear una clienta repetida.
   - Si te olvidaste de elegir la clienta y tocás **Crear cita**, el cursor vuelve solo al buscador.
2. **Servicio y empleada**: solo se listan los activos.
3. **Fecha y hora**: elegí día y hora de inicio. Si esa empleada ya tiene otra cita a menos de 30 minutos, aparece un aviso con el horario, la clienta y el servicio de la otra cita. Es solo un aviso: si las dos entran (por ejemplo, un servicio corto), podés guardarla igual.
4. **Precio cobrado**: aparece solo con el precio del servicio elegido, pero **podés cambiarlo** para esa cita (promoción, extra, descuento). Lo que pongas acá es lo que entra a la caja; no modifica la lista de precios.
5. **Notas**: opcional ("trae su esmalte", etc.).
6. **Crear cita** → revisá el resumen → **Confirmar**.

![Buscador de clientas](docs/manual/02-nueva-cita-buscador.png)
![Confirmación](docs/manual/04-confirmar-cita.png)

### Cambiar o reprogramar una cita
Mientras la cita está **pendiente** podés cambiarle el servicio, la empleada, el día y la hora, el precio cobrado y las notas:

- En la **Lista**, botón **"Editar"** en la fila de la cita, o
- abriendo la cita (desde el calendario o tocando el nombre de la clienta en la Lista), botón **"Editar o reprogramar"**.

Hacés los cambios → **Guardar cambios** → revisás el resumen → **Confirmar**. Igual que al crearla, no podés moverla a una fecha pasada y te avisa si la empleada queda con otra cita muy cerca. Una cita pendiente cuya hora ya pasó (por ejemplo, la de ayer que quedó sin cerrar) se puede corregir dejando su fecha y hora como están. La clienta no se cambia: si la cita era de otra persona, cancelala y creá una nueva.

### Cuándo está cada una
La Agenda tiene cuatro vistas arriba: **Semana** (por defecto), **Día**, **Mes** y **Lista**. Con las flechas ‹ › pasás de período y **"Ir a la fecha"** salta a cualquier día. En Semana y Día, si hacés clic en un hueco del horario se abre el alta ya con esa fecha y hora escritas; si dos citas caen en el mismo horario, se ven las dos una debajo de la otra. En Mes, cada cuadrito muestra hasta tres citas (y "+N más" si hay otras); clic en el número del día lo abre en vista Día.

Cada cita tiene un iconito de estado además del color, igual en la lista, el calendario y la ficha: reloj = pendiente (ciruela), tilde = completada (verde), cruz y tachada = cancelada (gris).

![Vista mes](docs/manual/07-agenda-mes.png)

Arriba de todo están los **filtros**: buscar por nombre/teléfono, estado y categoría (en la Lista, también por fecha). **Limpiar filtros** los borra sin sacarte de la vista en la que estás. La pantalla en la que estás queda escrita en la dirección del navegador: si copiás esa URL y se la mandás a otra persona (o volvés con el botón ← del navegador), aparece exactamente lo mismo.

## 3. Completar o cancelar una cita

En la Lista (o abriendo la cita desde el calendario, o tocando el nombre de la clienta en la Lista) cada cita pendiente tiene los botones **Completar**, **Editar** y **Cancelar**. Preguntan antes de hacerlo. En el celular, cada cita de la Lista se ve como una tarjeta con los botones abajo.

**Completar** aparece recién **desde el día de la cita** (ese día o después): una cita de mañana todavía no se hizo, así que no se puede cobrar ni contar la comisión. En la ficha de una cita futura ves desde qué día se va a poder completar.

- **Completar** = el servicio se prestó y se cobró. En la ventana de confirmación elegís **¿Cómo pagó?**:
  - **Efectivo** (viene marcado): la plata entra a la **Caja** (el cajón).
  - **Transferencia**: la plata entra a la **Cuenta** (banco o billetera virtual).

  Revisá el monto que aparece ("Se cobran $ …") y tocá **Confirmar**. El ingreso cuenta en la fecha de la cita, y en ese momento también queda calculada la comisión de la empleada que la atendió.
- **Cancelar** = no cuenta como ingreso ni lleva medio de pago.

![Completar una cita: elegir cómo pagó](docs/manual/06a-completar-medio-de-pago.png)
![Ficha de la cita](docs/manual/08-ficha-cita.png)

### Si te equivocaste al cerrar una cita
Una cita completada o cancelada ya no se edita, pero desde su ficha se puede corregir:

- **"Cambiar medio de pago"** (solo en completadas): si la marcaste en efectivo y era transferencia (o al revés). Elegís **¿Cómo pagó en realidad?** → **Confirmar**, y la plata pasa de la Caja a la Cuenta (o al revés).
- **"Reabrir cita"**: la cita vuelve a **Pendiente**, como si no la hubieras cerrado. Si estaba completada, deja de contar en la caja y en la comisión de la empleada. Sirve para una cita completada o cancelada por error; después podés editarla, completarla o cancelarla bien.

## 4. Leer la caja

**Caja** (menú izquierdo) tiene arriba el **período** que querés mirar y cuatro pestañas: **Resumen**, **Caja y cuenta**, **Gastos** y **Comisiones**. Las cuatro usan el mismo período.

### Elegir el período
- **Día**, **Semana** (lunes a domingo), **Mes** (el que se abre siempre) o **Rango** (elegís "Desde" y "Hasta").
- Con las flechas ‹ › pasás al período anterior o al siguiente; **Hoy** te trae de vuelta al actual.
- Como en la Agenda, el período queda en la dirección del navegador: si la copiás y la mandás, la otra persona ve lo mismo.

### Resumen

![Caja: resumen del mes](docs/manual/11-caja.png)

Las tarjetas de arriba son los números del período:

- **Ingresos**: lo *cobrado* en las citas completadas (el precio de cada cita, no el de la lista).
- **Comisiones**: la parte de esos cobros que les corresponde a las empleadas, según el % de cada una. Cuenta cuando la cita se completa, aunque todavía no se la hayas pagado.
- **Gastos**: todo lo que registraste (fijos y variables).
- **Ganancia**: ingresos − comisiones − gastos. Es lo que le queda al estudio. Si da negativa, se ve en rojo.
- **Citas cobradas** (las completadas) y **Ticket promedio** (lo que se cobra en promedio por cita).

Debajo de cada número ves cuánto cambió contra el período anterior: **▲ +20 %** subió, **▼ −10 %** bajó. En verde si el cambio es bueno (más ingresos, menos gastos) y en rojo si es malo; las comisiones no se pintan, porque más comisión también significa más trabajo. Si el período todavía no terminó, se compara contra **los mismos días** del anterior: el 15 de diciembre compara del 1 al 15 de diciembre contra el 1 al 15 de noviembre, así la comparación es justa.

Más abajo:

- **Ingresos por día**: un gráfico con lo cobrado cada día del período (aparece en períodos de 2 a 62 días).
- **Por empleada**: citas, lo que facturó y su comisión; la barra muestra qué parte queda para el estudio (el monto aparece al pasar el mouse).
- **Servicios más vendidos**: los 6 que más plata dejaron y qué parte del total representan.
- **Cómo te pagaron**: cuánto entró en efectivo (a la Caja) y cuánto por transferencia (a la Cuenta).
- **Agenda del período**: citas **pendientes** (las que todavía no completaste, con lo que valen), **canceladas** (lo que se dejó de cobrar) y **descuentos** (cuánto se cobró por debajo del precio de lista del servicio).
- **Punto de equilibrio**: cuánto tenés que facturar para pagar los gastos fijos (alquiler, luz, sueldos), teniendo en cuenta que de cada peso que entra se van las comisiones y los gastos variables. La barra muestra cuánto falta; cuando se llena, todo lo que entre de más es ganancia. Para que aparezca, marcá esos gastos como "Fijo".
- **Ganancia por rubro** (al final del Resumen): para cada rubro, lo que cobraste por sus servicios menos las comisiones de esas citas y menos los gastos que le asignaste. Si un rubro aparece en rojo, ese período gastaste más de lo que te dejó. Los gastos sin rubro (alquiler, luz) aparecen en la fila “Sin rubro”: restan de la ganancia total pero de ningún rubro en particular.

También ves un resumen arriba de la Agenda, siempre de **lo que tenés en pantalla**: en Semana, los ingresos de esa semana; en Mes, de ese mes; en la Lista, de lo que estés filtrando (si filtrás "Uñas", el ingreso mostrado es solo de Uñas).

### Caja y cuenta

![Caja y cuenta](docs/manual/12-caja-y-cuenta.png)

Dos tarjetas con la plata que **debería haber hoy**:

- **Caja**: el efectivo del cajón.
- **Cuenta**: lo que entró por transferencia (banco o billetera).

El saldo suma los cobros y resta los gastos, los pagos de comisión y los retiros hechos con ese medio; los pases entre Caja y Cuenta restan de una y suman a la otra. Es siempre el de hoy, sin importar el período elegido arriba.

Abajo están los **movimientos** del período: cada cobro, gasto, pago de comisión, ajuste por arqueo, retiro y pase entre cuentas, con su fecha, de qué cuenta y el monto (**+** entra, **−** sale). Con **Todas / Caja / Cuenta** filtrás, y arriba de la lista ves el total de entradas, salidas y el neto.

#### Hacer un arqueo (contar la plata)

![Arqueo de Caja](docs/manual/13-arqueo.png)

Conviene hacerlo al cerrar el día o la semana.

1. En la tarjeta **Caja**, tocá **"Hacer arqueo"** (en la Cuenta el botón se llama **"Conciliar"**: mirás el saldo del banco o la billetera).
2. El sistema te dice cuánto debería haber. Contá el efectivo y escribí cuánto hay en **"Efectivo contado"**.
3. Al instante te avisa si **coincide**, si **sobran** o si **faltan** pesos. Si querés, dejá una nota ("faltó cambio", "pagué el delivery").
4. **Registrar arqueo** → revisás el resumen → **Confirmar**.

Desde ese momento el saldo pasa a ser lo que contaste, y la diferencia queda anotada en los movimientos como "Ajuste por arqueo". **El primer arqueo sirve de saldo inicial**: si empezás a usar el sistema con plata en el cajón, contala y registrala así.

#### Retiros y pases entre Caja y Cuenta

Hay plata que se mueve sin ser un ingreso ni un gasto del estudio. Arriba de los movimientos tenés dos botones:

- **"Registrar retiro"**: plata que sacás del negocio para vos. Elegís **¿De dónde sale?** (Caja o Cuenta), el monto, la fecha y una nota opcional ("retiro de la semana") → **Registrar retiro** → **Confirmar**.
- **"Mover entre Caja y Cuenta"**: por ejemplo, depositar el efectivo del cajón en el banco, o sacar del banco para tener cambio. Elegís **¿Desde dónde?** (la otra cuenta queda como destino), el monto y la fecha → **Registrar movimiento** → **Confirmar**.

Los dos cambian el saldo de la Caja o la Cuenta, pero **no la ganancia**: no son gastos. Si cargaste uno mal, tocá **"Anular"** en su fila de movimientos y confirmá: el saldo vuelve a como estaba y el movimiento sale de la lista. Los cobros, gastos y pagos de comisión no se anulan desde acá, sino desde su pantalla.

### Gastos

![Gastos del período](docs/manual/15-gastos.png)

La pestaña muestra los gastos del período, de a 10 por página, con el total, cuánto es fijo y cuánto variable, y cuánto se pagó en efectivo y por transferencia. Con **"Buscar gasto"** filtrás por concepto o categoría (los totales pasan a ser los de la búsqueda).

**Registrar un gasto**: el botón **"Registrar gasto"** está arriba a la derecha en todas las pestañas de Caja. Completás concepto, categoría, monto (escribilo con coma si tiene centavos: `2.500,50`) y fecha → **Guardar** → **Confirmar**.

- **Tipo de gasto**: **Variable** (insumos, compras: cambian mes a mes) o **Fijo** (se repite todos los meses: alquiler, luz, internet).
- **¿Con qué se pagó?**: **Efectivo** (sale de la Caja) o **Transferencia** (sale de la Cuenta).
- **Categoría**: al escribir te sugiere las que ya usaste; si ponés una nueva, se crea sola. "insumos" e "Insumos" cuentan como la misma, así no se te desordena la lista.
- **Rubro** (opcional): a qué parte del estudio corresponde el gasto (Cabello, Uñas, Faciales…). Sirve para ver cuánto te deja cada rubro.
- **Empleada** (opcional): quién hizo el gasto o para quién fue (insumos de Lucía, por ejemplo). Las comisiones no se cargan como gasto: van en la pestaña Comisiones.

Cada gasto puede luego **Editarse** o **Eliminarse**: al eliminarlo deja de contar en la caja pero queda en la lista con la etiqueta "Eliminado" para que puedas rastrearlo.

**Repetir los gastos fijos del mes anterior**: mirando un **Mes**, si el mes anterior tuvo gastos fijos que todavía no cargaste, aparece el botón **"Repetir gastos fijos de (mes) (cantidad)"**. Te muestra la lista antes de cargar nada: mismo concepto, monto, día y forma de pago. Si el mes es más corto (un gasto del 31 en febrero), pasa al último día. Los que ya cargaste ese mes como fijos (mismo concepto) no se repiten. Después podés editar los que cambiaron de monto.

### Comisiones

![Comisiones](docs/manual/14-comisiones.png)

La **liquidación** muestra, por empleada: su %, las citas completadas del período, lo que facturó, la **comisión** que generó y lo que se le **pagó** en el período. La columna **"A pagar hoy"** es lo que se le debe en este momento, sumando todo lo que generó y restando todo lo que se le pagó, de cualquier período. Si aparece en rojo con la palabra "adelanto", le pagaste de más.

**Registrar un pago**: botón **"Registrar pago"** en la fila de la empleada. Viene con lo que se le debe; podés cambiar el monto (por ejemplo, si le pagás una quincena). Elegí **¿Cómo se le paga?** (Efectivo sale de la Caja, Transferencia sale de la Cuenta), la fecha y una nota opcional ("primera quincena") → **Registrar pago** → **Confirmar**.

**Anular un pago**: en la lista de **pagos** del período, botón **"Anular"**. La empleada vuelve a figurar con esa deuda y la plata deja de salir de la Caja o la Cuenta. El pago queda en la lista marcado como "Anulado", para que se sepa qué pasó.

## 5. Clientas

La pestaña **Clientas** muestra todas, aunque la cita las haya creado, de a 10 por página. Arriba hay un buscador: escribí parte del nombre o del teléfono (con o sin espacios y guiones) y la lista se filtra sola. Para cada una ves cuántas citas tiene, su **cita más reciente** (puede ser una que todavía no llegó: dice "en 3 días" o "hace 5 días") y cuánto se le cobró en total (solo completadas). Arriba, unas tarjetas resumen toda la lista de clientas. Podés corregir nombre/teléfono con "Editar" (o "Editar datos" en su ficha); las citas ya cargadas conservan el nombre y el teléfono con que se reservaron. **Tocando el nombre** de una clienta se abre su ficha: cuántas citas tiene y cuál es la más reciente, cuánto se le cobró en total, cuántas tiene pendientes y canceladas, y la lista de todas sus citas (de a varias por página; tocando una, abrís la cita). El teléfono identifica a cada clienta: si cargás una a mano (o la editás) con un teléfono que ya tiene otra, el sistema te lo avisa en lugar de duplicarla o cambiarle el nombre a la otra.

![Clientas](docs/manual/10-clientas.png)

## Errores comunes y qué hacer

| Qué ves | Qué significa | Qué hacer |
|---|---|---|
| "No pudimos cargar…" con el botón **Reintentar**, o al guardar "No se pudo conectar con el servidor" | El sistema no está corriendo o se cortó la conexión | Pedí que vuelvan a correr `pnpm dev` |
| "Esta cita ya está completada o cancelada" | Ya cerraste esa cita | Estás queriendo cambiar algo ya cerrado; revisá la lista. Si la cerraste mal, usá "Reabrir cita" en su ficha |
| "Solo se puede editar una cita pendiente. Reabrila primero." | La cita ya está completada o cancelada | Abrí la ficha, tocá **Reabrir cita** y después editala |
| No aparece el botón **Completar** | La cita es de un día que todavía no llegó | Se completa desde el día de la cita. Si en realidad ya se hizo, el sistema no deja pasarla a una fecha anterior: completala el día que figura (el ingreso cuenta en esa fecha) |
| "Solo se puede completar una cita de hoy o de días anteriores." | Lo mismo: la cita es futura | Igual que la fila de arriba |
| Aviso "(empleada) ya tiene otra cita a menos de 30 minutos" | Esa empleada queda con dos citas muy juntas | Si entran las dos, guardala igual; si no, cambiá la hora o la empleada |
| "Ese teléfono ya es de (nombre)" | El número que escribiste ya es de otra clienta | Si es ella, tocá **"Usar a (nombre)"**; si no, revisá el número |
| "La cita no puede ser en el pasado" | Elegiste una fecha u hora que ya pasó (al reprogramar, una distinta de la que tenía la cita) | Corregí la fecha en el formulario |
| El campo marcado en rojo con un texto abajo | Falta o está mal escrito | Ajustá ese campo (los `*` son obligatorios) |
| "Ya existe una clienta con ese teléfono (…)" | Ese número ya es de otra clienta | Buscala por nombre o teléfono y elegila de la lista |
| "Esta cita no existe o fue eliminada" | El enlace apunta a una cita que no está | Volvé a la agenda con el botón |
| "No se pudo guardar: … (se revirtió)" | La guarda falló (caída o error del servidor) y la cita volvió a como estaba | Volvé a intentar; si persiste, anotá el horario en papel hasta restablecer la PC |
| El arqueo dice "Faltan…" o "Sobran…" | Lo que contaste no coincide con lo registrado | Antes de confirmar, revisá si falta cargar un gasto, un pago de comisión o si alguna cita se marcó con el medio de pago equivocado. Si igual no coincide, registralo con una nota: el saldo queda en lo contado |
| La Caja tiene mucho más efectivo del que hay en el cajón | Sacaste plata para vos o la depositaste en el banco y no lo registraste | Cargalo con **"Registrar retiro"** o **"Mover entre Caja y Cuenta"** (con la fecha en que pasó; si ya hiciste un arqueo después de esa fecha, cargalo con la fecha de hoy para no descuadrar lo que contaste); si igual no coincide, hacé un arqueo |
| Arriba de todo se ve la franja **"Modo prueba"** | Quedó activado "Simular error" (es para probar el sistema) | Tocá **Desactivar** en la franja; también se apaga sola al cerrar la pestaña |
| Una cita figura en efectivo y era transferencia | Se eligió mal el medio de pago al completarla | En la ficha, **"Cambiar medio de pago"** |
| No aparece "Repetir gastos fijos" | No estás en vista Mes, o los fijos del mes anterior ya están cargados en este | Elegí **Mes** arriba; si igual no aparece, no hay nada para repetir |
| "A pagar hoy" en rojo con "adelanto" | Le pagaste a la empleada más de lo que generó | Se descuenta solo de lo que vaya generando; si fue un error, anulá el pago y cargalo bien |

Un detalle honesto: **la caja agrupa por fecha de la cita**, no por el día en que hiciste clic en "Completar". Si atendiste el sábado y marcás completada el lunes, el ingreso figura el sábado (y también entra al saldo de la Caja o la Cuenta con fecha del sábado).

## Atajos de teclado

- `Tab` recorre todo (botones, campos, filas); `Shift+Tab` vuelve. Con una ventana abierta, `Tab` se queda adentro de la ventana.
- En el calendario, `Tab` entra a la grilla y las flechas `← → ↑ ↓` se mueven entre días y horarios; `Enter` abre la cita o crea una en el hueco elegido.
- `Enter` activa el botón enfocado; en el buscador de clientas, `↑ ↓` mueven las sugerencias y `Enter` elige.
- `Escape` cierra solo la ventana de arriba: en la confirmación vuelve al formulario sin perder lo que escribiste.
