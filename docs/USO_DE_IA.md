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

### 2. Formularios con React Hook Form — 24/12/2026 · F3 · `8e8774f`

- **Propuesta de la IA:** validar cada formulario a mano con `schema.safeParse(data)` y manejar en estado propio los errores por campo, el foco en el primer error y los errores del servidor.
- **Corrección:** usar **React Hook Form** con `zodResolver` de `@hookform/resolvers`, alimentado por los mismos esquemas Zod de `packages/shared`.
- **Motivo:** validar a mano implicaba reimplementar en cada formulario los errores por campo, el foco en el primero y la carga de errores del servidor; con RHF + `zodResolver` esos comportamientos vienen hechos y ambos lados validan contra el mismo esquema de `shared`, sin deriva entre cliente y API.

### 3. Enrutado: React Router → TanStack Router — 26/12/2026 · F3 · `ded4e41`

### 4. Calendario: bloques absolutos → celdas de grilla — 28/12/2026 · F4b · `532c0ef`

- **Propuesta de la IA:** para alinear las citas con sus franjas horarias, dibujar los bloques con `position:absolute` sobre un cuerpo aparte y calcular el `top` a mano (`fila × 28px + 1`), con la columna de horas en otro `<div>`.
- **Corrección:** una única grilla CSS donde cada franja es una fila real; la cita es una celda dentro de su fila (sin absolutos ni cuentas de píxeles).
- **Motivo:** dos contenedores paralelos con alturas "iguales de memoria" se desalinean ante header sticky, bordes o zoom — fue exactamente lo que reporté al revisar. La alineación pasó a ser estructural, no calculada.

### 5. Scrolleo del formulario: parches sucesivos → layout orgánico — 28/12/2026 · F4b/F5 · `84395ca`

- **Propuesta de la IA:** arreglar la pantalla del alta sumando topes duros (`max-height: calc(100dvh - N px)`) sobre el scroller, ajustando el número de píxeles cada vez que algo seguía cortado.
- **Corrección:** rearmar el layout como `grid` anclado a `100dvh` donde cada zona (sidebar, contenido) gestiona su propio scroll; el formulario usa solo `flex + min-height:0`, sin cálculos de altura.
- **Motivo:** los `calc()` tapaban el síntoma y rompían otra cosa (espacio muerto, barra ausente con zoom). Un scroll interno solo existe si la caja tiene altura dura; eso se logra con la estructura, no con números mágicos.

### 6. Retorno a la agenda: history.state → search param tipado — 28/12/2026 · fixes post-F4 · `8178dae`

- **Propuesta de la IA:** llevar los filtros de origen de la agenda hacia `/agenda/nueva` y la ficha en `history.state` (`state={{ from: window.location.pathname + ... }}`).
- **Corrección:** `from` viaja como **search param** validado por un schema Zod compartido (`agendaFromSearchSchema`); `localStorage` queda solo como fallback para entradas directas.
- **Motivo:** en Día/Semana el state se calculaba contra una URL desactualizada y se perdían los filtros; además el state no es inspeccionable ni sobrevive recargas duras. Como query string, validateSearch lo coacciona igual que cualquier filtro y el retorno quedó demostrable (test E2E "filtrar por estado sincroniza la URL").

### 7. Parpadeo de la Agenda: identidades inestables → claves por valor — 28/12/2026 · F4 · `de43e06`

- **Propuesta de la IA:** dependencias de `useEffect` con el objeto `search` de la ruta y funciones recreadas en cada render del hook; volver a `status="loading"` en toda re-consulta.
- **Corrección:** clave de consulta derivada de **valores** primitivos, funciones del hook memoizadas (`useCallback([])`), fetcher guardado en ref, y skeleton solo cuando no hay datos en pantalla (la vista anterior queda con `aria-busy`).
- **Motivo:** objetos de nueva identidad en cada render provocaban refetches en cadena y un flash skeleton↔tabla visible. Lo detecté al usar la app, no el typechecker: los efectos dependen de identidad referencial, y eso hay que pensarlo, no compilalo.

### 8. Errores del servidor invisibles en el alta compuesta — 28/12/2026 · F5 · `ef5f268`

- **Propuesta de la IA:** aplicar los `issues` de la API directo con `form.setError(issue.path, …)`, asumiendo que el path coincide con el nombre del campo.
- **Corrección:** mapa explícito `ISSUE_FIELD_MAP` que traduce `dateTime` → (`fecha`, `hora`) y manda todo path desconocido a un campo visible; el toast muestra el mensaje del primer issue.
- **Motivo:** el contrato comparte el campo compuesto `dateTime`, pero el formulario lo divide en dos controles; `setError("dateTime")` guardaba el error bajo una clave inexistente y el usuario solo veía un toast genérico. Un bug de UX invisible para los tipos.

## Herramientas usadas en esta tanda (F1–F5)

Las correcciones 1–3 corresponden a la etapa inicial. De acá en adelante, mismo asistente (Claude Code sobre OpenCode) y mismo criterio: el código generado se revisa, se prueba en navegador real (headless y manual) y recién ahí se commitea; cada fix reportado por uso real quedó registrado arriba con su commit.


- **Propuesta de la IA:** el plan técnico y el roadmap usaban React Router, con los filtros de la agenda gestionados a mano en un hook con `useSearchParams()`.
- **Corrección:** **TanStack Router** con rutas tipadas; los filtros pasan como search params validados en la ruta con `validateSearch` + `appointmentFiltersSchema`.
- **Motivo:** el punto [4] trata a la URL como fuente de verdad de los filtros; con TanStack Router esos parámetros quedan tipados en compile-time y se validan al entrar con el mismo Zod de la API, mientras que con React Router esa sincronización quedaba artesanal en el hook y sin garantías de tipos.
