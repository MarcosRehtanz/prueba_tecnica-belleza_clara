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

- **Propuesta de la IA:** el plan técnico y el roadmap usaban React Router, con los filtros de la agenda gestionados a mano en un hook con `useSearchParams()`.
- **Corrección:** **TanStack Router** con rutas tipadas; los filtros pasan como search params validados en la ruta con `validateSearch` + `appointmentFiltersSchema`.
- **Motivo:** el punto [4] trata a la URL como fuente de verdad de los filtros; con TanStack Router esos parámetros quedan tipados en compile-time y se validan al entrar con el mismo Zod de la API, mientras que con React Router esa sincronización quedaba artesanal en el hook y sin garantías de tipos.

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
- **Motivo:** objetos de nueva identidad en cada render provocaban refetches en cadena y un flash skeleton↔tabla visible. Lo detecté al usar la app, no el typechecker: los efectos dependen de identidad referencial, y eso hay que pensarlo, no compilarlo.

### 8. Errores del servidor invisibles en el alta compuesta — 28/12/2026 · F5 · `ef5f268`

- **Propuesta de la IA:** aplicar los `issues` de la API directo con `form.setError(issue.path, …)`, asumiendo que el path coincide con el nombre del campo.
- **Corrección:** mapa explícito `ISSUE_FIELD_MAP` que traduce `dateTime` → (`fecha`, `hora`) y manda todo path desconocido a un campo visible; el toast muestra el mensaje del primer issue.
- **Motivo:** el contrato comparte el campo compuesto `dateTime`, pero el formulario lo divide en dos controles; `setError("dateTime")` guardaba el error bajo una clave inexistente y el usuario solo veía un toast genérico. Un bug de UX invisible para los tipos.

## Herramientas usadas en esta tanda (F1–F5)

Las correcciones 1–3 corresponden a la etapa inicial. De acá en adelante, mismo asistente (Claude Code sobre OpenCode) y mismo criterio: el código generado se revisa, se prueba en navegador real (headless y manual) y recién ahí se commitea; cada fix reportado por uso real quedó registrado arriba con su commit.

## Revisión integral asistida — 28/12/2026 · F11

A pedido del autor, la IA hizo una revisión técnica y visual completa contra las reglas de `PLAN_TECNICO.md` (lectura de código por dos revisores independientes + recorrido de la app en escritorio, tablet y móvil) y luego aplicó los arreglos en la rama `fix/revision-reglas`, **pendientes de revisión humana antes del merge**. Lo que encontró, porque es justo el tipo de error que hay que registrar:

- **Errores propios de código generado antes:** validar "hasta 2 decimales" con `Number.isInteger(n * 100)` (falla con `19,99` por coma flotante, y hacía fallar ~1 de cada 3 corridas del E2E de gastos); revertir el optimista restaurando una foto entera del resumen (pisaba cambios concurrentes); un `requestIdleCallback` "cancelado" con `cancelAnimationFrame`; `upsert` de clientas por teléfono que renombraba a otra clienta en silencio; modales sin foco atrapado y con Escape compartido (cerraba los dos y se perdía el alta).
- **Desvíos entre reglas y pantalla:** resumen de la agenda que no correspondía al calendario; altas/ediciones de catálogo sin confirmación (regla 3); precio cobrado vacío en pantalla; `PLAN_TECNICO` todavía con duración y `employeeId`.
- **Lección:** los tests en verde no lo detectaron porque los montos de prueba eran siempre `.5` y los E2E solo buscaban el texto "COMPLETADA". Se agregaron tests con los casos que fallaban (montos `.99`, reversión concurrente, URL inválida, citas superpuestas, foco en modales).

## Caja y cuenta, comisiones y análisis — 28/12/2026 · F15

La IA implementó la funcionalidad (medio de pago por cita, comisiones, saldos con arqueo, gastos fijos, análisis por período) en la rama `fix/revision-reglas`, **pendiente de revisión humana antes del merge**. Las decisiones de producto las tomó el autor: solo comisión por porcentaje (el alquiler de box queda para después), % por empleada, un único medio de pago por cita y roles en PosMVP. Quedó propuesto y **sin implementar**: retiros de la dueña y movimientos entre Caja y Cuenta, alquiler de box, exportación para el contador y tope de monotributo (en `ROADMAP.md` › PosMVP).

- **Decisiones técnicas a revisar:** la regla "medio de pago y comisión solo en completadas" se garantiza en la base con triggers (no solo en la ruta); la comisión se redondea por cita y en centavos, para que la liquidación coincida con la suma de las citas; la vista previa de "Repetir gastos fijos" y lo que copia la API usan la misma función de `shared` (`fixedExpensesToCopy`), así la pantalla no puede prometer algo distinto de lo que se guarda.
- **Verificación:** shared 62 · api 80 · web 30 tests, 15 E2E y 54 capturas de regresión visual en verde; lint y tipos limpios. Los datos de la demo (`seed.json`) se regeneraron con el script y validan contra los mismos esquemas que la API.

## Paginado real en el servidor — 29/12/2026 · F16

