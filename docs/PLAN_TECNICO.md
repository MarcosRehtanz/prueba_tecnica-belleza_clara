# Plan técnico — Mini-ERP para estudios de estética (MVP)

**Stack:** monorepo con **pnpm workspaces**.

| Paquete | Tecnología |
|---|---|
| `apps/web` | React + Vite + TypeScript |
| `apps/api` | Node.js + Express + TypeScript |
| `packages/shared` | Esquemas Zod y tipos compartidos |
| `e2e/` | Playwright |

---

## 1. Alcance

### MVP

- **Servicios:** alta, edición y baja lógica (nombre, categoría, precio, activo). **Sin duración** (decisión de producto: la duración real depende de cada clienta).
- **Empleadas:** alta, edición y baja lógica (nombre, especialidad opcional, comisión %, activa).
- **Clientas:** se crean a demanda desde la cita o a mano; teléfono único (aviso antes de confirmar si ya es de otra); ficha con historial paginado (F17).
- **Agenda de citas (flujo principal):**
  - crear cita (clienta existente o nueva, servicio, empleada, fecha/hora, precio cobrado, notas);
  - cambiar estado (`pending` → `completed` / `cancelled`) con actualización optimista; al completar se elige el medio de pago (efectivo → Caja, transferencia → Cuenta);
  - vistas Lista / Día / Semana / Mes; filtrar por búsqueda, estado, categoría, fecha y página;
  - ver el resumen de caja de lo que se está mostrando;
  - editar o reprogramar una cita pendiente, reabrir una cerrada y corregir su medio de pago; completar solo desde el día de la cita; aviso de citas de la misma empleada a menos de 30 min (F17).
- **Caja:** ingresos de citas completadas − gastos activos; alta, edición y baja lógica de gastos.
- **Caja y cuenta, comisiones y análisis (F15):** pantalla Caja por período (día / semana / mes / rango, en la URL) comparada con el período anterior, con pestañas Resumen (ganancia = ingresos − comisiones − gastos, ticket promedio, cobros por medio, pendientes/canceladas/descuentos, punto de equilibrio, por empleada, servicio y rubro), Caja y cuenta (saldos, arqueo/conciliación, movimientos), Gastos (fijos/variables, medio de pago, repetir fijos del mes anterior) y Comisiones (liquidación, pagos y anulación).
- **Retiros y pases entre Caja y Cuenta (F17):** retiros de la dueña y movimientos entre Caja y Cuenta, con anulación; mueven saldos, no la ganancia.
- **Operación (F17):** respaldo de la base (`pnpm db:backup`), integración continua (lint, tipos, tests y E2E) y arranque en un clon limpio.

### PosMVP

- Portal público de reservas para clientas.
- Roles de usuario / login de empleadas.
- Control avanzado de inventario de insumos.
- Alquiler de box; pagos mixtos; exportación para el contador y tope de monotributo; horario de apertura y cierre configurable.

---

## 2. Arquitectura del monorepo

