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
  - [x] `serviceSchema` / `createServiceSchema` (nombre, duración en minutos, precio).
  - [x] `employeeSchema` / `createEmployeeSchema` (nombre, especialidad).
  - [x] `appointmentSchema` / `createAppointmentSchema` (clienta, teléfono, servicio, empleada, fecha/hora, notas).
  - [x] `appointmentStatusSchema` y `updateStatusSchema`.
  - [x] `appointmentFiltersSchema` (`q`, `status`, `employeeId`, `page`, `limit`) con valores por defecto y coerción desde strings de la URL. [4]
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
- [ ] Estados: [6]
  - [x] carga (skeleton solo sin datos en pantalla; `aria-busy` informativ durante refetch);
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

- [ ] `README.md`:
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

## F10 · Cierre 🚧 (verificación final corrida 28/12/2026)

- [x] `pnpm lint`, `pnpm typecheck`, `pnpm test` (32+30+18) y `pnpm test:e2e` (6) en verde.
- [~] `pnpm install && pnpm dev` desde cero verificado en esta máquina (db.json borrado → seed materializado); clon fresco en otra PC queda para el evaluador.
- [x] Sin `any`/`@ts-ignore`/`@ts-expect-error` (reglas ESLint lo garantizan); sin console.log sueltos (solo el arranque de la API).
- [x] Historial: 27 commits descriptivos del MVP (fase + fix), sin squash.
- [ ] Entrega final revisada por una persona (vos): README, MANUAL, capturas, USO_DE_IA.
- [ ] Acceso al repositorio para el equipo evaluador.

---

## Decisiones tomadas

| Tema | Decisión | Motivo |
|---|---|---|
| Persistencia | Archivo JSON (datos en memoria, guardados en disco) detrás de una interfaz `Store` | Sin dependencias nativas; reinicio trivial para E2E; reemplazable por SQLite |
| Estilos | CSS Modules | Sin dependencias extra; foco visible y estados explícitos en CSS |
| Validación | Zod 4 (esquemas en `packages/shared`) | `@hookform/resolvers` lo acepta (`zod ^4`); el formato `{ message, issues }` se arma con `error.issues`, igual que en v3. API moderna: `z.email()`, `z.flattenError()`, `z.config()` |
| Enrutado | TanStack Router | Search params tipados y validados con los mismos esquemas Zod ([4]); la URL como estado no queda artesanal en un hook |
| Avisos (toasts) | Componente propio con `aria-live` | Pocas líneas y control total de la accesibilidad |
| Tests de `shared` y `api` | Vitest | Mismo runner en todo el monorepo y buena integración con Vite |
| Lint | ESLint 10 + `eslint-plugin-jsx-a11y` (peer forzado a `^10`) | ESLint 9 ya es EOL; las reglas del plugin corren limpias en 10 (PR upstream #1081 abierto). Accesibilidad chequeada en cada JSX [7] |
| Reglas de negocio | Tabla "Reglas de campos y listado" en PLAN_TECNICO §3 | Acuerdadas el 26/12 antes de F1; `packages/shared` las codifica una sola vez para cliente y API |
| Datos iniciales | **Faker.js como devDependency** de `apps/api`: un script genera `seed.json` comiteado (con `faker.seed()`); el store runtime solo lo lee y expande offsets de fecha contra su "ahora" | Faker no pisa prod ni dist; el seed es revisable en diff; los offsets mantienen la demo viva siempre y E2E determinista |
| Identidad visual | Paleta A "Ciruela" en `tokens.css` + tipografía de sistema + íconos SVG inline (sin emojis) + wordmark | Contrastes AA para [7]; cero dependencia de fuentes; tema = reemplazar tokens; prototipo en `docs/prototipo-ui.html` |
| Tablas | `<table>` nativo con el estado en la URL; **sin TanStack Table** | [4] fija filtros/paginación en la URL: la librería es headless, duplica estado y no ahorra markup ni accesibilidad |

## PosMVP (fuera de alcance)

- Portal público de reservas para clientas.
- Login y roles de empleadas.
- Inventario de insumos.
- Detección de citas superpuestas por empleada.
