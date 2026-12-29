# Ciruela — instrucciones para agentes de IA

Mini-ERP para estudios de estética (agenda, clientas, caja). Este proyecto se desarrolla con asistencia de IA; el registro de cómo se usó está en `docs/USO_DE_IA.md`. Las decisiones las toma una persona: el agente propone, implementa y verifica.

## Estructura

- `packages/shared`: **única fuente de validación** (Zod 4) y de tipos. La web y la API importan de acá; la API lo consume compilado (`dist`), así que después de tocarlo corré `pnpm --filter @belleza-clara/shared build`.
- `apps/api`: Express + SQLite (`node:sqlite`, Node ≥ 22.13). Las rutas solo conocen la interfaz `Store` (`src/store.ts`); la implementación es `src/db/sqliteStore.ts`. El esquema se versiona con migraciones en `src/db/schema.ts`: **nunca edites una migración publicada**, agregá una nueva.
- `apps/web`: React 19 + TanStack Router (rutas a mano en `src/router.tsx`, search params validados con Zod) + React Hook Form + CSS Modules.
- `e2e`: Playwright (flujos, teclado y regresión visual).
- `docs`: `manual-sistema/` (fuente del manual en PDF que sirve la app: `manual.md`), `PLAN_TECNICO.md` (reglas), `MODELO_DATOS.md` (diagrama ER), `DISENO.md` (sistema de diseño), `ROADMAP.md`, `USO_DE_IA.md`. Manual para la dueña en `MANUAL.md`.

## Comandos

```bash
pnpm dev                 # API :3001 + web :5173
pnpm lint && pnpm typecheck
pnpm test                # unitarias (shared, api, web); no corre E2E
pnpm test:e2e            # Playwright con su propia base (e2e.db)
pnpm test:visual         # regresión visual (fecha fija 2027-03-15)
pnpm test:visual:update  # regenera referencias si el cambio de diseño es intencional
pnpm docs:screenshots    # capturas del manual
pnpm docs:manual         # manual del sistema en PDF (capturas + PDF + páginas por sección)
pnpm --filter @belleza-clara/api seed   # regenera apps/api/data/seed.json
```

Antes de dar algo por terminado: lint, typecheck, `pnpm test`, E2E y, si cambió la UI, la regresión visual (y revisar las capturas).

## Reglas del proyecto (detalle en `docs/PLAN_TECNICO.md` §4)

1. TypeScript estricto, sin `any` ni `@ts-ignore`.
2. Mismo esquema Zod en el formulario (`zodResolver`) y en la API (`middleware/validate.ts`), con los mismos mensajes en español.
3. Cambios de estado optimistas con reversión por cambio inverso (`revertOptimistic`) y aviso; se prueba con "Simular error".
4. Filtros, página, vista y período en la URL; un valor inválido se descarta (`.catch(undefined)`), nunca rompe la pantalla.
5. Búsquedas con `AbortController`: una respuesta vieja nunca pisa a una nueva.
6. Toda vista tiene carga (`Skeleton`), error con reintentar y vacío con acción.
7. Todo se usa con teclado: foco visible, modales con foco atrapado, contraste AA, objetivos ≥ 24 px (44 en táctil).
8. E2E del flujo principal y arranque en un comando.

Además: **toda escritura pasa por `ConfirmDialog`** antes de guardar; borrado lógico (`active: false`); dinero en centavos en la base; "hoy" y "ahora" siempre en la zona del estudio (`studioToday` / `studioNow` de shared).

## Convenciones

- Textos de UI, mensajes de error, comentarios y docs en español rioplatense, con tildes.
- Estilos: solo tokens de `apps/web/src/styles/tokens.css` (nada de colores, tamaños de letra, sombras ni capas sueltas; ver la regla "Nada suelto" de `docs/DISENO.md`) y componentes de `components/ui/`. Los gráficos usan la paleta `--viz-*` validada (ver `docs/DISENO.md`).
- Commits: Conventional Commits en español (`feat(api): …`, `docs: …`). **Sin líneas de coautoría de agentes de IA (`Co-Authored-By`) ni pies del tipo "Generated with…"** en commits ni PRs: el uso de IA se declara en `AGENTS.md`, `CLAUDE.md` y `docs/USO_DE_IA.md`.
- No commitear ni hacer push sin que la persona lo pida; trabajar en una rama, no en `main`.