```text
prueba_tecnica-belleza_clara/
├── package.json              # Scripts raíz: dev, typecheck, lint, test, test:e2e, docs:screenshots
├── pnpm-workspace.yaml       # apps/*, packages/*, e2e
├── tsconfig.base.json        # strict + noUncheckedIndexedAccess
├── packages/
│   └── shared/               # Contratos y validaciones compartidas (se consume compilado: dist/)
│       └── src/
│           ├── schemas.ts    # Esquemas Zod, búsqueda de la agenda, zona horaria del estudio
│           ├── types.ts      # Tipos inferidos con z.infer<>
│           ├── errors.ts     # Formato de error { message, issues } + helpers
│           └── index.ts      # Exportaciones públicas del paquete
├── apps/
│   ├── api/                  # Backend Express
│   │   ├── data/seed.json    # Datos iniciales (offsets de días contra "hoy")
│   │   ├── data/belleza.db   # Base SQLite (se crea al primer arranque; gitignorada)
│   │   ├── scripts/          # seed.ts (genera seed.json), backup.ts (pnpm db:backup)
│   │   └── src/
│   │       ├── index.ts      # App + manejador central de errores (400 JSON roto, 500 sin trazas)
│   │       ├── store.ts      # Interfaz `Store`, seed y lectura del db.json anterior
│   │       ├── db/schema.ts  # Esquema SQL + migraciones (PRAGMA user_version)
│   │       ├── db/sqliteStore.ts # SqliteStore: node:sqlite, FK, únicos, CHECK, transacciones
│   │       ├── routes.ts     # /api/services, /employees, /clients, /expenses, /cash, /commissions, /commission-payments, /appointments
│   │       └── middleware/validate.ts
│   └── web/                  # Frontend React
│       └── src/
│           ├── api/          # Cliente fetch con AbortSignal → ApiError tipado
│           ├── hooks/        # useAgendaQuery (abort + secuencia + optimista), useCatalog, useCaja
│           ├── components/   # Modal, ConfirmDialog, StatusChangeDialog, ChoiceGroup, PaymentMethodField, ExpenseForm, Field, ClientSearch, MoneyInput, calendar/, estados
│           ├── utils/        # calendar, period (períodos de Caja y comparación), money, nav
│           └── routes/       # agenda, agenda.nueva, agenda.cita, servicios, empleadas, clientas, clientas.ficha, caja (+ caja.cuentas, caja.gastos, caja.comisiones)
├── e2e/                      # Playwright: flujo principal, teclado, caja, listados, MVP, regresión visual, capturas del manual
├── .github/workflows/ci.yml  # CI: lint, tipos, tests y E2E (sin regresión visual)
├── README.md
└── MANUAL.md                 # Manual para usuaria no técnica
```

**Comando único:** `pnpm dev` en la raíz levanta `apps/api` (puerto `3001`) y `apps/web` (puerto `5173`, con proxy `/api` → `3001`) en paralelo.

---

## 3. Modelo de datos y endpoints

### Entidades (`packages/shared`)

- **Service:** `id`, `name`, `category`, `price`, `active`
- **Employee:** `id`, `name`, `specialty?`, `commissionPct` (entero 0–100, default 0), `active`
- **Client:** `id`, `name`, `phone`
- **Appointment:** `id`, `clientId`, `clientName`, `clientPhone`, `serviceId`, `employeeId`, `dateTime` (`AAAA-MM-DDTHH:mm`, hora del estudio), `status` (`"pending" | "completed" | "cancelled"`), `precioCobrado` (snapshot), `listPrice?` (precio de lista al reservar), `paymentMethod?` y `commissionPct?` (solo en completadas, congelados al completar), `notes?`
- **ExpenseCategory:** `id`, `name` (única sin distinguir mayúsculas/espacios)
- **Expense:** `id`, `concept`, `categoryId` → ExpenseCategory (la API recibe el nombre y la busca o crea), `serviceCategory?` (rubro), `employeeId?` → Employee, `amount`, `date`, `kind` (`variable` | `fixed`), `paymentMethod` (`cash` | `transfer`), `active`
- **CommissionPayment:** `id`, `employeeId` → Employee, `amount` (> 0), `date`, `paymentMethod`, `notes?`, `active` (anulado = `false`)
- **BalanceCheck** (arqueo / conciliación): `id`, `account` (`cash` = Caja, `transfer` = Cuenta), `date`, `createdAt`, `expected`, `counted`, `difference`, `notes?`
- **CashTransfer** (F17): `id`, `kind` (`withdrawal` = retiro de la dueña, `transfer` = pase entre cuentas), `from`, `to?` (solo en pases, distinta de `from`), `amount` (> 0), `date`, `notes?`, `active` (anulado = `false`)
- Modelo relacional, migraciones y cálculos (saldo, arqueo, comisión, punto de equilibrio): [`MODELO_DATOS.md`](MODELO_DATOS.md).

### Reglas de campos y listado (acordadas 26/12/2026, revisadas 28/12/2026; las codifica `packages/shared`)

