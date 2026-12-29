# Roadmap de desarrollo

Orden de construcción del MVP. Cada fase depende de las anteriores y termina con un criterio verificable ("Listo cuando").
Los números entre corchetes indican qué punto del núcleo obligatorio cubre cada tarea (ver [`PLAN_TECNICO.md`](PLAN_TECNICO.md), sección 4).

```text
F0 Fundaciones ─► F1 Shared ─► F2 API ─► F3 Web base ─┬─► F4 Catálogos
                                                      └─► F5 Listado ─► F6 Crear cita ─► F7 Estado optimista
                                                                                              │
                         F10 Cierre ◄─ F9 Documentación ◄─ F8 E2E + accesibilidad ◄───────────┘
```

---

## F0 · Fundaciones ✅

- [x] Plan técnico y alcance (`docs/PLAN_TECNICO.md`).
- [x] Monorepo con pnpm workspaces (`apps/*`, `packages/*`, `e2e`).
- [x] `tsconfig.base.json` estricto. [1]
- [x] ESLint que rechaza `any`, `@ts-ignore`, `@ts-nocheck` y `@ts-expect-error`. [1]
- [x] Repositorio remoto privado.

**Listo cuando:** `pnpm lint` y `pnpm typecheck` corren sin errores.

---

## F1 · `packages/shared` — contratos ✅

- [x] Paquete `@belleza-clara/shared` con `typecheck` y exportaciones para `api` y `web`.
- [x] Esquemas Zod con mensajes en español: [2]
  - [x] `serviceSchema` / `createServiceSchema` (nombre, categoría, precio, activo; sin duración desde F4).
  - [x] `employeeSchema` / `createEmployeeSchema` (nombre, especialidad).
  - [x] `appointmentSchema` / `createAppointmentSchema` (clienta, teléfono, servicio, empleada, fecha/hora, notas).
  - [x] `appointmentStatusSchema` y `updateStatusSchema`.
  - [x] `appointmentFiltersSchema` (`q`, `estado`, `categoria`, `fecha`, `desde`/`hasta`, `page`, `limit`) con valores por defecto y coerción desde strings de la URL; `agendaSearchSchema` para la URL de la web. [4]
- [x] Tipos con `z.infer<>` y tipo de respuesta paginada `{ items, total, page, totalPages, summary }`.
- [x] Formato estándar de error de la API (`{ message, issues }`), compartido por cliente y servidor. [2]
- [x] Tests unitarios de los esquemas (casos válidos e inválidos, mensajes exactos).

**Listo cuando:** `api` y `web` importan los esquemas y los tipos sin duplicar nada.

---

## F2 · `apps/api` — servidor ✅

- [x] Express + TypeScript, `dev` con recarga en caliente, puerto `3001`.
- [x] `GET /api/health`.
- [x] Persistencia en archivo JSON detrás de una interfaz `Store` con datos iniciales: servicios, empleadas y ~20 citas variadas.
- [x] Middleware `validate(schema)` que usa los esquemas de `shared` y responde `400` con el formato estándar. [2]
- [x] Servicios: `GET` y `POST /api/services`.
- [x] Empleadas: `GET` y `POST /api/employees`.
- [x] Citas:
  - [x] `GET /api/appointments` con búsqueda (`q` por clienta), filtros por estado y empleada, paginación y `summary` (ingresos de completadas). [4]
  - [x] `POST /api/appointments`: verifica que existan el servicio y la empleada, y guarda `priceSnapshot`.
  - [x] `PATCH /api/appointments/:id/status`: transiciones válidas solo desde `pending`; `404` si no existe.
  - [x] `?simulateError=true` devuelve `500` en el `PATCH`. [3]
- [x] Manejador de errores centralizado (sin filtrar trazas al cliente).
- [x] Tests de integración de los endpoints (validación `400`, filtros, `summary`, transiciones).

**Listo cuando:** un `curl` con un cuerpo inválido recibe el mismo mensaje que mostraría el formulario. [2]

---

## F3 · `apps/web` — base ✅