El autor preguntó si Clientas paginaba en el servidor; no lo hacía: traía todo y cortaba en el navegador, igual que Servicios, Empleadas y las listas de Caja. Pidió paginado en todas las listas. Las decisiones de alcance fueron suyas: el calendario queda como está (ya pide solo el período), el buscador de clienta consulta al servidor y se agregan buscadores donde sirven.

- **Error de la IA detectado por las E2E:** en las pestañas de Caja, buscar, filtrar o paginar volvía al Resumen. El navegador de la ruta padre (`getRouteApi("/caja").useNavigate()`) navega a `/caja` si no se le indica destino. Se corrigió indicando la pestaña (`to: "/caja/gastos"`, etc.) y la prueba ahora también verifica la ruta, no solo el parámetro.
- **Decisiones técnicas a revisar:** los movimientos se arman con un `UNION ALL` en SQL para ordenarlos y paginarlos en la base, en vez de juntarlos en memoria; los totales de las tarjetas los calcula la API sobre todo el filtro.

## Lo que faltaba para el MVP — 29/12/2026 · F17

La IA implementó lo que quedaba para cerrar el MVP: editar y reprogramar citas, reabrirlas y corregir el medio de pago, completar solo desde el día de la cita, avisos de superposición y de teléfono repetido, ficha de clienta, retiros y pases entre Caja y Cuenta, respaldo de la base, CI y carga diferida por pantalla. Las decisiones de alcance fueron del autor: el calendario no se pagina; quedan fuera del MVP pagos mixtos, alquiler de box, exportación para el contador, horario configurable, portal de reservas y roles. La revisión con lector de pantalla, la prueba en un clon limpio en otra PC y el acceso del evaluador quedan como tareas del autor.

Errores encontrados en esta tanda (de la IA o que los tests no veían):

- **Un clon limpio no arrancaba.** `pnpm install` fallaba porque pnpm ≥ 11 ya no lee `pnpm.onlyBuiltDependencies` de `package.json` (pasó a `allowBuilds` en `pnpm-workspace.yaml`), y `packages/shared/dist` no se compilaba en ningún paso: en la máquina de desarrollo existía de antes, así que nadie lo notaba. Ahora lo compila `postinstall` y cada comando antes de correr, y la CI lo prueba desde cero.
- **La superposición contaba 30 minutos exactos.** La diferencia con `julianday` daba 29,9999 minutos para 30 exactos y una cita a las 10:30 "chocaba" con una a las 10:00. Se redondea a minutos.
- **El foco al título se perdía con la carga diferida.** El título de la pantalla nueva aparecía unos cuadros después y el foco no llegaba; y en desarrollo (StrictMode corre los efectos dos veces) una marca de "primera vez" hacía que el foco se moviera en la carga inicial. Ahora se busca el título nuevo durante un momento y se compara contra la última ruta atendida.
- **La regresión visual no detectaba botones nuevos.** Con tolerancia del 1 % (unos 11.000 píxeles en escritorio) dos botones agregados pasaban en verde. Se cambió a `maxDiffPixels: 100` y aparecieron referencias que estaban viejas; se regeneraron y revisaron.

- **Verificación:** shared 70 · api 93 · web 30 tests, 23 E2E y 54 capturas visuales estables en dos corridas con el límite estricto; lint, tipos y build limpios.

## Tema oscuro, marca y manual en PDF — 29/12/2026 · F18–F19

La IA implementó el tema oscuro con la navegación responsive (F18), la marca y el manual en PDF enlazado desde cada pantalla (F19). Las decisiones fueron del autor: el nombre **Ciruela** y que el logo vaya en la app y en el manual; que el manual sea un PDF propio, sin video ni tutorial guionado (la IA había arrancado con guiones para videos y el autor la frenó); y que cada pantalla enlace su sección y el menú permita descargarlo. El primer logo se leía como una manzana: se rehízo con cuerpo ovalado y el surco corrido al costado.

Errores encontrados en esta tanda:

- **La vista Lista quedaba vacía al entrar con su botón.** La consulta en reposo (la de la vista que no se muestra) usaba la clave `""`, igual que la lista sin filtros: al pasar a Lista la clave no cambiaba y quedaba el resultado vacío del reposo. Ningún test cubría ese camino (entrar a la lista con su botón y sin filtros). Se le dio una clave propia y se sumó la E2E.
- **Capturas con la franja de "Modo prueba".** Un paso que fallaba antes de apagar "Simular error" (que vive en `sessionStorage`) dejaba la franja en todas las capturas siguientes. Se corrigió el paso y se recapturó todo, revisando las imágenes una por una.
- **El índice no coincidía con el pie de página.** La portada no se numera, así que la página física es la del cuerpo + 1. Las páginas que usa la app se toman de los destinos de los enlaces del índice del PDF (no de buscar el texto), se verifica que la segunda pasada no las mueva y se comprobaron a mano las 18 secciones.
- **El selector de tema se coló en la columna de íconos de tablet** al reordenar el pie del menú lateral. Lo detectó la revisión visual, no los tests.

- **Verificación:** 194 tests unitarios, 32 E2E y 75 capturas visuales estables en dos corridas; lint, tipos y build limpios; CI en verde.