| Ítem | Regla |
|---|---|
| Zona horaria | "Hoy" y "ahora" se calculan en la zona del estudio (`STUDIO_TIME_ZONE = America/Argentina/Buenos_Aires`), igual en cliente, API y seed: un servidor en UTC no rechaza citas válidas |
| Horario del calendario | Fijo 9:00–20:00 en franjas de 30 min (`daySlots()` en `apps/web/src/utils/calendar.ts`). Parametrizarlo queda pendiente (configuración del estudio). Varias citas en la misma franja se apilan: la fila crece |
| Categoría de servicio | Enum cerrado `PELO, UNAS, FACIALES, DEPILACION, MAQUILLAJE, CORPORAL` (etiquetas en español). Obligatoria. Filtrable en la agenda vía el servicio de cada cita |
| Textos obligatorios | Se recortan espacios ANTES de medir: un nombre de solo espacios no pasa |
| Nombre de clienta | 2–80 caracteres; error: *"El nombre de la clienta debe tener al menos 2 caracteres"* |
| Teléfono | 6–20 caracteres en total (el `+` cuenta); dígitos, espacios comunes y guiones, `+` inicial opcional. **Único por clienta**: un teléfono de otra clienta responde `409` (no se renombra a nadie en silencio) |
| Fecha/hora de cita | Formato `AAAA-MM-DDTHH:mm`; **al crear se rechaza una fecha pasada** (el minuto en curso se acepta); cambiar el estado de una cita pasada sí está permitido |
| Notas | Opcionales, máximo 500 caracteres |
| Montos (precio, precio cobrado, gasto) | ≥ 0 y hasta 2 decimales (validado con tolerancia de coma flotante: `19,99` es válido). En la UI son obligatorios: un campo vacío muestra error, no guarda $0 |
| Precio cobrado | En la UI se precarga con el precio del servicio y es editable. En la API es opcional: si no viene, se usa el precio vigente del servicio |
| Servicio | Nombre 2–60; precio según "Montos"; sin duración |
| Empleada | Nombre 2–60; especialidad opcional, y si se completa 2–60 |
| Cambio de estado | `PATCH` solo acepta `completed` o `cancelled`, y solo desde `pending` (`409` si no) |
| Orden del listado | `dateTime` descendente (más recientes primero) |
| Paginación | `page` default 1; `limit` default 10, máximo 50. El calendario recorre todas las páginas del período |
| Resumen de caja | Siempre de **lo que se ve**: en Lista, el conjunto filtrado; en Día/Semana/Mes, el período mostrado |
| Filtros | `q` hasta 100 caracteres (vacío = no enviado), `estado`, `categoria`; `fecha` filtra un día en Lista y es el **ancla** (no filtro) en el calendario. Un valor inválido en la URL se descarta en vez de romper la pantalla |
| Sumas de dinero | Redondeadas a centavos en la API |
| Medio de pago (F15) | Al completar es obligatorio (`cash` → Caja, `transfer` → Cuenta; la UI propone efectivo); al cancelar no se acepta. Un medio por cita |
| Comisión (F15) | `commissionPct` de la empleada: entero 0–100. Se congela en la cita al completarla; comisión por cita redondeada al centavo |
| Gastos (F15) | `kind` fijo/variable (default variable) y `paymentMethod` (default efectivo). Repetir fijos: copia los fijos activos del mes anterior que no estén ya en el mes (por concepto, sin distinguir mayúsculas) con el mismo día, ajustado al último día si el mes es más corto |
| Pagos de comisión y arqueos (F15) | Pago: monto > 0, nota hasta 200; anular es baja lógica. Arqueo: contado ≥ 0, nota hasta 200, siempre con fecha de hoy del estudio |
| Editar cita (F17) | Solo una cita `pending` (`409` si no). Cambian servicio, empleada, fecha y hora (no pasada, igual que al crear), precio cobrado y notas; la clienta no. Se puede conservar un servicio o empleada dados de baja, no elegir uno inactivo. Otro servicio toma su precio de lista actual; el mismo conserva el de la reserva |
| Completar (F17) | Solo si la cita es de hoy o anterior en la zona del estudio (`canComplete`); si no, `422` con *"Solo se puede completar una cita de hoy o de días anteriores."* |
| Reabrir y medio de pago (F17) | Reabrir: completada o cancelada → `pending`, borra medio de pago y comisión. Cambiar medio de pago: solo en completadas. Si la cita no está en el estado esperado, `409` |
| Superposición (F17) | Aviso, no bloqueo: otra cita no cancelada de la misma empleada a menos de 30 min (`OVERLAP_WINDOW_MIN`, diferencia en minutos redondeada). Al editar, la propia cita no cuenta |
| Teléfono repetido (F17) | El alta avisa antes de confirmar si el teléfono (≥ 6 dígitos) ya es de otra clienta y ofrece usarla |
| Retiros y pases (F17) | Monto > 0, fecha, nota hasta 200. Retiro: solo origen. Pase: origen y destino distintos. Anular es baja lógica. No cambian la ganancia |
| Período de Caja (F15) | `periodo` (`dia`/`semana`/`mes`/`rango`, default mes), `fecha` (ancla), `desde`/`hasta` (solo rango) en la URL; inválidos se descartan. Si el período está en curso, se compara contra los mismos días transcurridos del anterior |