- [x] Vite + React + TypeScript, puerto `5173`, proxy `/api` → `3001`.
- [x] `eslint-plugin-jsx-a11y` activo sobre `apps/web` (regla de peer en `pnpm-workspace.yaml` para ESLint 10). [7]
- [x] `pnpm dev` en la raíz levanta API y web juntas. [8]
- [x] TanStack Router con rutas tipadas; layout con navegación: **Agenda**, **Servicios**, **Empleadas**.
- [x] Cliente HTTP tipado (`api/client.ts`) que acepta `AbortSignal` y convierte las respuestas de error en un `ApiError` tipado. [5]
- [x] Formularios con React Hook Form + `@hookform/resolvers/zod` (esquemas de `shared`). [2]
- [x] Componente `Field` reutilizable: `<label htmlFor>`, `aria-invalid` y `aria-describedby` conectados al error de React Hook Form. [7]
- [x] Estilos base: tipografía, colores, `:focus-visible` notorio y componentes de formulario accesibles (`<label htmlFor>`, `aria-invalid`, `aria-describedby`). [7]
- [x] `styles/tokens.css` con la paleta A del prototipo + componente `<Icon>` (SVG inline, `aria-hidden`, `currentColor`) + favicon; nada de emojis en UI ni manual. [7]
- [x] Componentes de estado reutilizables: `Loading` (`aria-busy`), `ErrorState` (con **Reintentar**), `EmptyState`. [6]
- [x] Sistema de avisos (toasts) con `aria-live`. [3]

**Listo cuando:** la app navega entre las tres secciones solo con teclado.

---

## F4 · Catálogos: servicios y empleadas ✅

- [x] Listado de servicios con estados de carga, error y vacío. [6]
- [x] Formulario de alta de servicio validado con el esquema compartido. [2]
- [x] Listado de empleadas con estados de carga, error y vacío. [6]
- [x] Formulario de alta de empleada validado con el esquema compartido. [2]

**Listo cuando:** se puede cargar un servicio y una empleada nuevos y aparecen en el formulario de citas.

---

## F4b · Agenda: vista calendario (Día/Semana/Mes) ✅

Decisiones del producto (2026-12-28): el modelo no tiene duración → las citas se
posicionan por su `dateTime` como bloques compactos de altura fija; **Semana** es
la vista predeterminada; el click en una cita abre una **página de detalle
dedicada** (`/agenda/cita/$id`).

- [x] Contrato: `desde`/`hasta` (rango de fechas reales) en `appointmentFiltersSchema` compartido; API filtra `dateTime` por rango; `GET /api/appointments/:id` para la ficha. [2]
- [x] Conmutador de vista `Lista | Día | Semana | Mes` sincronizado a la URL (`view`, `fecha`) junto a los filtros existentes; atrás/adelante restaura. Predeterminada: **Semana**. [4]
- [x] Semana (default): rejilla 7 días × franjas 9–20 h, hoy resaltado, flechas ‹ › y botón Hoy; Día: columna horaria; Mes: grilla mensual con chips por cita. Clic en hueco → `/agenda/nueva?fecha=&hora=` precargados.
- [x] Ficha `/agenda/cita/$id`: datos completos + acciones Completar/Cancelar con el mismo flujo optimista de la lista (click → confirmar → optimista → revertir). [3]
- [~] Accesibilidad: `role="grid"`/`gridcell`, celdas y chips con `aria-label` descriptivos, foco visible nativo. Roving focus con flechas ←→↑↓ queda como mejora registrada (Tab lineal ya recorre toda la rejilla). [7]
- [x] Estados carga/error/vacío por período en las tres vistas. [6]

**Listo cuando:** abro `/agenda?view=mes&fecha=2026-12-28` desde otra pestaña y veo exactamente ese mes, y puedo recorrerlo solo con teclado.

---

## F5 · Agenda: listado, filtros y búsqueda ✅ (implementado en `de43e06`; los employeeId del plan original se reemplazaron por categoria+fecha)

- [x] Filtros `q`, `estado`, `categoria`, `fecha` y `page` como search params tipados, validados en la ruta con `validateSearch` + schema compartido (`agendaSearchSchema`). [4]
- [x] Cambiar un filtro resetea `page`; atrás/adelante restauran la vista exacta (test e2e). [4]
- [x] `useAgendaQuery`: AbortController + secuencia monótona anti-respuestas-fuera-de-orden. [5]
- [x] Búsqueda debounceada (idle/rAF) que escribe la URL recién al asentarse.
- [x] Tabla con clienta+teléfono, servicio/empleada anotados por la API, fecha/hora local, estado, precioCobrado y paginación accesible.
- [x] Tarjetas de resumen sobre el conjunto filtrado (se mueven con el optimista).
- [x] Estados: [6]
  - [x] carga (skeleton solo sin datos en pantalla; `aria-busy` informativo durante el refetch);
  - [x] error con **Reintentar**;
  - [x] vacío sin datos con acción "Crear la primera cita";
  - [x] vacío por filtro + **Limpiar filtros**;

**Listo cuando:** pegar una URL con filtros en otra pestaña muestra exactamente el mismo listado. ✔ verificado por e2e

---

## F6 · Agenda: crear cita ✅ (modal full-screen desde F4b/post-fixes; deep link /agenda/nueva conservado)

