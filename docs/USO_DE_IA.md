# Uso de IA

Registro de cómo se usó la IA durante el desarrollo y de las correcciones hechas a mano sobre lo que propuso.
La sección **Uso de IA** del `README.md` resume este registro y destaca un ejemplo concreto.

## Herramientas

| Herramienta | Uso |
|---|---|
| Claude Code (Anthropic) | Asistente en terminal: plan técnico, roadmap, configuración del monorepo y generación de código revisado por mí. |

## Criterio

- Todo lo que propone la IA se revisa antes de commitear.
- Cada corrección se registra acá con lo que propuso la IA, lo que se cambió y por qué.
- Las decisiones de diseño las tomo yo; la IA propone opciones y yo elijo.

## Registro de correcciones

Formato de cada entrada:

> **N. Título corto** — fecha · fase · commit
> - **Propuesta de la IA:** qué generó o sugirió.
> - **Corrección:** qué cambié.
> - **Motivo:** por qué.

### 1. Gestor de paquetes: npm → pnpm — 22/12/2026 · F0 · `eae8efb`

- **Propuesta de la IA:** el plan técnico inicial armaba el monorepo con `npm workspaces` y usaba `concurrently` para levantar API y web.
- **Corrección:** cambié a **pnpm workspaces** (`pnpm-workspace.yaml`). Con eso, `concurrently` deja de hacer falta: `pnpm --parallel --filter "./apps/*" dev` levanta las dos apps.
- **Motivo:** pnpm resuelve mejor los workspaces (enlaces estrictos, sin dependencias fantasma), instala más rápido y saca una dependencia del proyecto.

### 2. Formularios con React Hook Form — 24/12/2026 · F3 · _(este commit)_

- **Propuesta de la IA:** validar cada formulario a mano con `schema.safeParse(data)` y manejar en estado propio los errores por campo, el foco en el primer error y los errores del servidor.
- **Corrección:** usar **React Hook Form** con `zodResolver` de `@hookform/resolvers`, alimentado por los mismos esquemas Zod de `packages/shared`.
- **Motivo:** validar a mano implicaba reimplementar en cada formulario los errores por campo, el foco en el primero y la carga de errores del servidor; con RHF + `zodResolver` esos comportamientos vienen hechos y ambos lados validan contra el mismo esquema de `shared`, sin deriva entre cliente y API.