### Endpoints (`apps/api`)

| Método | Ruta | Descripción |
|---|---|---|
| `GET` | `/api/health` | Estado del servidor |
| `GET` / `POST` / `PUT :id` | `/api/services` | Listar (`?q=&page=&limit=`, paginado) / crear / editar servicios |
| `GET` | `/api/services/options` | Servicios activos, sin paginar (formularios) |
| `GET` / `POST` / `PUT :id` | `/api/employees` | Listar (`?page=&limit=`, paginado; activas primero) / crear / editar empleadas |
| `GET` | `/api/employees/options` | Empleadas activas, sin paginar (formularios) |
| `GET` / `POST` / `PUT :id` | `/api/clients` | Listar con historial (`?q=&page=&limit=`, paginado; busca por nombre o teléfono) / crear / editar clientas; `409` si el teléfono es de otra |
| `GET` | `/api/clients/summary` | Totales de toda la cartera (clientas, con citas, citas, total cobrado) |
| `GET` | `/api/clients/lookup?phone=` | `{ client }`: la clienta que ya tiene ese teléfono, o `null` (también con menos de 6 dígitos) (F17) |
| `GET` | `/api/clients/:id` | Ficha de clienta con su historial agregado; `404` si no existe (F17) |
| `GET` / `POST` / `PUT :id` / `DELETE :id` | `/api/expenses` | Gastos con categoría, tipo, medio de pago, rubro y empleada opcionales; `GET` acepta `?desde=&hasta=&q=&page=&limit=` y devuelve la página con `summary` (totales del filtro); `DELETE` es baja lógica; `422` si la empleada no existe o (al asignarla) está inactiva |
| `GET` | `/api/expenses/copy-fixed?month=` | Vista previa: los gastos fijos que copiaría el POST (misma regla) |
| `POST` | `/api/expenses/copy-fixed` | `{ month: "AAAA-MM" }`: repite los gastos fijos del mes anterior que falten (todo o nada); devuelve los creados |
| `GET` | `/api/expense-categories` | Categorías de gasto con su uso (sugerencias del formulario) |
| `GET` | `/api/cash/summary?fecha=&desde=&hasta=` | Resultado del período: ingresos, comisiones, gastos (por tipo), ganancia, ticket promedio, cobros por medio, pendientes/canceladas/descuentos, punto de equilibrio, `byRubro`, `byEmployee`, `byService`; `400` si una fecha está mal formada |
| `GET` | `/api/cash/accounts` | Saldo de hoy de Caja y Cuenta con su último arqueo |
| `GET` | `/api/cash/movements?desde=&hasta=&account=&page=&limit=` | Cobros, gastos, pagos de comisión, ajustes por arqueo, retiros y pases (estos con `transferId` para anularlos) del período, con signo; paginado en SQL (`UNION ALL`) con entradas/salidas por cuenta en `summary` |
| `POST` | `/api/cash/checks` | Arqueo/conciliación `{ account, counted, notes? }` con fecha de hoy; guarda esperado y contado |
| `POST` | `/api/cash/transfers` | Retiro o pase `{ kind, from, to?, amount, date, notes? }` (F17) |
| `DELETE` | `/api/cash/transfers/:id` | Anula un retiro o pase (baja lógica); `404` si no existe (F17) |
| `GET` | `/api/commissions?desde=&hasta=` | Liquidación por empleada (generado y pagado en el período, a pagar hoy) y totales |
| `GET` / `POST` / `DELETE :id` | `/api/commission-payments` | Pagos de comisión (`GET` con `?desde=&hasta=&page=&limit=`, paginado); `422` si la empleada no existe; `DELETE` anula (baja lógica) |
| `GET` | `/api/appointments?q=&estado=&categoria=&fecha=&desde=&hasta=&clientId=&page=&limit=` | Devuelve `{ items, total, page, totalPages, summary }`; `clientId` da el historial de una clienta (F17) |
| `GET` | `/api/appointments/conflicts?employeeId=&dateTime=&excludeId=` | Citas no canceladas de esa empleada a menos de 30 min (aviso de superposición) (F17) |
| `GET` | `/api/appointments/:id` | Ficha de la cita (`404` si no existe) |
| `POST` | `/api/appointments` | Crear cita (clienta existente por `clientId` o nueva por nombre+teléfono) |
| `PATCH` | `/api/appointments/:id/status` | Cambiar estado `{ status, paymentMethod? }` (`paymentMethod` obligatorio al completar, prohibido al cancelar); acepta `?simulateError=true` para forzar un `500`; `422` al completar una cita futura |
| `PUT` | `/api/appointments/:id` | Editar o reprogramar una cita pendiente `{ serviceId, employeeId, dateTime, precioCobrado, notes? }`; `409` si no está pendiente (F17) |
| `POST` | `/api/appointments/:id/reopen` | Completada o cancelada → pendiente (borra medio de pago y comisión); `409` si ya estaba pendiente (F17) |
| `PATCH` | `/api/appointments/:id/payment` | Corregir el medio de pago `{ paymentMethod }` de una cita completada; `409` si no lo está (F17) |