- [x] Buscador de clientas con sugerencias (existente o "+ Nueva clienta"), servicio/empleada solo activos, fecha+hora, notas. [7]
- [x] `zodResolver` sobre el schema compuesto que delega en `createAppointmentSchema` (mismos mensajes que la API). [2] [7]
- [x] `ISSUE_FIELD_MAP` espeja issues de la API a los controles reales (dateTime → fecha/hora). [2]
- [x] Precio precargado del servicio, editable como snapshot `precioCobrado`; sin duración (decisión de producto).
- [x] Toast de éxito, modal cerrado y ambas vistas (lista/calendario) refrescadas.

**Listo cuando:** se puede crear una cita de punta a punta sin usar el mouse. [7]

---

## F7 · Agenda: cambio de estado optimista ✅

- [x] Botones por fila pendiente y en la ficha de cita. [7]
- [x] Click → modal confirmar → optimista simultáneo de fila + summary (lista y calendario). [3]
- [x] Reversión total (snapshot) + toast "se revirtió", probada e2e con simulación y real. [3]
- [~] El modal de confirmación se cierra al confirmar (no hay doble dispatch); `disabled` explícito queda menor — la API responde 409 ante re-intento.
- [x] Toggle al pie de Agenda, persistido en localStorage, dispara `?simulateError=true` (500 real, store intacto). [3]

**Listo cuando:** con el interruptor activo, completar una cita la muestra completada un instante, vuelve a pendiente y aparece el aviso.

---

## F8 · E2E y recorrido de accesibilidad ✅ (parcial: revisión manual de lector de pantalla pendiente)

- [x] Paquete `e2e` con Playwright; `webServer` levanta API+web en un comando (`pnpm test:e2e`). [8]
- [x] Seed determinista materializado contra "hoy"; tests con sufijos únicos por corrida (idempotencia sobre el store compartido).
- [x] `flujo-principal.spec.ts`: alta con clienta nueva vía buscador, filtros↔URL, completar→caja, gasto→balance. [8]
- [x] En cambio de enfoque: prueba unitaria con fetcher inyectable (`useAgendaQuery.race.test.tsx`) — simula A lenta/B rápida y B tardía sin escuchar abort; mismo escenario que la propuesta, determinista. [5]
- [x] e2e "marcar completada… revierte": toggle Simular error → toast + fila vuelve a Pendiente. [3]
- [x] e2e "filtrar por estado sincroniza la URL; atrás restaura; copiar reconstruye". [4]
- [x] `teclado.spec.ts`: flujo completo (buscar → modal → combobox con flechas → confirmar → completar) sin mouse. [7]
- [~] Foco visible (`:focus-visible` global) y órdenes lógicos verificados; lectura completa con NVDA/VoiceOver queda como verificación manual del evaluador. [7]

**Listo cuando:** `pnpm test:e2e` en un clon limpio levanta todo y pasa en verde. [8]

---

## F9 · Documentación ✅

- [x] `README.md`:
  - [x] comando único de arranque y requisitos; [8]
  - [x] problema, MVP y PosMVP;
  - [x] tabla **punto del núcleo → dónde se demuestra**;
  - [x] cómo provocar el fallo optimista; [3]
  - [x] decisiones técnicas (JSON store, CSS Modules/tokens, RHF+Zod, TanStack Router, sin duración, snapshot, borrado lógico, monorepo);
  - [x] sección **Uso de IA** con ejemplo destacado (history.state → search param).
- [x] `MANUAL.md` para la dueña del estudio (sin jerga técnica):
  - [x] primeros pasos: cargar servicios y empleadas;
  - [x] crear una cita, buscarla y filtrarla;
  - [x] marcar como completada o cancelada y leer la caja;
  - [x] errores comunes y qué hacer (incluye nota devengo: caja por fecha de cita);
  - [x] 11 capturas reales generadas con `pnpm docs:screenshots` en `docs/manual/`.

**Listo cuando:** una persona no técnica puede seguir el manual sin ayuda.

---

## F10 · Cierre 🚧 (verificación final corrida 28/12/2026; actualizada en F17, 29/12/2026)

- [x] `pnpm lint`, `pnpm typecheck`, `pnpm test` y `pnpm test:e2e` en verde (194 unitarias y 32 E2E después de F19).
- [x] Arranque en limpio: `pnpm install` compila `shared` (`postinstall`) y ya no falla por `onlyBuiltDependencies` (`allowBuilds` en `pnpm-workspace.yaml`); la CI lo repite en cada PR desde un clon limpio (F17).
- [ ] `pnpm install && pnpm dev` en un clon fresco en otra PC (tarea del autor).
- [x] Sin `any`/`@ts-ignore`/`@ts-expect-error` (reglas ESLint lo garantizan) y sin casts `as never` en rutas; sin console.log sueltos (solo el arranque de la API).
- [x] Historial: commits descriptivos del MVP (fase + fix), sin squash.
- [ ] Entrega final revisada por una persona (vos): README, MANUAL, capturas, USO_DE_IA.
- [ ] Revisión con lector de pantalla (NVDA/VoiceOver) (tarea del autor).
- [ ] Acceso al repositorio para el equipo evaluador (tarea del autor).

