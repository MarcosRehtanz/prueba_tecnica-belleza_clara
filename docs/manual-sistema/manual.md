# Qué es y cómo se usa este manual {#intro}

**Ciruela** es un mini-ERP para estudios de estética: **agenda** de citas, **clientas**, **servicios**, **empleadas** con comisión y una **caja** que separa el efectivo del cajón (Caja) de lo que entra por transferencia (Cuenta). Se usa desde el navegador, en computadora, tablet o celular. El enunciado de la prueba técnica lo llama "Belleza Clara"; la marca pasó a ser Ciruela, como la paleta del sistema de diseño (los paquetes siguen siendo `@belleza-clara/*`).

Este manual es la referencia completa del sistema. La primera parte recorre la app pantalla por pantalla, con capturas reales: alcanza para usarla. Los recuadros **Detrás de escena** cuentan cómo está resuelto eso por dentro y qué regla del proyecto se cumple ahí; la segunda parte explica cómo está hecho (arquitectura, modelo de datos, reglas, diseño y pruebas), para quien lo mantiene o lo evalúa.

Desde la app, cada pantalla tiene junto al título un enlace **Manual** que abre este documento en su sección, y el menú tiene **Descargar manual**.

Las capturas salen de la demo sembrada (80 clientas, 4 empleadas y unas 420 citas pasadas, de hoy y futuras), con el "hoy" fijo en el **lunes 15 de marzo de 2027** para que los números sean siempre los mismos.