Un cuerpo JSON mal formado responde `400` con el formato estándar (no `500`). Todo listado paginado responde `{ items, total, page, totalPages }` (máximo 50 por página; una página que no existe devuelve la última).

---

## 4. Cómo se cumple cada punto del núcleo obligatorio

### Reglas de interacción obligatorias (aplican a toda pantalla con datos)

1. **Consulta primero.** La pantalla muestra el listado por defecto; no abre ningún formulario vacío al entrar.
2. **Habilitar para escribir.** Agregar, editar o borrar siempre empieza con un **botón** explícito (*Nuevo…*, *Editar*, *Eliminar*) que revela el formulario o dispara la acción. Nunca hay campos editables sueltos esperando escritura.
3. **Confirmación modal.** Toda escritura (alta, edición, baja, cambio de estado) se confirma con un **modal** que resume lo que se va a guardar (`ConfirmDialog`); mientras se guarda, "Confirmar" queda deshabilitado (sin doble envío). En acciones optimistas (cambio de estado de cita, punto [3]) el orden es: clic → modal → confirmar → recién ahí update optimista + `PATCH`. El interruptor de simulación vive plegado en *"Herramientas de prueba"* al pie de la Agenda, se guarda solo en la pestaña (`sessionStorage`), aplica a la lista y a la ficha, y mientras está activo toda la app muestra una franja de aviso.
4. **Campos obligatorios visibles.** Todo formulario declara qué campos son requeridos: leyenda *"Los campos marcados con * son obligatorios"* arriba y asterisco rojo en cada etiqueta obligatoria (`Field required`). El asterisco es decorativo (`aria-hidden`) y se anuncia "obligatorio" a lectores de pantalla; no depende solo del color [7]. En citas, todos los campos son obligatorios salvo **notas** (la clienta, vía el buscador o nombre+teléfono). Lo que la UI marca como obligatorio, el esquema lo exige.

### 1. TypeScript estricto en cliente y servidor (sin `any` ni `@ts-ignore`)

- `tsconfig.base.json` con `"strict": true`.
- `pnpm typecheck` corre `tsc --noEmit` en `shared`, `api` y `web`.
- ESLint con `@typescript-eslint/no-explicit-any: "error"` y `@typescript-eslint/ban-ts-comment: "error"`.

### 2. Mismo esquema de validación entre formulario y API

- `packages/shared/src/schemas.ts` define `createAppointmentSchema` con mensajes en español (p. ej. *"El nombre de la clienta debe tener al menos 2 caracteres"*).
- **Web:** los formularios usan **React Hook Form** con `zodResolver(createAppointmentSchema)`, así validan con el mismo esquema antes de enviar.
- Los errores `400` del servidor se cargan en los campos con `setError`, de modo que se ven igual vengan del cliente o de la API.
- **API:** valida `req.body` con el mismo esquema y responde `400` con el mismo mensaje.
- **Demostración:** un `curl` que salta el formulario recibe el mismo error del servidor.