---

## F11 · Revisión técnica y visual contra las reglas ✅ (28/12/2026)

Revisión completa (código + app en escritorio, tablet y móvil) contra PLAN_TECNICO §3–§4. Corregido:

- [x] Montos de 2 decimales rechazados por coma flotante (`19,99`), en cliente y API; montos vacíos ya no se guardan como $0. [2]
- [x] Precio cobrado precargado invisible en el formulario (MoneyInput no se re-sincronizaba).
- [x] Modales: foco atrapado, fondo inerte, pila (Escape cierra solo el de arriba), títulos con `useId`; avisos fuera del fondo inerte. [7]
- [x] URL con filtros inválidos rompía la pantalla; páginas 404 y de error propias. [4]
- [x] Resumen de la agenda = lo que se ve (período del calendario o filtro de la lista); `fecha` es ancla en el calendario, no filtro. [3][4]
- [x] Calendario: recorre todas las páginas del período (antes se cortaba en 50), citas superpuestas visibles, grid ARIA con foco itinerante, estado con ícono. [6][7]
- [x] Confirmación modal en altas/ediciones de servicios, empleadas, clientas y gastos; baja sin doble envío. [regla 3]
- [x] Reversión optimista por cambio inverso (sin pisar cambios concurrentes); `409` recarga. [3]
- [x] API: JSON mal formado → 400; teléfono único (409 en vez de renombrar en silencio); filtros de caja inválidos → 400; sumas redondeadas; memoria re-sincronizada si falla la escritura.
- [x] Zona horaria del estudio para "hoy"/"ahora" en cliente, API y seed.
- [x] Layout responsive (barra superior en tablet/móvil), contraste AA en días fuera de mes, gastos eliminados y bordes de campos; fechas `dd/mm/aaaa` en toda la app.
- [x] E2E aislados de la demo (API/web/datos propios) y sin fechas fijas; capturas del manual regeneradas con datos limpios. [8]

---

## F12 · Base de datos relacional (SQLite) ✅ (28/12/2026)

- [x] Modelo y diagrama entidad-relación (`docs/MODELO_DATOS.md`).
- [x] Esquema con tablas `STRICT`, claves foráneas `ON DELETE RESTRICT`, teléfono único normalizado, `CHECK` de enums/montos/fechas e índices; migraciones versionadas (`PRAGMA user_version`).
- [x] `SqliteStore` con `node:sqlite` (Node ≥ 22.13): dinero en centavos, filtrado/paginación/resumen en SQL, búsqueda con tildes, transacción en el alta de cita, cambio de estado atómico.
- [x] Migración única desde el `db.json` anterior (verificada con datos reales: 136 citas, 15 clientas, 22 gastos, mismos ingresos).
- [x] Tests de la base: restricciones, rollback, conflicto de estado, centavos, persistencia al reabrir, migración (api 37 → 62).
- [x] `build` de la API sin tests compilados y `start` (`node dist/index.js`) arrancando de verdad.
- [x] Generador del seed (`pnpm --filter @belleza-clara/api seed`): teléfonos únicos garantizados y validación contra los esquemas de `shared` antes de escribir (aborta si algo no pasa); sigue siendo determinista (mismo `seed.json`). `scripts/` entra en el typecheck.

---

## F13 · Gastos relacionados ✅ (28/12/2026)

- [x] Migración 2: tabla `expense_categories` (categorías de texto existentes convertidas en filas, variantes de mayúsculas/espacios unificadas); `expenses` reconstruida con `category_id` (FK), `service_category` (rubro, `CHECK`) y `employee_id` (FK opcional), sin perder datos.
- [x] API: categoría por nombre (busca o crea), `GET /api/expense-categories`, empleada existente y activa al asignarla, `byRubro` en el resumen de caja.
- [x] Caja: formulario con sugerencias de categoría, rubro y empleada; columnas nuevas; "Ganancia por rubro" (desplegable en F13; desde F15 siempre visible, en una tarjeta); confirmación con los datos nuevos.
- [x] Seed: los gastos de insumos tienen rubro y empleada.
- [x] Tests: migración v1 → v2 con datos, FK de empleada y categoría, unificación de categorías, rubros que cierran con los totales; E2E de gasto con rubro y empleada.
- [x] De paso: `pnpm test` ya no corre los E2E ni regenera las capturas del manual en silencio; borde de `select`/`textarea` con contraste AA (la regla anterior perdía por especificidad).