> **Detrás de escena.** Las 8 reglas del núcleo obligatorio aparecen citadas como [1] … [8] a lo largo del manual; su detalle está en el capítulo [Las reglas del proyecto](#reglas).

## Arrancar el sistema

```bash
pnpm install        # una vez (compila shared en el postinstall)
pnpm dev            # API en :3001 y web en :5173
```

Abrí `http://localhost:5173`. La primera vez la API crea la base `apps/api/data/belleza.db` y la llena con la demo de `seed.json`. Para empezar de cero, borrá `belleza.db` (y sus `-wal`/`-shm`) y volvé a correr `pnpm dev`. Copia de seguridad: `pnpm db:backup` (se puede hacer con el sistema abierto).

# Recorrido por la aplicación {.parte}

# Navegación, tema y anchos de pantalla {#navegacion}

En una pantalla ancha (desde 1100 px) el **menú lateral** está siempre a la izquierda con los cinco destinos: Agenda, Servicios, Empleadas, Clientas y Caja. Al pie está el selector de tema.

![Agenda en escritorio, con el menú lateral](capturas/agenda-semana.png)

En **tablet** (601 a 1099 px) el menú se reduce a una **columna de íconos**; el nombre de cada destino aparece al pasar el mouse. El botón ☰ de arriba despliega el menú completo, que entra deslizándose desde la izquierda.

![Tablet: columna de íconos](capturas/tablet-columna.png){.media}
![Tablet: menú desplegado](capturas/tablet-menu.png){.media}

En el **celular** (hasta 600 px) hay una barra arriba con ☰ y la marca, y el mismo menú deslizable. Las tablas se convierten en tarjetas.

![Celular: agenda en Lista](capturas/movil-agenda.png){.angosta}
![Celular: menú hamburguesa](capturas/movil-menu.png){.angosta}

Al pie del menú también está **Descargar manual**, que baja este documento.

El **tema** puede ser Claro, Oscuro o Sistema (sigue al sistema operativo y cambia solo si el sistema cambia). La elección se guarda en el navegador.

![Tema oscuro: agenda](capturas/oscuro-agenda.png){.media}
![Tema oscuro: caja](capturas/oscuro-caja.png){.media}

> **Detrás de escena.**
> - El menú deslizable es el mismo `Modal` accesible de toda la app en su variante `drawer`: foco atrapado, fondo inerte, Escape y ✕ para cerrar, y el foco vuelve al botón que lo abrió. Al elegir un destino se cierra solo y el foco va al título de la pantalla nueva [7].
> - El tema vive en `localStorage` (`bc-theme`). Un script en `index.html` lo aplica **antes** de dibujar la página, así no hay destello claro al abrir en oscuro. `:root[data-theme="dark"]` reasigna los tokens; los componentes no saben de temas.
> - La paleta de los gráficos del tema oscuro es propia y está validada contra el fondo oscuro (contraste y separación para daltonismo).
> - En pantallas táctiles los controles crecen a 44 px (`pointer: coarse`) [7].

# Servicios y empleadas {#catalogo}

Es lo primero que se carga. Un **servicio** tiene nombre, categoría (Cabello, Uñas, Faciales, Depilación, Maquillaje, Corporal), precio y si está activo. **No tiene duración**: es una decisión de producto, porque el mismo servicio dura distinto según la clienta.

![Servicios: lista paginada con búsqueda, citas y ventas del mes](capturas/servicios.png)

Para cargar uno: **Nuevo servicio** → completar → **Agregar** → revisar el resumen → **Confirmar**. Si algo está mal, el formulario lo marca en el campo, con el mensaje en español:

![Alta de servicio con errores de validación](capturas/servicio-nuevo-errores.png)

**Desactivar** es editar y desmarcar "Servicio activo": el servicio ya no se ofrece para citas nuevas, pero las viejas quedan intactas.

Las **empleadas** tienen nombre, especialidad opcional, estado y **comisión (%)**, un entero de 0 a 100: la parte de lo cobrado en cada cita que le corresponde. Cada tarjeta muestra lo que hizo en el mes.

![Empleadas: tarjetas con comisión y actividad del mes](capturas/empleadas.png)

> **Detrás de escena.**
> - **Mismo esquema, dos lados** [2]: el formulario valida con `zodResolver(createServiceSchema)` y la API valida el mismo `createServiceSchema` de `packages/shared` en `middleware/validate.ts`. Los mensajes son los mismos; un `curl` que se saltea el formulario recibe el mismo error. Los `400` del servidor se cargan en los campos con `setError`.
> - **Toda escritura pasa por `ConfirmDialog`**: el formulario nunca guarda directo; abre un resumen y recién al confirmar se envía. Mientras guarda, "Confirmar" queda deshabilitado (sin doble envío).
> - **Borrado lógico**: nada se borra; `active = false`. La base usa `ON DELETE RESTRICT`, así que ni un error de código puede dejar citas huérfanas.
> - **Precios en centavos**: la base guarda enteros (`price_cents`); `19,99` es válido y nunca aparece un `19,990000001`.
> - **La comisión se congela al completar** cada cita: cambiarle el % a una empleada no recalcula lo ya ganado.

# La agenda {#agenda}

La agenda tiene cuatro vistas: **Semana** (la de entrada), **Día**, **Mes** y **Lista**. Las flechas ‹ › cambian de período, **Hoy** vuelve al actual e **Ir a la fecha** salta a cualquier día. Las tarjetas de arriba resumen **lo que está en pantalla**: los ingresos y la cantidad de citas por estado.

![Vista Día](capturas/agenda-dia.png)

Cada cita lleva un **ícono de estado además del color**: reloj para pendiente, tilde para completada, cruz (y tachado) para cancelada. En Semana y Día, un clic en un hueco libre abre el alta con ese día y esa hora ya escritos. Si dos citas caen en la misma franja, se apilan.

![Vista Mes: hasta tres citas por día y "+N más"](capturas/agenda-mes.png)

La **Lista** es la vista de trabajo: una tabla paginada con fecha y hora, clienta, servicio, empleada, precio, estado y las acciones de cada cita.

![Vista Lista](capturas/agenda-lista.png)

Arriba están los **filtros**: búsqueda por nombre o teléfono, estado, categoría y (en Lista) fecha. Todo queda en la URL; acá, `?view=lista&q=vidal&estado=completed`:

![Lista filtrada: búsqueda y estado](capturas/agenda-filtros.png)

Cuando no hay resultados, la pantalla lo dice y ofrece la acción para salir de ahí. Si la API no responde, muestra el error con **Reintentar**:

![Sin resultados: "Limpiar filtros"](capturas/agenda-vacio.png){.media}
![Error de carga con "Reintentar"](capturas/agenda-error.png){.media}

> **Detrás de escena.**
> - **Filtros, vista, fecha y página en la URL** [4]: son search params de TanStack Router validados con `agendaSearchSchema`. Cada valor inválido se descarta con `.catch(undefined)` en vez de romper la pantalla (`/agenda?page=abc` abre normal). Atrás/adelante y compartir el enlace reconstruyen exactamente la misma vista.
> - **La respuesta vieja nunca pisa a la nueva** [5]: `useAgendaQuery` cancela la consulta anterior con `AbortController` y, además, numera las consultas: solo se aplica la última emitida. Lo prueba `useAgendaQuery.race.test.tsx` con una respuesta A lenta y una B rápida.
> - **Paginado en el servidor**: la API responde `{ items, total, page, totalPages, summary }` (máximo 50 por página). El calendario pide todo el período, recorriendo esas páginas de 50 y juntándolas.
> - **Carga, error y vacío** [6]: skeleton con `aria-busy` mientras carga; error con "Reintentar"; y dos vacíos distintos, "Todavía no hay citas" (con "Crear la primera cita") y "Ninguna cita coincide con los filtros" (con "Limpiar filtros", que conserva la vista).
> - **Teclado** [7]: el calendario es un grid ARIA con una sola parada de Tab y flechas entre celdas; Enter abre la cita o crea una en el hueco.
> - El horario del calendario es fijo de 9:00 a 20:00 en franjas de 30 min; la columna de horas queda fija al desplazar hacia el costado.

# Agendar, editar y reprogramar una cita {#agendar}

**Nueva cita** abre el alta. El primer campo es la clienta: al escribir parte del nombre o del teléfono aparecen las que coinciden.

![Buscador de clientas: consulta al servidor mientras escribís](capturas/cita-buscador.png)

Si no existe, **+ Nueva clienta** pasa lo escrito a Nombre y pide el teléfono; se da de alta sola al guardar la cita. Si el teléfono ya es de otra clienta, avisa enseguida y ofrece usarla:

![Teléfono repetido: "Usar a …"](capturas/cita-telefono-repetido.png)

Después van el servicio y la empleada (solo activos), la fecha y la hora, el **precio cobrado** (se precarga con el de lista y se puede cambiar: es lo que entra a la caja, no toca el catálogo) y notas opcionales.

![Formulario completo](capturas/cita-formulario.png)

Si se intenta crear con datos faltantes, cada campo muestra su error y el foco va al primero con problemas:

![Errores de validación del alta](capturas/cita-errores.png)

**Crear cita** abre la confirmación con el resumen; recién al confirmar se guarda:

![Confirmación antes de guardar](capturas/cita-confirmar.png)

Una cita **pendiente** se puede editar o reprogramar desde su ficha (**Editar o reprogramar**) o desde la Lista. Si la empleada ya tiene otra cita a menos de 30 minutos, aparece un **aviso** con los datos de la otra cita. Es un aviso, no un bloqueo: hay servicios cortos que entran.

![Ficha de una cita pendiente](capturas/ficha-pendiente.png){.media}
![Editar: aviso de superposición](capturas/cita-editar-superposicion.png){.media}

> **Detrás de escena.**
> - **Búsqueda de clienta en el servidor** con `AbortController`: no se descarga la cartera entera; cada tecla cancela la consulta anterior [5]. El combobox es accesible: `aria-activedescendant`, flechas y Enter [7].
> - **Mismo esquema** `createAppointmentSchema` en el formulario y en la API [2]. Una fecha pasada se rechaza al crear y al reprogramar (el minuto en curso se acepta), calculada en la zona del estudio; al editar, la fecha que la cita ya tenía se acepta aunque haya pasado (`updateAppointmentSchemaFor`, que usan el formulario y la API).
> - **Teléfono único**: `GET /api/clients/lookup` avisa antes de confirmar; la base lo garantiza con `phone_normalized UNIQUE` y la API responde `409` en vez de renombrar a nadie en silencio.
> - **Superposición**: `GET /api/appointments/conflicts` busca citas no canceladas de la misma empleada a menos de 30 min con `round(abs(julianday(a) − julianday(b)) × 1440)`; sin el `round`, 30 minutos exactos daban 29,9999 y contaban como superpuestos. Al editar, la propia cita no cuenta.
> - **Snapshots**: la cita guarda el precio cobrado, el precio de lista y el nombre y teléfono de la clienta al reservar. Cambiar el catálogo después no altera la caja histórica. La diferencia lista − cobrado es el descuento.
> - **Edición condicionada al estado**: `UPDATE … WHERE id = ? AND status = 'pending'`. Si otra pestaña la cerró en el medio, `409`.

# Completar, cancelar y corregir {#completar}

Cada cita pendiente tiene **Completar**, **Editar** y **Cancelar**. Completar es "se prestó y se cobró": pregunta **cómo pagó**. Efectivo entra a la **Caja**; transferencia, a la **Cuenta**.

![Completar: elegir el medio de pago](capturas/completar-medio-de-pago.png)

**Completar** solo aparece desde el día de la cita: una cita de mañana todavía no se puede cobrar ni generar comisión. Cancelar no lleva medio de pago y no cuenta como ingreso.

Una cita cerrada ya no se edita, pero desde su ficha se corrige: **Cambiar medio de pago** (solo completadas) mueve la plata entre Caja y Cuenta, y **Reabrir cita** la vuelve a pendiente y deshace el cobro y la comisión.

![Ficha de una cita completada: cobro, descuento y comisión](capturas/ficha-completada.png){.media}
![Cambiar el medio de pago](capturas/cita-cambiar-pago.png){.media}

El cambio de estado es **optimista**: la fila y las tarjetas cambian al instante, antes de que responda el servidor. Si el servidor falla, se revierte y avisa. Para verlo, en **Herramientas de prueba** (al pie de la Agenda) se activa **Simular error**; mientras está activo, toda la app muestra una franja "Modo prueba":

![Reversión: la cita vuelve a Pendiente y aparece el aviso](capturas/simular-error.png)

> **Detrás de escena.**
> - **Optimista con reversión por cambio inverso** [3]: al confirmar se aplica el cambio a la fila y al resumen (`patchOptimistic`) y se envía el `PATCH`. Si falla, `revertOptimistic` deshace **solo ese cambio** y solo si la fila sigue en pantalla con el estado optimista: no pisa otro cambio en vuelo ni datos recién cargados de otro filtro. Un `409` (otra pestaña ya la cerró) recarga la verdad del servidor en vez de revertir.
> - **El error es real**: "Simular error" envía `?simulateError=true` y la API responde un `500` de verdad desde el manejador central, después de validar el cuerpo. El frontend no finge nada; la reversión recorre el mismo camino que una caída. Se puede reproducir con `curl`.
> - **"Hoy" en la zona del estudio**: `canComplete` compara contra `studioToday()` (America/Argentina/Buenos_Aires) en el cliente y en la API; completar una cita futura devuelve `422`. Un servidor en UTC no cambia el resultado.
> - **Cambio de estado atómico**: un solo `UPDATE … WHERE status = 'pending'` guarda el estado, el medio de pago y copia el `commission_pct` actual de la empleada. Dos pestañas completando la misma cita no pueden pisarse. Triggers en la base exigen que una completada tenga medio de pago y comisión, y que una no completada no los tenga.
> - **La caja agrupa por la fecha de la cita**, no por el día del clic: si se atendió el sábado y se marcó el lunes, el ingreso es del sábado.

# Clientas {#clientas}

La lista muestra todas las clientas (también las creadas al agendar), de a 10 por página, con buscador por nombre o teléfono (con o sin espacios y guiones). Cada fila tiene la cantidad de citas, la cita más reciente ("en 3 días", "hace 5 días") y el total cobrado. Las tarjetas resumen toda la cartera.

![Clientas](capturas/clientas.png)

Tocando el nombre se abre la **ficha**: totales, pendientes y canceladas, y su historial de citas paginado.

![Ficha de la clienta con su historial](capturas/ficha-clienta.png)

> **Detrás de escena.**
> - **Búsqueda y paginado en el servidor**: `GET /api/clients?q=&page=` busca por nombre o por teléfono normalizado; la página y la búsqueda viven en la URL [4]. Las tarjetas salen de `/api/clients/summary`, que suma toda la cartera y no solo la página visible.
> - **La ficha** (`GET /api/clients/:id`) agrega las estadísticas en SQL y reutiliza el listado de citas con `clientId` para el historial.
> - El teléfono identifica a la clienta: editar uno para que choque con otra responde `409` con el nombre de la otra.

# Caja {#caja}

**Caja** tiene arriba el **período** (Día, Semana, Mes —el de entrada— o Rango) y cuatro pestañas que lo comparten: **Resumen**, **Caja y cuenta**, **Gastos** y **Comisiones**. El botón **Registrar gasto** está en todas.

## Resumen {#caja-resumen}

![Resumen del mes](capturas/caja-resumen.png)

La tarjeta grande es la **ganancia** = ingresos − comisiones − gastos, con una barra que muestra en qué se fue cada peso. Debajo: ingresos, citas cobradas, ticket promedio, comisiones y gastos, cada uno **comparado con el período anterior** (verde si mejoró, rojo si empeoró; las comisiones no se pintan, porque más comisión también es más trabajo).

![Resumen de una semana](capturas/caja-semana.png)

Más abajo siguen los gráficos por día, por empleada y por servicio; cómo te pagaron (efectivo y transferencia); la agenda del período (pendientes, canceladas y descuentos); el **punto de equilibrio** (lo que hay que facturar para cubrir los gastos fijos) y la **ganancia por rubro**, siempre visible al final.

![Resumen completo del mes, hasta la ganancia por rubro](capturas/caja-resumen-completo.png){.alta}

> **Detrás de escena.**
> - **El período vive en la URL** (`?periodo=semana&fecha=…`) y lo comparten las cuatro pestañas: cambiar el período no te saca de la pestaña en la que estás [4].
> - **Comparación justa**: si el período está en curso, se compara contra los **mismos días** del anterior (1–15 de marzo contra 1–15 de febrero).
> - **Punto de equilibrio**: gastos fijos ÷ margen de contribución, donde el margen descuenta de cada peso las comisiones y los gastos variables. Por eso los gastos se marcan como fijos o variables.
> - **Ganancia por rubro**: ingresos de los servicios de cada categoría − sus comisiones − los gastos asignados a ese rubro. Los gastos sin rubro (alquiler, luz) van en la fila "Sin rubro".
> - Todo se calcula en **centavos enteros** en la API y se convierte a pesos al final. Los gráficos usan la paleta `--viz-*` validada para daltonismo, con ícono y texto además del color.

## Caja y cuenta {#caja-cuentas}

Dos tarjetas con la plata que **debería haber hoy**: la **Caja** (el efectivo del cajón) y la **Cuenta** (transferencias, banco o billetera). Debajo, los **movimientos** del período: cobros, gastos, pagos de comisión, ajustes por arqueo, retiros y pases, filtrables por cuenta, con entradas, salidas y neto.

![Caja y cuenta](capturas/caja-cuentas.png)

El **arqueo** compara lo que dice el sistema con lo que contaste. Avisa al instante si coincide, si sobra o si falta; al confirmar, el saldo pasa a ser lo contado y la diferencia queda como "Ajuste por arqueo". El primer arqueo sirve de saldo inicial. En la Cuenta, el mismo proceso se llama **Conciliar**.

![Arqueo de Caja: faltan $ 500](capturas/caja-arqueo.png)

Los **retiros** (plata que la dueña saca para ella) y los **pases** entre Caja y Cuenta (depositar el efectivo, sacar cambio) cambian los saldos pero **no la ganancia**: no son gastos. Si se cargó uno mal, se **anula** desde su fila.

![Registrar un retiro](capturas/caja-retiro.png){.media}
![Mover entre Caja y Cuenta](capturas/caja-pase.png){.media}

> **Detrás de escena.**
> - **El saldo es siempre el de hoy**, sin importar el período elegido: cobros de citas completadas con ese medio − gastos activos − pagos de comisión activos + Σ ajustes de arqueo − retiros y pases que salen + pases que entran, todo lo fechado hasta hoy en la zona del estudio. Por eso, un movimiento cargado después de un arqueo con fecha anterior vuelve a mover el saldo contado.
> - **El arqueo calcula lo esperado dentro de la misma transacción que lo guarda**, así nada se cuela entre la lectura y la escritura.
> - **Movimientos paginados en SQL**: un `UNION ALL` de cobros, gastos, pagos, ajustes, retiros y pases, ordenado y paginado en la base, con el resumen de entradas y salidas por cuenta.
> - **Retiros y pases** (migración 4, tabla `cash_transfers`): un `CHECK` de tabla exige que un retiro tenga solo origen y que un pase tenga origen y destino distintos. Anular es baja lógica (`active = 0`).

## Gastos {#caja-gastos}

La pestaña lista los gastos del período, de a 10, con el total, cuánto es fijo y cuánto variable, y cuánto se pagó en efectivo y por transferencia. **Buscar gasto** filtra por concepto o categoría.

![Gastos del período](capturas/caja-gastos.png)

Cada gasto tiene concepto, categoría (sugiere las usadas; una nueva se crea sola), tipo **Fijo** o **Variable**, cómo se pagó (efectivo sale de la Caja, transferencia de la Cuenta), monto, fecha y, opcionales, el **rubro** y la empleada. Mirando un Mes, **Repetir gastos fijos** copia los fijos del mes anterior que falten, con vista previa.

![Registrar un gasto](capturas/caja-gasto-nuevo.png)

> **Detrás de escena.**
> - **Categorías como tabla** (`expense_categories`) con un nombre normalizado único: "insumos" e "Insumos" son la misma. La API recibe el nombre y la busca o la crea.
> - **Eliminar es baja lógica**: el gasto deja de contar pero queda en la lista como "Eliminado".
> - **Repetir fijos** es todo o nada: copia los fijos activos del mes anterior que no estén ya cargados como fijos (por concepto, sin distinguir mayúsculas), con el mismo día ajustado al último del mes si hace falta.

## Comisiones {#caja-comisiones}

La **liquidación** muestra, por empleada, su %, las citas completadas del período, lo facturado, la comisión generada y lo pagado. **A pagar hoy** es todo lo generado menos todo lo pagado, de cualquier período; en rojo con "adelanto" si se le pagó de más.

![Liquidación de comisiones](capturas/caja-comisiones.png)

**Registrar pago** viene con lo que se le debe (editable, por ejemplo una quincena), el medio de pago, la fecha y una nota. Un pago mal cargado se **anula**: queda en la lista como "Anulado" y la deuda vuelve.

![Pago de comisión](capturas/caja-pago-comision.png)

> **Detrás de escena.**
> - **Comisión por cita** = `round(precio_cobrado_cents × commission_pct ÷ 100)` con el % congelado en la cita. El redondeo es por cita, así la liquidación coincide con la suma de sus citas.
> - Las comisiones cuentan en la ganancia al completarse la cita, aunque todavía no se hayan pagado. El pago solo mueve plata de la Caja o la Cuenta.
> - Se le puede pagar a una empleada dada de baja: se le sigue debiendo.

# Cómo está hecho {.parte}

# Arquitectura {#arquitectura}

Monorepo con **pnpm workspaces**:

| Paquete | Qué es |
|---|---|
| `packages/shared` | **Única fuente de validación y tipos**: esquemas Zod 4, tipos inferidos, formato de error y helpers de zona horaria (`studioToday`, `studioNow`). La API lo consume compilado (`dist`). |
| `apps/api` | Express + SQLite con `node:sqlite` (Node ≥ 22.13). Las rutas solo conocen la interfaz `Store`; la implementación es `SqliteStore`. |
| `apps/web` | React 19 + Vite, TanStack Router con rutas declaradas a mano y search params validados con Zod, React Hook Form + `zodResolver`, CSS Modules con tokens. |
| `e2e` | Playwright: flujos, teclado, regresión visual y capturas del manual. |

**Camino de un pedido.** El formulario valida con el esquema de `shared`; si pasa, abre la confirmación; al confirmar, el cliente `apiFetch` envía el pedido (las lecturas y búsquedas, además, con un `AbortSignal`). En la API, `validate.ts` vuelve a validar con el mismo esquema, la ruta llama al `Store` y el `Store` escribe en SQLite dentro de una transacción. Los errores salen siempre con el formato `{ message, issues }`; un JSON mal formado responde `400`, no `500`, y un `500` nunca expone trazas.

**Por qué `Store`.** Las rutas no saben de SQL: la persistencia empezó en un archivo JSON y pasó a SQLite sin tocar las rutas. Si existe el `db.json` viejo y la base está vacía, se importa una vez al arrancar.

# Modelo de datos {#modelo}

Nueve tablas: `services`, `employees`, `clients`, `appointments`, `expense_categories`, `expenses`, `commission_payments`, `balance_checks` y `cash_transfers`. Las citas apuntan a clienta, servicio y empleada; los gastos a su categoría y, opcionalmente, a una empleada; los pagos de comisión a la empleada. Arqueos y retiros/pases no tienen claves foráneas: la "cuenta" es `cash` (Caja) o `transfer` (Cuenta).

| Decisión | Por qué |
|---|---|
| Dinero en **centavos enteros** (`*_cents`) | Elimina los errores de coma flotante; la API habla en pesos y la conversión vive en un solo lugar. |
| **Baja lógica** (`active`) y `ON DELETE RESTRICT` | Nada se borra de la historia; la base impide dejar citas huérfanas. |
| **Snapshots** en la cita | Precio cobrado, precio de lista, nombre y teléfono al reservar; medio de pago y % de comisión al completar. Cambiar el catálogo no altera la caja pasada. |
| **Fechas como texto** en la zona del estudio | `AAAA-MM-DDTHH:mm` ordena bien y no depende de la zona del servidor. |
| `CHECK`, únicos y triggers | La base rechaza estados o categorías fuera de lista, teléfonos repetidos y citas completadas sin medio de pago, aunque el código falle. |
| **Updates condicionados al estado** | Completar, editar, reabrir y cambiar el pago son un solo `UPDATE … WHERE status = …`: sin carreras entre pestañas; si no afecta filas, `409`. |

**Migraciones** con `PRAGMA user_version` en `apps/api/src/db/schema.ts`; nunca se edita una publicada, se agrega una nueva. (1) Modelo inicial. (2) Categorías de gasto como tabla, rubro y empleada en gastos. (3) Caja y cuenta, comisiones y gastos fijos, con triggers para el medio de pago. (4) Retiros y pases (`cash_transfers`).

El diagrama entidad-relación completo y los cálculos de caja están en `docs/MODELO_DATOS.md`.

# Las reglas del proyecto {#reglas}

| # | Regla | Dónde se cumple |
|---|---|---|
| 1 | TypeScript estricto, sin `any` ni `@ts-ignore` | `strict` + `noUncheckedIndexedAccess`; ESLint los marca como error; `pnpm typecheck` en los tres paquetes. |
| 2 | Mismo esquema Zod en formulario y API, mismos mensajes | `packages/shared/src/schemas.ts`; `zodResolver` en la web; `middleware/validate.ts` en la API; los `400` vuelven a los campos con `setError`. |
| 3 | Cambios optimistas con reversión por cambio inverso y aviso | `useAgendaQuery` (`patchOptimistic` / `revertOptimistic`); "Simular error" provoca un `500` real. |
| 4 | Filtros, página, vista y período en la URL; inválido se descarta | `validateSearch` con esquemas Zod y `.catch(undefined)` en cada campo. |
| 5 | Búsquedas con `AbortController`: la respuesta vieja no pisa a la nueva | Abort + secuencia monótona; prueba de carrera con Vitest. |
| 6 | Toda vista con carga, error con reintentar y vacío con acción | `Skeleton` con `aria-busy`, error con "Reintentar", dos tipos de vacío. |
| 7 | Todo con teclado, foco visible, modales con foco atrapado, AA, objetivos ≥ 24 px (44 táctil) | `:focus-visible`, `Modal` con pila e `inert`, grid ARIA en el calendario, contraste verificado en `tokens.css`. |
| 8 | E2E del flujo principal y arranque en un comando | `pnpm dev`; `pnpm test:e2e` con su propia base. |

Además: **toda escritura pasa por `ConfirmDialog`**; borrado lógico; dinero en centavos; "hoy" y "ahora" siempre en la zona del estudio (`studioToday` / `studioNow`), igual en el cliente, la API y el seed.

# Sistema de diseño {#diseno}

Todo lo visual sale de **tokens** (`apps/web/src/styles/tokens.css`) y de los componentes base de `components/ui/`: un único `Button`, una única tabla, un único `StatCards` para Agenda y Caja. En los `.module.css` no hay colores, tamaños de letra, sombras de elevación ni capas sueltas: salen de los tokens. Las medidas de maquetación (anchos de columna, alturas de franja) sí van en px. El catálogo vivo está en `/estilos` (solo en desarrollo).

- **El rojo es solo para errores, acciones destructivas y negativos.** Los estados usan marca (pendiente), éxito (completada) o neutro (cancelada), siempre con ícono y texto.
- **Contraste AA** verificado para cada par texto/fondo, en claro y en oscuro.
- **Responsive** revisado en seis anchos: menú lateral, columna de íconos o menú hamburguesa; tablas que pasan a tarjetas por debajo de 600 px; nada se desplaza hacia el costado a 320 px.
- **Tema oscuro** con `[data-theme="dark"]` sobre los mismos tokens, aplicado antes de dibujar.

# Pruebas y calidad {#pruebas}

| Comando | Qué verifica |
|---|---|
| `pnpm lint && pnpm typecheck` | Estilo y tipos estrictos en los tres paquetes. |
| `pnpm test` | Unitarias con Vitest en `shared`, `api` y `web` (esquemas, cálculos de caja, store, carreras de búsqueda). |
| `pnpm test:e2e` | Playwright con API y base propias (`e2e.db`): flujo principal, reversión optimista, URL inválida, teclado completo, caja, listados paginados, reprogramar con superposición, corregir citas cerradas, tema y navegación por ancho. |
| `pnpm test:visual` | Regresión visual de cada pantalla en escritorio, tablet y celular, y en oscuro (75 capturas), con fecha fija y tolerancia absoluta de 100 píxeles. |
| `pnpm docs:screenshots` | Regenera las capturas de `MANUAL.md`. |

La **integración continua** (GitHub Actions) corre lint, tipos, unitarias y E2E en cada PR desde un clon limpio. La regresión visual no corre en la CI porque las referencias dependen del sistema (fuentes y render de Linux con Chromium).

# Uso de IA {#ia}

El proyecto se desarrolló con asistencia de IA y lo declara: `AGENTS.md` (instrucciones para cualquier agente), `CLAUDE.md` y `docs/USO_DE_IA.md`, que registra las correcciones hechas a propuestas de la IA (por ejemplo, npm → pnpm, React Router → TanStack Router, el calendario en celdas de grilla). Las decisiones las toma una persona: el agente propone, implementa y verifica. Los commits no llevan coautoría de la IA.
