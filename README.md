# Belleza Clara — Mini-ERP para estudios de estética

Agenda, servicios, empleadas, clientas y caja en una sola herramienta: la operación diaria del estudio unida al control financiero real (lo que se cobró por cita menos lo que se gastó), sin turnero rígido ni inventario.

## Problema

Los estudios de estética chicos llevan la agenda en papel o WhatsApp: se pisan turnos, no hay registro de qué se cobró realmente por clienta, y cerrar la caja del día es un rato de calculadora. Las herramientas de turno puro (workana-like) cobran por cantidad de clientas y suman fricción; el inventario complejo sobra para un equipo de 2 a 5 personas.

**La tesis del producto:** cada cita es un hecho económico. La agenda *es* la contabilidad del estudio.

## Cómo correrlo

Requisitos: Node.js `^20.19.0`, `^22.13.0` o `>=24` (ESLint 10 lo exige) y [pnpm](https://pnpm.io).

```bash
pnpm install     # instala los 4 espacios de trabajo
pnpm dev         # único comando: API en :3001 + web en :5173, datos sembrados
```

Al primer arranque la API materializa `apps/api/data/db.json` desde `apps/api/data/seed.json` (8 servicios en 6 categorías, 3 empleadas, 10 clientas, ~22 citas con fechas relativas a hoy, 5 gastos): la demo siempre está viva. Para volver a los datos iniciales, borrá `db.json`.

Otros comandos (desde la raíz):

| Comando | Qué hace |
|---|---|
| `pnpm test` | Unit/integration: shared 32 · api 30 · web 18 |
| `pnpm test:e2e` | Playwright: flujo principal + teclado (levanta todo solo) |
| `pnpm typecheck` | `tsc --noEmit` estricto en los tres paquetes |
| `pnpm lint` | ESLint flat config (rechaza `any`/`@ts-ignore`) |
| `pnpm docs:screenshots` | Regenera las capturas de `docs/manual/` |

## Estructura

```text
apps/web        React 19 + Vite + TanStack Router (code-based) + CSS Modules
apps/api        Express + persistencia JSON detrás de una interfaz Store
packages/shared Contratos Zod + tipos + formato de error — ÚNICA fuente de validación
e2e             Playwright (flujo principal, teclado, screenshots del manual)
docs            PLAN_TECNICO · ROADMAP · MANUAL · USO_DE_IA · manual/ (capturas)
```

## MVP vs PosMVP

**MVP (este repo):** catálogo de servicios (categoría enum, activo/inactivo, **sin duración fija**) y empleadas; clientas creadas a demanda desde la cita; agenda en lista paginada **y calendario Día/Semana/Mes**; estados pendiente/completada/cancelada con actualización optimista; caja = ingresos de completadas − gastos editables (baja lógica); filtros y vista sincronizados a URL; buscador de clientas con sugerencias.

**PosMVP (decidido, no hecho):** portal público de reservas · login multiusuario/roles · control de stock de insumos · promociones/WhatsApp · separar "prestado" de "cobrado" (hoy completar = cobrado) · horario de apertura/cierre configurable (hoy fijo 9–20) · trazabilidad de propinas/descuentos (hoy se resuelve ajustando `precioCobrado`).

## Núcleo obligatorio → dónde se demuestra

| # | Punto | Dónde |
|---|---|---|
| 1 | TypeScript estricto, sin `any` ni suppressions | `tsconfig.base.json` (`strict`, `noUncheckedIndexedAccess`); reglas en `eslint.config.js`; `pnpm typecheck` |
| 2 | Validación compartida Zod (mismos mensajes cliente/API) | `packages/shared/src/schemas.ts`; cliente: `zodResolver` en cada form; API: `apps/api/src/middleware/validate.ts`; prueba: `apps/api/src/app.test.ts › validación [2]` |
| 3 | Optimista con reversión y fallo demostrable | `apps/web/src/routes/agenda.tsx` (`applyChange`); toggle "Simular error" → `?simulateError=true` (500 real, store intacto); ficha `agenda.cita.tsx`; tests: api `PATCH … [3]`, e2e "marcar completada… revierte" |
| 4 | Filtros/paginación/vista en la URL | `agendaSearchSchema` (shared) + `validateSearch` en `apps/web/src/router.tsx`; retorno con `from` en `apps/web/src/utils/nav.ts`; e2e "filtrar por estado sincroniza la URL" |
| 5 | Race conditions: AbortController + secuencia | `apps/web/src/hooks/useAgendaQuery.ts`; prueba dedicada: `apps/web/src/hooks/useAgendaQuery.race.test.tsx` (respuestas fuera de orden) |
| 6 | Carga/error/vacío en todas las vistas | `apps/web/src/components/states.tsx` (`Skeleton`, `ErrorState` con reintentar, `EmptyState` con acción); uso en las 5 vistas |
| 7 | Teclado y accesibilidad | modales con foco atrapado/Escape/devolución de foco (`Modal.tsx`), `aria-current`, labels+`*` accesible (`Field.tsx`), combobox ARIA (`ClientSearch.tsx`); e2e `teclado.spec.ts` recorre TODO el flujo sin mouse |
| 8 | E2E + arranque en un comando | `pnpm dev` (arriba) y `pnpm test:e2e` (`e2e/playwright.config.ts` levanta API+web solo) |

## Decisiones técnicas clave

- **Persistencia en JSON** (`apps/api/src/store.ts`): interfaz `Store` + implementación `JsonStore` con escritura atómica; permite migrar a SQLite/Postgres sin tocar las rutas. Sin ORM ni deps de BD.
- **React Hook Form + Zod**: formularios controlados por RHF cuyo resolver ES el mismo schema que valida la API ([2]); los errores del servidor se espejan por campo (`mapIssueToFields` en `agenda.nueva.tsx`).
- **TanStack Router code-based**: rutas tipadas a mano (sin plugin de generación); los search params son parte del contrato de la pantalla ([4]).
- **Sin duración de servicio**: en estética la duración real depende del estado de cada clienta; modelarla forzaba solapamientos falsos. La agenda muestra franjas de 30 min como referencia, no como bloqueo.
- **`precioCobrado` snapshot**: al crear la cita se congela (precargado del catálogo, ajustable); cambiar un precio mañana no altera la caja histórica.
- **Borrado lógico generalizado** (servicios, empleadas, gastos): `active:false` preserva integridad referencial de citas históricas.
- **CSS Modules + design tokens** (`styles/tokens.css`, paleta Ciruela): cero runtime de estilos, aislamiento por componente, íconos SVG inline propios (`Icon.tsx`).
- **Monorepo pnpm workspaces**: `shared` se consume compilado (`dist`); un `pnpm -r typecheck/test` cubre todo.

## Cómo provocar el fallo de la actualización optimista [3]

1. En `/agenda`, marcá la casilla **"Simular error de servidor"** (pie de página).
2. Completá o cancelá cualquier cita pendiente y confirmá.
3. El `PATCH` sale con `?simulateError=true`: la API devuelve **500 real** (el store NO muta — verificable con `curl`), la UI revierte la fila y el resumen de caja, y aparece el aviso.
4. Sin la casilla, el mismo camino puede romperse cortando la API (`Ctrl+C` sobre el proceso `:3001`): la reversión es idéntica porque el frontend no finge promesas rechazadas.

## Manual de usuario

Para la dueña del estudio, sin jerga técnica: **[MANUAL.md](MANUAL.md)** (capturas reales en [`docs/manual/`](docs/manual/), regenerables con `pnpm docs:screenshots`).

## Uso de IA

Desarrollado con asistencia de IA (Claude Code) bajo un criterio estricto: toda propuesta pasó por revisión humana antes de commitear y las correcciones están registradas con fecha, fase y commit en **[docs/USO_DE_IA.md](docs/USO_DE_IA.md)**.

**Ejemplo concreto corregido a mano:** para conservar los filtros de la agenda al volver de crear una cita, la IA propuso pasar el origen en `history.state` del navegador ([docs/USO_DE_IA.md › corrección 6](docs/USO_DE_IA.md)). Fallaba en las vistas Día/Semana (state calculado al render contra una URL ya cambiada) y era invisible/copiable-no-navegable. Se corrigió moviendo `from` a **search param validado por el schema compartido**, que además hizo el retorno inspeccionable y robusto ante recargas duras. Otro tanto con el parpadeo de la agenda ([corrección 7](docs/USO_DE_IA.md)): claves de consulta por identidad de objeto en vez de por valor.