---

## F14 · Sistema de diseño v2 y evaluación de UI ✅ (28/12/2026)

- [x] Evaluación con 3 agentes independientes (accesibilidad, consistencia visual, experiencia de uso) sobre 50 capturas y la app viva.
- [x] Tokens v2: escala tipográfica (6), espaciado base 4, colores semánticos con contraste AA verificado, elevación, capas, alto de controles (44 px en táctil); alias v1 para migrar.
- [x] Componentes base en `components/ui/` y migración de todas las pantallas; 2 hojas de estilo duplicadas eliminadas; 0 valores sueltos en módulos CSS.
- [x] Estado de cita con un único `StatusBadge` (antes pendiente era ámbar en la lista y ciruela en el calendario; cancelada, roja o gris).
- [x] Bugs de layout: selector `nav` global que inflaba las paginaciones en tablet/móvil; números alineados a la izquierda; doble borde; tablas que dejaban bloques blancos.
- [x] Móvil: tablas como tarjetas con acciones visibles, resumen en una fila con scroll, filtros en dos columnas, avisos a lo ancho.
- [x] UX: "Simular error" plegado, por pestaña y con franja de aviso global; alta de cita con un solo campo "Clienta" y todos los errores a la vez y en el campo correcto; botonera fija al pie; ficha accesible desde la Lista; Hoy/‹/› que no cambian de lugar.
- [x] Estados vacío/error con ícono y tono propios; esqueletos con la forma de la pantalla.
- [x] Regresión visual (`pnpm test:visual`) con fecha fija; catálogo `/estilos`; guía `docs/DISENO.md`.
- [x] Propuestas de la evaluación que eran funcionalidad nueva: ganancia por período en Caja (F15), buscador en Clientas (F16), aviso de empleada con dos citas a la misma hora y detección de teléfono duplicado antes de confirmar (F17).

---

## F15 · Caja y cuenta, comisiones y análisis ✅ (28/12/2026)

Alcance decidido con la dueña: solo comisión por porcentaje (alquiler de box más adelante), % por empleada, un medio de pago por cita; roles siguen en PosMVP.

- [x] Medio de pago al completar: Efectivo → Caja, Transferencia → Cuenta (Efectivo por defecto). `PATCH …/status` exige `paymentMethod` al completar y lo rechaza al cancelar (`updateStatusSchema`); `StatusChangeDialog` en la Agenda y la ficha.
- [x] La cita congela el medio de pago, el % de comisión de la empleada (al completarla) y el precio de lista (al crearla); lista − cobrado = descuento.
- [x] Migración 3: `employees.commission_pct`; `appointments.payment_method`, `commission_pct`, `list_price_cents`; `expenses.kind` y `payment_method`; tablas `commission_payments` y `balance_checks`; triggers que impiden medio de pago o comisión en una cita no completada (y su falta en una completada). Datos viejos: completadas → efectivo y comisión 0, precio de lista = el actual del servicio.
- [x] Empleadas con comisión (entero 0–100, default 0), visible en la tabla y en el formulario.
- [x] Comisiones: liquidación del período por empleada (redondeo por cita), "A pagar hoy" = toda la comisión generada − todo lo pagado, pagos con medio de pago y nota, anulación con baja lógica (`GET /api/commissions`, `GET/POST /api/commission-payments`, `DELETE /api/commission-payments/:id`).
- [x] Caja y Cuenta: saldo de hoy = cobros − gastos − pagos de comisión + ajustes de arqueo; arqueo/conciliación que guarda esperado y contado (el primero hace de saldo inicial); movimientos del período filtrables por cuenta (`GET /api/cash/accounts`, `GET /api/cash/movements`, `POST /api/cash/checks`).
- [x] Gastos fijos/variables y "pagado con"; "Repetir gastos fijos del mes anterior" con vista previa, sin duplicar por concepto y con el día ajustado al largo del mes: la misma función `fixedExpensesToCopy` (shared) arma la vista previa y lo que copia la API (`POST /api/expenses/copy-fixed`); `GET /api/expenses?desde&hasta`.
- [x] Pantalla Caja con período en la URL (día / semana / mes / rango, mes por defecto) y comparación contra el período anterior (si está en curso, contra los mismos días transcurridos). Cuatro pestañas como enlaces: Resumen, Caja y cuenta, Gastos, Comisiones.
- [x] Resumen: ingresos, comisiones, gastos, ganancia (ingresos − comisiones − gastos), citas completadas y ticket promedio con variación; cobros por medio; pendientes, canceladas y descuentos; punto de equilibrio (fijos ÷ (1 − (comisiones + variables) ÷ ingresos)); por empleada, por servicio y ganancia por rubro (ahora resta comisiones). Resuelve la propuesta de F14 "ganancia por período en Caja".
- [x] Componentes nuevos: `ChoiceGroup`, `PaymentMethodField`, `StatusChangeDialog`, `TabNav`, `Toolbar`; `StatCards` con `compare` y `hint`; tabla apilada con fila de encabezado y pie de totales.
- [x] `SEED_TODAY` fija también el "hoy" de saldos y arqueos. Seed nuevo: ~120 citas en 58 días, comisiones de 40/45/50 %, 70 % en efectivo, descuentos, gastos fijos del mes anterior, pagos "Primera quincena" y arqueos de saldo inicial.
- [x] Manual, modelo de datos, guía de diseño y README actualizados; capturas nuevas del manual (medio de pago, resumen, caja y cuenta, arqueo, comisiones, gastos).