### 3. Actualización optimista con reversión y aviso

- Al cambiar el estado de una cita, la fila y el resumen de caja se actualizan al instante.
- Si `PATCH /api/appointments/:id/status` falla (500 o red), se restaura el estado previo de la cita y del resumen, y se muestra un aviso de error.
- La reversión deshace **solo ese cambio** (cambio inverso sobre el resumen) y solo si la fila sigue en pantalla: no pisa otro optimista en vuelo ni datos recién cargados de otro filtro. Un `409` (la cita ya estaba cerrada) recarga la verdad del servidor en vez de revertir.
- **Cómo provocar el fallo:** *"Herramientas de prueba"* → *"Simular error al guardar cambios de estado"* al pie de la Agenda, que envía `?simulateError=true`. El `500` lo produce la API por el manejador de errores central (HTTP real, store intacto); el frontend no finge promesas rechazadas, así que la reversión ejercita la misma ruta que una caída verdadera. Se valida el cuerpo **antes** de simular. Reproducible con `curl` sin la UI.

### 4. Filtros y página en la URL

- `q`, `estado`, `categoria`, `fecha`, `view` y `page` viven en los search params tipados de TanStack Router y se validan al cargar con `validateSearch` + `agendaSearchSchema` (cada campo inválido se descarta con `catch`; la API valida con `appointmentFiltersSchema`).
- Cambiar un filtro actualiza la URL y vuelve a la página 1 (`/agenda?view=lista&q=maria&estado=pending&page=2`). "Volver" desde la ficha o el alta restaura la vista (`from` como search param).
- Pegar la URL en otra pestaña o usar **Atrás** reconstruye los mismos filtros y resultados.

### 5. Búsqueda que descarta respuestas viejas

- Cada cambio de filtros hace `fetch(..., { signal })`; la request anterior se cancela con `controller.abort()` y se ignora el `AbortError`.
- Además, una **secuencia monótona** descarta cualquier respuesta que llegue después de una consulta más nueva (por si el abort no llegó a tiempo).
- **Prueba automatizada:** `apps/web/src/hooks/useAgendaQuery.race.test.tsx` (Vitest + jsdom) con un fetcher inyectable: la consulta A tarda y la B responde antes; se verifica que queda B aunque A llegue después.

### 6. Estados de carga, error y vacío

- **Carga:** skeleton o spinner con `aria-busy="true"`.
- **Error:** mensaje claro con botón **"Reintentar"**.
- **Vacío:** distingue *"Todavía no hay citas cargadas."* (con "Crear la primera cita") de *"Ninguna cita coincide con los filtros."* (con **"Limpiar filtros"**, que conserva la vista); en el calendario, igual por período. Una cita inexistente muestra *"Esta cita no existe o fue eliminada."* (sin "Reintentar").

### 7. Flujo principal usable solo con teclado

- Todos los `<input>` y `<select>` tienen `<label htmlFor>`; los errores usan `aria-invalid` y `aria-describedby`.
- Foco visible con `:focus-visible` en botones, enlaces y campos.
- Solo elementos nativos interactivos (`<button>`, `<a>`): `Tab`, `Enter` y `Space` funcionan en todo el flujo.
- Modales: foco atrapado, fondo inerte, `Escape` cierra solo el de arriba de la pila y el foco vuelve al activador.
- Calendario: patrón ARIA grid con foco itinerante (una sola parada de `Tab`, flechas entre celdas); el estado de cada cita se muestra con ícono además del color.
- Buscador de clientas: combobox con etiqueta, `aria-activedescendant` y opciones con `id`.

### 8. Prueba E2E y arranque con un comando

- `playwright.config.ts` levanta una API (puerto `3101`, base `e2e.db` recreada en cada corrida) y una web (puerto `5174`) **propias**: los tests no ensucian la demo de `pnpm dev`.
- `pnpm test:e2e` ejecuta: flujo principal (alta → lista → filtros/URL → completar → caja), reversión optimista, gasto → balance, URL inválida, citas superpuestas y resumen del período, teclado completo, modales (foco/Escape) y navegación con flechas en el calendario; y (F17, `mvp.spec.ts`) reprogramar con aviso de superposición, corregir una cita cerrada, teléfono repetido, ficha de clienta y retiro con anulación. La CI los corre en cada PR desde un clon limpio.
