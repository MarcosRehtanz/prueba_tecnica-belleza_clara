# Ciruela — Mini-ERP para estudios de estética

<img src="apps/web/public/favicon.svg" alt="Logo de Ciruela" width="72">

> El enunciado de la prueba técnica llama al producto "Belleza Clara"; la marca pasó a ser **Ciruela**, como la paleta del sistema de diseño. Los identificadores técnicos (paquetes `@belleza-clara/*`, nombre del repositorio) se mantienen.

Agenda, servicios, empleadas, clientas y caja en una sola herramienta: la operación diaria del estudio unida al control financiero real (lo que se cobró por cita, menos las comisiones de las empleadas y lo que se gastó; cuánto hay en el cajón y en la cuenta), sin turnero rígido ni inventario.

## Problema

Los estudios de estética chicos llevan la agenda en papel o WhatsApp: se pisan turnos, no hay registro de qué se cobró realmente por clienta, y cerrar la caja del día es un rato de calculadora. Los turneros online cobran por cantidad de clientas y suman fricción; el inventario complejo sobra para un equipo de 2 a 5 personas.

**La tesis del producto:** cada cita es un hecho económico. La agenda *es* la contabilidad del estudio.

## Cómo correrlo

Requisitos: Node.js `^22.13.0` o `>=24` (trae SQLite incorporado, `node:sqlite`; Node 20 ya no tiene soporte) y [pnpm](https://pnpm.io). No hace falta instalar ninguna base de datos.

```bash
pnpm install     # instala los 4 espacios de trabajo y compila packages/shared
pnpm dev         # único comando: API en :3001 + web en :5173, datos sembrados
```

`pnpm install` compila `packages/shared` al terminar (`postinstall`), así que un clon limpio arranca sin pasos extra; `pnpm dev` lo vuelve a compilar y además lo vigila mientras desarrollás (un cambio en `shared` llega a la API y a la web sin reiniciar).

Al primer arranque la API crea la base SQLite `apps/api/data/belleza.db`, aplica el esquema y la siembra desde `apps/api/data/seed.json` (8 servicios en 6 categorías, 4 empleadas —3 activas con comisiones de 40/45/50 % y una dada de baja con su historial—, 80 clientas, ~420 citas con fechas relativas a hoy: 2 meses de historia cobrada o cancelada, la mañana de hoy atendida y la tarde por venir, y 3 semanas de turnos pendientes; ~65 % cobradas en efectivo, algunas con descuento; gastos fijos y variables por rubro, quincenas de comisión, retiros de la dueña y depósitos del efectivo en el banco, y un arqueo con un faltante. Incluye casos para ver en la demo: una cita de ayer sin cerrar, una cancelación reprogramada y un turno superpuesto a propósito. El generador valida todo con los mismos esquemas que la API y verifica que los saldos de Caja y Cuenta nunca queden negativos): la demo siempre está viva. Para volver a los datos iniciales, borrá `belleza.db` (y sus `-wal`/`-shm`).

**Si venías de la versión con `db.json`:** en el primer arranque, con la base vacía, la API importa ese archivo una sola vez (no lo modifica). Clientas con teléfono repetido se unifican en la primera.

Otros comandos (desde la raíz):

| Comando | Qué hace |
|---|---|
| `pnpm test` | Unit/integration: shared 70 · api 94 (incluye la base SQLite, caja y el seed) · web 30 |
| `pnpm test:e2e` | Playwright: 32 pruebas (`flujo-principal`, `teclado`, `caja`, `listados`, `mvp`: editar y reabrir citas, teléfono repetido, ficha de clienta, retiros; `responsive`, `tema` y `manual`: el enlace al manual en cada pantalla y su descarga). Levanta su propia API/web en `:3101`/`:5174` con datos aparte: no toca la demo |
| `pnpm typecheck` | `tsc --noEmit` estricto en los tres paquetes |
| `pnpm lint` | ESLint flat config (rechaza `any`/`@ts-ignore`) |
| `pnpm docs:screenshots` | Regenera las capturas de `docs/manual/` |
| `pnpm docs:manual` | Genera el manual del sistema en PDF (capturas, PDF y página de cada sección para los enlaces de la app) |
| `pnpm test:visual` | Regresión visual: 17 pantallas + 3 estados × escritorio/tablet/móvil, más 15 en tema oscuro (75 capturas) contra referencias (fecha fija), con límite estricto (`maxDiffPixels: 100` por captura). `pnpm test:visual:update` las regenera |
| `pnpm db:backup` | Copia de la base a `apps/api/data/backups/belleza-AAAA-MM-DD-HHmm.db` (se puede correr con la API andando) |

`dev`, `test`, `typecheck`, `test:e2e`, `test:visual` y `docs:screenshots` compilan `shared` antes de arrancar.

## Integración continua

`.github/workflows/ci.yml` corre en cada push a `main` y en cada PR, desde un clon limpio: `pnpm install --frozen-lockfile`, lint, tipos, `pnpm test` y los E2E (si fallan, sube las trazas de Playwright). La regresión visual **no** corre en CI: las referencias se generaron en Linux con las fuentes de la máquina de desarrollo y difieren de las del runner; se corre a mano antes de mergear cambios de UI.

## Respaldo y despliegue

- **Respaldo:** `pnpm db:backup` hace una copia consistente con `VACUUM INTO` (aunque la API esté andando) en `apps/api/data/backups/`, que no se versiona. Para restaurar, con la API detenida, reemplazá `apps/api/data/belleza.db` por la copia (y borrá sus `-wal`/`-shm`).
- **Despliegue:** `pnpm build` compila `shared`, la API (`apps/api/dist/`) y la web (`apps/web/dist/`, estáticos). La web pide a `/api` en su mismo origen, así que hay que servir `apps/web/dist` y la API detrás del mismo dominio (un proxy que mande `/api` a la API). La API se corre con `pnpm --filter @belleza-clara/api start` (`node dist/index.js` dentro de `apps/api`: la base se crea en `data/` relativa a esa carpeta) y escucha en `PORT` (3001 por defecto).

## Estructura

```text
apps/web        React 19 + Vite + TanStack Router (code-based) + CSS Modules
apps/api        Express + SQLite (node:sqlite) detrás de una interfaz Store
packages/shared Contratos Zod + tipos + formato de error — ÚNICA fuente de validación
e2e             Playwright (flujo principal, teclado, caja, listados, MVP, regresión visual, capturas y PDF del manual)
docs            PLAN_TECNICO · ROADMAP · MODELO_DATOS · DISENO · USO_DE_IA · manual/ (capturas) · manual-sistema/ (fuente del PDF)
```

## MVP vs PosMVP

**MVP (este repo):** catálogo de servicios (categoría enum, activo/inactivo, **sin duración fija**) y empleadas; clientas creadas a demanda desde la cita (teléfono único); agenda en lista paginada **y calendario Día/Semana/Mes**; estados pendiente/completada/cancelada con actualización optimista; al completar se elige el medio de pago (efectivo → Caja, transferencia → Cuenta); comisión por empleada (%) congelada en cada cita, liquidación y pagos con anulación; **Caja** por período (día/semana/mes/rango en la URL, comparado con el anterior) con ganancia = ingresos − comisiones − gastos, ticket promedio, descuentos, punto de equilibrio y desgloses por empleada, servicio y rubro; saldos de Caja y Cuenta con arqueo/conciliación y movimientos; gastos fijos/variables con categoría (tabla propia), medio de pago, rubro y empleada opcionales, baja lógica y "repetir gastos fijos del mes anterior"; filtros y vista sincronizados a URL; buscador de clientas con sugerencias; toda escritura con confirmación; usable en escritorio, tablet y celular. **F17:** editar o reprogramar citas pendientes, reabrir una cita cerrada y corregir su medio de pago; completar solo desde el día de la cita; aviso (no bloqueo) de citas de la misma empleada a menos de 30 min y de teléfono ya registrado al crear; ficha de clienta con su historial; retiros de la dueña y pases entre Caja y Cuenta con anulación; respaldo de la base e integración continua.

**PosMVP (decidido, no hecho):** portal público de reservas · login multiusuario/roles · control de stock de insumos · promociones/WhatsApp · separar "prestado" de "cobrado" (hoy completar = cobrado) · horario de apertura/cierre configurable (hoy fijo 9–20) · propinas (los descuentos ya se miden contra el precio de lista) · alquiler de box como alternativa a la comisión · pagos mixtos (hoy un medio por cita) · exportación para el contador y tope de monotributo.

## Núcleo obligatorio → dónde se demuestra

| # | Punto | Dónde |
|---|---|---|
| 1 | TypeScript estricto, sin `any` ni suppressions | `tsconfig.base.json` (`strict`, `noUncheckedIndexedAccess`); reglas en `eslint.config.js`; `pnpm typecheck` |
| 2 | Validación compartida Zod (mismos mensajes cliente/API) | `packages/shared/src/schemas.ts`; cliente: `zodResolver` en cada form; API: `apps/api/src/middleware/validate.ts`; prueba: `apps/api/src/app.test.ts › validación [2]` |
| 3 | Optimista con reversión y fallo demostrable | `apps/web/src/routes/agenda.tsx` (`applyChange`): revierte con el cambio inverso (`revertOptimistic`), sin pisar otros cambios en vuelo; toggle "Simular error" → `?simulateError=true` (500 real, store intacto); ficha `agenda.cita.tsx`; tests: api `PATCH … [3]`, web "reversión optimista concurrente", e2e "marcar completada… revierte" (verifica el monto del resumen) |
| 4 | Filtros/paginación/vista en la URL | `agendaSearchSchema` (shared, cada campo inválido se descarta) + `validateSearch` en `apps/web/src/router.tsx`; retorno con `from` en `apps/web/src/utils/nav.ts`; e2e "filtrar por estado sincroniza la URL" y "URL con filtros inválidos" |
| 5 | Race conditions: AbortController + secuencia | `apps/web/src/hooks/useAgendaQuery.ts`; prueba dedicada: `apps/web/src/hooks/useAgendaQuery.race.test.tsx` (respuestas fuera de orden) |
| 6 | Carga/error/vacío en todas las vistas | `apps/web/src/components/states.tsx` (`Skeleton`, `ErrorState` con reintentar, `EmptyState` con acción); uso en todas las vistas, calendario incluido (vacío con "Limpiar filtros"); ficha inexistente con su propio mensaje; 404 y error de ruta propios (`routes/__root.tsx`) |
| 7 | Teclado y accesibilidad | modales con foco atrapado, fondo inerte y pila (Escape cierra solo el de arriba) (`Modal.tsx`); calendario como grid ARIA con foco itinerante y estado con ícono (`CalendarView.tsx`); `aria-current`, labels+`*` accesible (`Field.tsx`), combobox con `aria-activedescendant` (`ClientSearch.tsx`); contraste AA; e2e `teclado.spec.ts` recorre TODO el flujo sin mouse y prueba modales y flechas |
| 8 | E2E + arranque en un comando | `pnpm dev` (arriba) y `pnpm test:e2e` (`e2e/playwright.config.ts` levanta API+web propias, con su propia base `e2e.db` recreada en cada corrida); la CI (`.github/workflows/ci.yml`) los corre desde un clon limpio en cada PR |

## Decisiones técnicas clave

- **Base relacional SQLite** con `node:sqlite` (incluido en Node: sin dependencias nativas ni servidor aparte; el arranque sigue siendo un comando). Modelo y diagrama entidad-relación en [`docs/MODELO_DATOS.md`](docs/MODELO_DATOS.md). La base garantiza las reglas aunque el código falle: claves foráneas (`ON DELETE RESTRICT`), teléfono único, `CHECK` de enums/montos/fechas, tablas `STRICT`. Alta de cita con clienta nueva en una transacción; cambio de estado atómico (`UPDATE … WHERE status = 'pending'`); dinero en centavos enteros; filtrado, paginación y agregados en SQL. Esquema versionado con migraciones (`PRAGMA user_version`, `apps/api/src/db/schema.ts`). Las rutas solo conocen la interfaz `Store` (`apps/api/src/store.ts`): pasar a Postgres es otra implementación. Sin ORM.
- **React Hook Form + Zod**: formularios controlados por RHF cuyo resolver ES el mismo schema que valida la API ([2]); los errores del servidor se espejan por campo (`mapIssueToFields` en `agenda.nueva.tsx`).
- **TanStack Router code-based**: rutas tipadas a mano (sin plugin de generación); los search params son parte del contrato de la pantalla ([4]).
- **Sin duración de servicio**: en estética la duración real depende del estado de cada clienta; modelarla forzaba solapamientos falsos. La agenda muestra franjas de 30 min como referencia, no como bloqueo.
- **`precioCobrado` snapshot**: al crear la cita se congela (precargado del catálogo, ajustable) junto con el precio de lista; cambiar un precio mañana no altera la caja histórica y la diferencia es el descuento.
- **Caja y cuenta, comisiones** (F15): al completar, la cita congela el medio de pago y el % de comisión de la empleada; triggers en la base impiden que una cita no completada tenga medio de pago o comisión. Comisión con redondeo por cita; "a pagar hoy" = todo lo generado − todo lo pagado. Saldo de Caja/Cuenta = cobros − gastos − pagos de comisión + ajustes de arqueo − retiros ± pases entre cuentas (el primer arqueo es el saldo inicial; retiros y pases no cambian la ganancia). El resumen del período es devengado y calcula el punto de equilibrio (fijos ÷ (1 − (comisiones + variables) ÷ ingresos)). "Repetir gastos fijos" usa la misma función de `shared` para la vista previa y para lo que copia la API. Detalle en [`docs/MODELO_DATOS.md`](docs/MODELO_DATOS.md).
- **Zona horaria del estudio** (`STUDIO_TIME_ZONE` en shared): "hoy" y "ahora" se calculan igual en navegador, API y seed; un servidor en UTC no rechaza citas válidas.
- **Confirmación de toda escritura** (`ConfirmDialog`): altas, ediciones, bajas y cambios de estado muestran un resumen antes de guardar.
- **Resumen = lo que se ve**: en el calendario, el período mostrado; en la lista, el conjunto filtrado. En el calendario `fecha` es el día ancla, no un filtro. En Caja, el período (`periodo`, `fecha`, `desde`, `hasta`) también vive en la URL (`cajaSearchSchema`) y lo comparten las cuatro pestañas.
- **Borrado lógico generalizado** (servicios, empleadas, gastos): `active:false` preserva integridad referencial de citas históricas.
- **Tema oscuro** (claro / oscuro / sistema): los mismos tokens semánticos reasignados en `[data-theme="dark"]`, con contraste AA verificado por par y una paleta de gráficos propia validada para fondo oscuro. Sin destello al cargar (script en `index.html`). Ver [`docs/DISENO.md`](docs/DISENO.md).
- **Sistema de diseño v2** ([`docs/DISENO.md`](docs/DISENO.md)): tokens completos (tipografía, espaciado, color semántico, elevación, capas) en `styles/tokens.css` y componentes base en `components/ui/` (`Button`, `Badge`/`StatusBadge`, `StatCards` con comparación, `PageHeader`, `TabNav`, `Toolbar`, `Pagination`, tabla única que en móvil se vuelve tarjetas; `ChoiceGroup` para opciones excluyentes). Ningún módulo CSS usa colores, tamaños de letra, sombras de elevación ni capas sueltas (las medidas de maquetación en px sí). Catálogo vivo en `/estilos` (solo desarrollo). CSS Modules, cero runtime de estilos, íconos SVG propios.
- **Monorepo pnpm workspaces**: `shared` se consume compilado (`dist`), que se genera solo al instalar y antes de cada comando; un `pnpm -r typecheck/test` cubre todo. Los paquetes autorizados a correr scripts de instalación (`esbuild`) se declaran en `allowBuilds` de `pnpm-workspace.yaml`: pnpm ≥ 11 ya no lee `pnpm.onlyBuiltDependencies` de `package.json` y sin eso `pnpm install` fallaba en un clon limpio.
- **Carga diferida por pantalla** (F17): la Agenda va en el paquete principal y el resto de las pantallas se descarga al abrirlas (`lazyRouteComponent` en `router.tsx`); React y las demás librerías van en archivos propios (`vite.config.ts`). El archivo principal pasó de 567 KB a 85 KB.
- **Correcciones sin editar la historia** (F17): una cita pendiente se edita (`PUT`); una cerrada se reabre (vuelve a pendiente y deja de contar en caja y comisión) o se le corrige el medio de pago. Una cita futura no se puede completar (`422`): todavía no ocurrió y su comisión no debe contar.

## Cómo provocar el fallo de la actualización optimista [3]

1. En `/agenda`, abrí **"Herramientas de prueba"** (pie de página) y marcá **"Simular error al guardar cambios de estado"**. Queda activa solo en esa pestaña y toda la app muestra una franja "Modo prueba" mientras lo está.
2. Completá o cancelá cualquier cita pendiente y confirmá.
3. El `PATCH` sale con `?simulateError=true`: la API devuelve **500 real** (el store NO muta — verificable con `curl`), la UI revierte la fila y el resumen de caja, y aparece el aviso.
4. Sin la casilla, el mismo camino puede romperse cortando la API (`Ctrl+C` sobre el proceso `:3001`): la reversión es idéntica porque el frontend no finge promesas rechazadas.

## Manual de usuario

Para la dueña del estudio, sin jerga técnica: **[MANUAL.md](MANUAL.md)** (capturas reales en [`docs/manual/`](docs/manual/), regenerables con `pnpm docs:screenshots`).

**Manual del sistema en PDF** ([`apps/web/public/manual/ciruela-manual.pdf`](apps/web/public/manual/ciruela-manual.pdf)): recorrido completo con capturas y, en recuadros "Detrás de escena", cómo está hecho cada parte. La app lo ofrece en cada pantalla (enlace **Manual** junto al título, que abre la página de esa sección) y en el menú (**Descargar manual**). Se genera con `pnpm docs:manual` a partir de [`docs/manual-sistema/manual.md`](docs/manual-sistema/manual.md): saca las capturas sobre la demo con fecha fija, arma el PDF y actualiza `apps/web/src/manual/paginas.ts` con la página de cada sección.

## Uso de IA

**Herramientas y para qué:**

- **Claude Code** (modelos Claude de Anthropic; al principio corrido desde OpenCode): planificación por fases, implementación de código y tests, revisiones técnicas y de accesibilidad con agentes en paralelo, y redacción de documentación. Las decisiones de producto (alcance, comisiones, medios de pago, qué queda para después) las tomó el autor.
- **Playwright** (lo maneja la IA desde los tests y scripts): recorrer la app real, generar las capturas del manual y la regresión visual.
- **Skill de visualización de datos** de Claude Code: método y script para validar la paleta de los gráficos de Caja contra daltonismo.

Desarrollado con asistencia de IA (Claude Code) bajo un criterio estricto: toda propuesta pasó por revisión humana antes de commitear y las correcciones están registradas con fecha, fase y commit en **[docs/USO_DE_IA.md](docs/USO_DE_IA.md)**.

Las instrucciones que siguen los agentes están versionadas en el repo: **[AGENTS.md](AGENTS.md)** (estructura, comandos, reglas y convenciones, para cualquier agente), **[CLAUDE.md](CLAUDE.md)** (lo específico de Claude Code, que importa `AGENTS.md`) y **[.claude/settings.json](.claude/settings.json)** (permisos compartidos).

**Ejemplo concreto corregido a mano:** para conservar los filtros de la agenda al volver de crear una cita, la IA propuso pasar el origen en `history.state` del navegador ([docs/USO_DE_IA.md › corrección 6](docs/USO_DE_IA.md)). Fallaba en las vistas Día/Semana (state calculado al render contra una URL ya cambiada) y era invisible/copiable-no-navegable. Se corrigió moviendo `from` a **search param validado por el schema compartido**, que además hizo el retorno inspeccionable y robusto ante recargas duras. Otro tanto con el parpadeo de la agenda ([corrección 7](docs/USO_DE_IA.md)): claves de consulta por identidad de objeto en vez de por valor.