**Verificación:** `pnpm test` (shared 62 · api 80 · web 30), `pnpm test:e2e` (15), `pnpm test:visual` (54 capturas: 18 vistas × 3 tamaños), `pnpm lint` y `pnpm typecheck` limpios.

---

## F16 · Paginado real en el servidor ✅ (29/12/2026)

- [x] Todos los listados paginan en SQL (`LIMIT/OFFSET`) y responden `{ items, total, page, totalPages }`: clientas, servicios, empleadas, gastos, movimientos y pagos de comisión. La agenda ya lo hacía. Pedir una página que no existe devuelve la última.
- [x] Los totales de las tarjetas se calculan sobre TODO el filtro, no sobre la página: `/clients/summary`, `summary` de gastos (total, fijos, variables, efectivo, transferencia) y entradas/salidas por cuenta de movimientos.
- [x] Movimientos de Caja y Cuenta en una sola consulta (`UNION ALL` de cobros, gastos, pagos y arqueos) ordenada y paginada en la base.
- [x] Búsqueda en el servidor: clientas por nombre o teléfono (sin espacios ni guiones), servicios por nombre y gastos por concepto o categoría.
- [x] Página, búsqueda y filtro de cuenta en la URL (`clientasSearchSchema`, `serviciosSearchSchema`, `empleadasSearchSchema` y `cajaSearchSchema` con `page`, `q` y `cuenta`). Un valor inválido se descarta. Al cambiar de pestaña o de período se vuelve a la página 1.
- [x] Formularios: `/services/options` y `/employees/options` (solo activas, sin paginar). El buscador de clienta del alta de cita consulta a la API con espera entre teclas y cancelación, y solo muestra resultados del texto actual. "Repetir gastos fijos" pide la vista previa a la API (`GET /expenses/copy-fixed`), con la misma regla que el POST.
- [x] El calendario no cambió: sigue pidiendo solo el período visible.
- [x] Verificación: shared 66 · api 86 · web 30, 18 E2E (nuevo `listados.spec.ts`), 54 capturas visuales; lint y tipos limpios.

---

## F17 · Lo que faltaba para el MVP ✅ (29/12/2026)

- [x] **Editar o reprogramar** una cita pendiente: servicio, empleada, fecha y hora, precio y notas (`PUT /api/appointments/:id`, `updateAppointmentSchema`; la clienta no cambia y la nueva fecha no puede ser pasada). Desde la Lista ("Editar") y desde la ficha ("Editar o reprogramar"). Un servicio o empleada dados de baja se pueden conservar, no elegir.
- [x] **Corregir una cita cerrada:** "Reabrir cita" (completada o cancelada → pendiente; borra medio de pago y comisión: `POST /api/appointments/:id/reopen`) y "Cambiar medio de pago" (`PATCH /api/appointments/:id/payment`, `updatePaymentSchema`). Ambas con confirmación.
- [x] **Completar solo desde el día de la cita** (`canComplete` en shared): el botón no aparece en citas futuras y la API responde `422` con `FUTURE_COMPLETION_MESSAGE`. La ficha avisa desde qué día se va a poder completar.
- [x] **Aviso de superposición** (no bloquea): al crear o editar, si la empleada tiene otra cita no cancelada a menos de 30 min (`OVERLAP_WINDOW_MIN`), `OverlapWarning` la muestra (`GET /api/appointments/conflicts`, con cancelación). Resuelve la propuesta de F14.
- [x] **Teléfono repetido antes de confirmar:** al escribir el teléfono de una clienta nueva, "Ese teléfono ya es de X" con el botón "Usar a X" (`GET /api/clients/lookup?phone=`, `usePhoneOwner`). Si falta la clienta al enviar, el foco va al buscador. Resuelve la propuesta de F14.
- [x] **Ficha de clienta** `/clientas/$id`: totales y su historial de citas paginado (`GET /api/clients/:id`, `GET /api/appointments?clientId=`). Se abre tocando el nombre en Clientas.
- [x] **Retiros de la dueña y pases entre Caja y Cuenta:** migración 4 (`cash_transfers`), `POST /api/cash/transfers` y `DELETE /api/cash/transfers/:id` (anular, baja lógica); "Registrar retiro", "Mover entre Caja y Cuenta" y "Anular" en Caja y cuenta. Mueven saldos, no la ganancia.
- [x] **Respaldo:** `pnpm db:backup` (`VACUUM INTO` a `apps/api/data/backups/`).
- [x] **Arranque en un clon limpio:** `postinstall` y `build:shared` (los comandos compilan `shared` antes de correr); `allowBuilds` en `pnpm-workspace.yaml`.
- [x] **Integración continua** (`.github/workflows/ci.yml`): lint, tipos, `pnpm test` y E2E en cada push a `main` y cada PR. La regresión visual no corre ahí (las fuentes del runner difieren de las de las referencias).
- [x] **Carga diferida por pantalla** (`lazyRouteComponent`) y librerías en archivos propios: el archivo principal pasó de 567 KB a 85 KB. El foco al título de cada pantalla (`usePageFocus`) espera a que la pantalla cargue y no se mueve en la carga inicial.
- [x] **Regresión visual con límite estricto** (`maxDiffPixels: 100` en vez de 1 %): el porcentaje dejaba pasar dos botones nuevos; se regeneraron las referencias que estaban viejas.
- [x] E2E nuevo `mvp.spec.ts`: reprogramar con aviso de superposición, cambiar medio de pago y reabrir, teléfono repetido, ficha de clienta y retiro con anulación.
- [x] Decisiones de alcance (autor): el calendario no se pagina; quedan fuera del MVP pagos mixtos, alquiler de box, exportación para el contador, horario configurable, portal de reservas y roles.

**Verificación:** shared 70 · api 94 · web 30 tests, 23 E2E, 60 capturas visuales (se sumaron la ficha de cita pendiente y la ficha de clienta) estables en dos corridas con el límite estricto; lint, tipos y build limpios.

---

### Seed de la demo rehecho (29/12/2026)

- [x] Reservas pasadas, presentes y futuras: 2 meses de historia (completadas y canceladas), hoy con la mañana atendida y la tarde pendiente, y 3 semanas por delante; ~420 citas, 80 clientas (con nombres argentinos y frecuencia realista; 5 sin citas), 4 empleadas (una dada de baja con historial y liquidación final).
- [x] Plata realista: gastos fijos de los dos meses anteriores (este mes solo Internet, para "Repetir gastos fijos"), insumos por rubro y empleada, limpieza semanal, quincenas de comisión, retiros de la dueña desde Caja y desde Cuenta, depósitos del efectivo en el banco y un arqueo con un faltante de $ 500.
- [x] Casos para la demo: una cita de ayer sin cerrar, una cancelación reprogramada y un turno superpuesto a propósito.
- [x] El generador simula día por día los saldos (mismo criterio que la API) y aborta si alguno queda negativo, si hay una completada en el futuro o una superposición no buscada. El formato del seed suma minutos, retiros y pases, y arqueos por diferencia.

## F18 · Tema oscuro ✅ (29/12/2026)

- [x] Tokens oscuros en `[data-theme="dark"]`, con contraste AA verificado por par. Selector Claro / Oscuro / Sistema guardado en el navegador; "Sistema" sigue al sistema operativo en vivo.
- [x] Sin destello al cargar (script en `index.html`) y `color-scheme` para los controles nativos.
- [x] Paleta de gráficos propia para fondo oscuro, validada con `validate_palette.js --mode dark`; tokens nuevos para el globo de ayuda y el fondo del azul (no quedan colores sueltos).
- [x] Navegación nueva por ancho: menú lateral en escritorio, columna de íconos expandible en tablet y menú hamburguesa en celular. El menú se desliza desde la izquierda (`Modal` "drawer", accesible) y lleva el selector de tema.
- [x] `e2e/tests/tema.spec.ts`, la verificación de tablet en `responsive.spec.ts` y 15 capturas visuales en oscuro (75 en total).

## F19 · Marca Ciruela y manual en PDF ✅ (29/12/2026)

- [x] **Marca:** el producto pasa a llamarse **Ciruela** (el enunciado lo llama "Belleza Clara"; los paquetes siguen como `@belleza-clara/*`). Logo propio en `apps/web/public/favicon.svg`: favicon, menú lateral, columna de íconos de tablet y barra del celular, en claro y en oscuro. Título de pestaña y docs actualizados.
- [x] **Manual del sistema en PDF** (`apps/web/public/manual/ciruela-manual.pdf`), con portada, índice, capturas y recuadros "Detrás de escena". Fuente en `docs/manual-sistema/manual.md`; `pnpm docs:manual` saca las capturas sobre una demo propia con fecha fija (`e2e/playwright.manual.config.ts`), arma el PDF y escribe `apps/web/src/manual/paginas.ts` con la página de cada sección, tomada de los destinos del índice del propio PDF.
- [x] **El manual en la app:** enlace **Manual** junto al título de cada pantalla, que abre el PDF en su sección (en Caja, según la pestaña), y **Descargar manual** al pie del menú lateral y en el menú del celular. E2E `manual.spec.ts`.
- [x] **Editar una cita pendiente con fecha pasada** (por ejemplo, la de ayer sin cerrar) sin moverla: `updateAppointmentSchemaFor(fechaActual)` en `shared` acepta la fecha que ya tenía y rechaza cualquier otra pasada; lo usan el formulario y la API. Pruebas en shared, API y E2E.
- [x] **Regla "Nada suelto" cumplida y precisada:** los tamaños de letra y la capa que quedaban sueltos pasaron a tokens (`--fs-2xl`…`--fs-4xl`, `--z-sticky`); `DISENO.md` aclara que las medidas de maquetación en px y los `box-shadow` de líneas y foco están permitidos.
- [x] **Arreglo:** la vista Lista quedaba vacía al entrar con su botón sin filtros (la consulta en reposo y la lista sin filtros compartían la clave `""`). E2E en `listados.spec.ts`.

**Verificación:** 194 tests unitarios, 32 E2E, 75 capturas visuales estables en dos corridas, `docs:screenshots`, `docs:manual`, lint, tipos y build limpios; CI en verde en el PR #8 y en `main`.

## Decisiones tomadas

| Tema | Decisión | Motivo |
|---|---|---|
| Persistencia | ~~Archivo JSON~~ → **SQLite** (`node:sqlite`) detrás de la interfaz `Store` (F12) | Integridad garantizada por la base (FK, únicos, CHECK, transacciones) sin dependencias nativas ni servidor; el arranque sigue en un comando |
| Estilos | CSS Modules | Sin dependencias extra; foco visible y estados explícitos en CSS |
| Validación | Zod 4 (esquemas en `packages/shared`) | `@hookform/resolvers` lo acepta (`zod ^4`); el formato `{ message, issues }` se arma con `error.issues`, igual que en v3. API moderna: `z.email()`, `z.flattenError()`, `z.config()` |
| Enrutado | TanStack Router | Search params tipados y validados con los mismos esquemas Zod ([4]); la URL como estado no queda artesanal en un hook |
| Avisos (toasts) | Componente propio con `aria-live` | Pocas líneas y control total de la accesibilidad |
| Tests de `shared` y `api` | Vitest | Mismo runner en todo el monorepo y buena integración con Vite |
| Lint | ESLint 10 + `eslint-plugin-jsx-a11y` (peer forzado a `^10`) | ESLint 9 ya es EOL; las reglas del plugin corren limpias en 10 (PR upstream #1081 abierto). Accesibilidad chequeada en cada JSX [7] |
| Reglas de negocio | Tabla "Reglas de campos y listado" en PLAN_TECNICO §3 | Acuerdadas el 26/12 antes de F1; `packages/shared` las codifica una sola vez para cliente y API |
| Datos iniciales | **Faker.js como devDependency** de `apps/api`: un script genera `seed.json` comiteado (con `faker.seed()`); el store runtime solo lo lee y expande offsets de fecha contra su "ahora" | Faker no pisa prod ni dist; el seed es revisable en diff; los offsets mantienen la demo viva siempre y E2E determinista |
| Identidad visual | Paleta A "Ciruela" en `tokens.css` + tipografía de sistema + íconos SVG inline (sin emojis) + wordmark; desde F19 la marca es **Ciruela**, con logo propio | Contrastes AA para [7]; cero dependencia de fuentes; tema = reemplazar tokens; prototipo en `docs/prototipo-ui.html` |
| Tablas | `<table>` nativo con el estado en la URL; **sin TanStack Table** | [4] fija filtros/paginación en la URL: la librería es headless, duplica estado y no ahorra markup ni accesibilidad |

## PosMVP (fuera de alcance)

- Portal público de reservas para clientas.
- Login y roles de empleadas.
- Inventario de insumos.
- Alquiler de box como alternativa a la comisión. (propuesto en F15)
- Exportación para el contador y aviso de tope de monotributo. (propuesto en F15)
- Pagos mixtos (parte efectivo, parte transferencia): hoy un medio por cita.
- Horario de apertura y cierre configurable (hoy fijo 9–20).
