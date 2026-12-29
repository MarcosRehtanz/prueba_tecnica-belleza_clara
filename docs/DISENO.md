# Sistema de diseño v2 — Ciruela

Paleta **Ciruela**, tipografía del sistema e íconos SVG propios (sin emojis). Todo
lo visual sale de **tokens** (`apps/web/src/styles/tokens.css`) y de **componentes
base** (`apps/web/src/components/ui/`). Las pantallas no definen botones, tablas
ni tarjetas propias.

Catálogo vivo: **`/estilos`** con `pnpm dev` (solo existe en desarrollo).

## Marca

**Ciruela** (antes "Belleza Clara", el nombre del enunciado). El logo es una ciruela con su surco, tallo y hoja, con la misma luz arriba a la izquierda que el resto de la interfaz: `apps/web/public/favicon.svg` (favicon y marca del menú; se lee desde 16 px y funciona en claro y en oscuro). Es la única pieza con colores propios fuera de los tokens, porque es una ilustración y no un componente. En el menú lateral va con el nombre, en la columna de íconos de tablet queda solo el logo y en el celular va en la barra superior.

## Reglas

1. **Nada suelto**: en los `.module.css` no van colores hex, tamaños de letra en
   px, sombras de elevación ni z-index numéricos. Si falta algo, se agrega un token.
   Quedan permitidas las medidas de maquetación en px (anchos de columna, alturas
   de franja, bordes de 1 px) y los `box-shadow` que dibujan líneas o anillos de
   foco con colores de los tokens.
2. **El rojo es solo para errores, acciones destructivas y negativos.** Los
   estados normales usan marca (pendiente), éxito (completada) o neutro (cancelada).
3. **Nunca solo color**: cada estado lleva ícono y texto (cancelada además tachada).
4. **Contraste AA verificado** para cada par texto/fondo (ratios en el
   encabezado de `tokens.css`); bordes de controles ≥ 3:1.
5. **Un componente por rol**: un único `Button`, una única tabla, un único
   resumen (`StatCards`) para Agenda y Caja.
6. **Táctil**: en pantallas táctiles los controles crecen a 44 px (`pointer: coarse`).

## Tokens

| Grupo | Tokens |
|---|---|
| Superficies | `--bg`, `--surface`, `--surface-sunken`, `--border`, `--border-strong`, `--overlay` |
| Texto | `--text`, `--text-subtle`, `--muted` |
| Marca | `--primary`, `--primary-hover`, `--primary-contrast`, `--primary-subtle`, `--primary-subtle-hover`, `--primary-muted` |
| Semánticos | `--success(-bg)`, `--warning(-bg)`, `--danger(-bg)`, `--danger-hover`, `--neutral-bg` |
| Tipografía | `--fs-xs` 12 · `--fs-sm` 13 · `--fs-md` 14 · `--fs-base` 16 · `--fs-lg` 18 · `--fs-xl` 22; pesos `--fw-regular/medium/semibold/bold`; `--lh-tight/snug/normal`; `--tracking-caps` |
| Espaciado (base 4) | `--space-0_5` 2 · `-1` 4 · `-1_5` 6 · `-2` 8 · `-3` 12 · `-4` 16 · `-5` 20 · `-6` 24 · `-8` 32 · `-10` 40 |
| Controles | `--control-h-sm` 32 (36 táctil) · `--control-h-md` 40 (44 táctil) |
| Forma | `--radius-xs` 4 · `-sm` 6 · `-md` 8 · `-lg` 10 · `-full` |
| Elevación | `--shadow-sm`, `--shadow-md` (listas, avisos), `--shadow-lg` (modales) |
| Capas | `--z-sticky`, `--z-sticky-2`, `--z-dropdown`, `--z-modal-backdrop`, `--z-modal`, `--z-toast` |

Los componentes solo usan tokens semánticos: el tema oscuro es un
`[data-theme="dark"]` que los reasigna (ver "Tema oscuro").

## Componentes base (`components/ui/`)

| Componente | Uso |
|---|---|
| `Button` | `variant`: `primary` · `secondary` · `neutral` · `success` · `danger` · `dangerOutline` · `ghost`; `size`: `sm`/`md`; `icon`, `loading`. `ButtonLink` para navegación y `buttonClass()` para darle aspecto de botón a un `<Link>` |
| `IconButton` | Solo ícono, `label` obligatorio (nombre accesible) |
| `Badge`, `StatusBadge`, `ActiveBadge` | Etiquetas; `StatusBadge` es la ÚNICA fuente del aspecto de un estado de cita (`compact` para el calendario) |
| `PageHeader`, `layoutStyles.page` | Encabezado de pantalla (h1 a la misma altura en todas) y columna con ritmo único |
| `StatCards` | Tarjetas de resumen (Agenda y Caja); en móvil, una fila con scroll. Cada ítem acepta `compare: { previous, label, higherIsBetter }`: muestra la variación porcentual contra el período anterior con ▲/▼ **y el signo en el texto** ("▲ +12 % vs. 1–15 nov"; la flecha es `aria-hidden`), en verde si el cambio es bueno y en rojo si es malo; `higherIsBetter: false` invierte el criterio (gastos) y `null` lo deja neutro, sin color (comisiones). Sin valor anterior dice "Sin datos para comparar"; sin cambio, "Igual que …". `hint` agrega un texto secundario bajo el valor |
| `TabNav` | Pestañas de una sección (Caja). Son **enlaces** dentro de un `<nav aria-label>`, no `role="tab"`: cada pestaña tiene su URL (atrás/adelante y compartir funcionan) y la activa lleva `aria-current="page"`, que es también lo que la subraya en CSS |
| `Toolbar` | Barra de una sección: controles y totales a la izquierda, acciones a la derecha; se acomoda en varias líneas si no entra |
| `Card`, `DescriptionList`, `SegmentedControl`, `Actions`, `Hint` | Contenedores, ficha etiqueta/valor, conmutador de vistas, pie de formularios |
| `Pagination` | Anterior / Página X de Y / Siguiente |
| `Table.module.css` | Tabla única: encabezado hundido, números a la derecha con dígitos tabulares, acciones al final, fila dada de baja. Con la clase `stack` + `data-label` en cada celda, en móvil (< 600 px) cada fila se vuelve una tarjeta. En la tabla apilada, la celda de encabezado de fila (`th[scope="row"]`, p. ej. el nombre de la empleada) pasa a ser el título de la tarjeta; el `tfoot` (totales) se muestra como una tarjeta más con borde marcado, y las celdas vacías (columnas sin total) no ocupan lugar |
| `Form.module.css` | Formularios: columna, grupos (`fieldset`), dos campos por fila, casillas. `.notice` (F17): aviso dentro del formulario con borde de aviso, texto y una acción al costado (se acomoda en dos líneas si no entra); lo usa "Ese teléfono ya es de X" con el botón "Usar a X", con `role="status"` |

Fuera de `ui/`: `ChoiceGroup` (opciones excluyentes como radios nativos dentro
de un `fieldset` con `legend`: el lector anuncia la pregunta, las flechas cambian
de opción y toda la tarjeta es objetivo táctil; la seleccionada se resalta con
`:has(input:checked)` y el foco con `:has(input:focus-visible)`, sin estado
extra en JS; error con `role="alert"`), `PaymentMethodField` (`ChoiceGroup` de
Efectivo/Transferencia con la ayuda "Entra a Caja" / "Sale de Cuenta" según
`direction`), `StatusChangeDialog` (confirmación de completar o cancelar una
cita en la Agenda y la ficha; al completar pregunta "¿Cómo pagó?", Efectivo por
defecto), `Field` (etiqueta + `*` accesible + error con ícono y borde rojo),
`Modal` (pila, foco atrapado), `ConfirmDialog` (toda escritura), `states.tsx`
(`EmptyState`, `ErrorState` con ícono, `Skeleton` con la forma de la pantalla),
`Toast` (avisos fuera del fondo inerte), `OverlapWarning` (F17: aviso de que la
empleada ya tiene otra cita a menos de 30 min, en el alta y en la edición;
ícono de pendiente + texto + lista de las citas cercanas, con color de aviso y
`role="status"` para que el lector lo anuncie sin interrumpir; no bloquea el
guardado) y `EditAppointmentForm` (modal de edición de una cita pendiente).

## Gráficos (`components/charts/`)

HTML y CSS, sin librerías. Siguen el método de la skill *dataviz*: primero la forma, el color al final y validado con script.

- **Paleta categórica** (`--viz-1` ciruela, `--viz-2` ámbar, `--viz-3` azul), con orden fijo y sin reciclar colores. La validó `validate_palette.js` contra fondo blanco: banda de luminosidad, croma y separación para daltonismo (ΔE ≥ 23) y para visión normal. El ámbar queda por debajo de 3:1 contra el fondo, así que todo gráfico muestra sus valores en texto y tiene una tabla de datos para lectores de pantalla. El texto dentro de cada color usa `--viz-N-on` (≥ 4,5:1).
- **Significado fijo en Caja:** 1 = ganancia o lo que queda para el estudio, 2 = comisiones, 3 = gastos o transferencias. Cada gráfico lleva su leyenda, para que el color nunca sea la única pista.
- **`SegmentedBar`:** barra alta de 28 px con el porcentaje adentro solo si entra, más una leyenda con los montos. Es el número principal de Caja: en qué se fue cada peso que entró.
- **`ColumnChart`:** una sola serie, columnas de 24 px como máximo con punta redondeada, grilla tenue, ticks redondos (`formatCompactMoney`) y rótulos del eje selectivos. Tooltip al pasar el mouse y tabla oculta con todos los valores.
- **`BarList`:** barras horizontales ordenadas, apilables, con 2 px de aire entre partes y el valor al final.
- **`ThinBar`:** barra de 8 px sin texto, para filas densas. Siempre va con su leyenda o sus filas al lado.
- **Número principal:** un solo número grande por vista (48 px; 36 px en móvil), en la misma tipografía.

- **`InlineBar`:** barra de magnitud dentro de una celda (Clientas: total cobrado; Servicios: vendido en el mes). El largo es relativo al máximo de la columna y el valor siempre va en texto.

### Listados paginados

- **`SearchField`** (`components/ui/SearchField.tsx`): buscador con rótulo e ícono. El texto vive en la URL, pero se escribe recién cuando la persona deja de tipear (300 ms); si la URL cambia por otro lado (atrás o "Limpiar búsqueda"), el campo se sincroniza.
- **`Pagination`** con total y sustantivo ("Página 1 de 3 · 24 clientas"). La página siempre va en la URL.
- **Búsqueda sin resultados:** `EmptyState` con el ícono de buscar, el texto buscado y el botón "Limpiar búsqueda".
- **`Toolbar`** alinea sus controles abajo, para que un buscador con rótulo quede a la altura de los botones.

### Personas y tarjetas

- **`Avatar` / `PersonCell`** (`components/ui/Avatar.tsx`): iniciales en un círculo, decorativas (`aria-hidden`; el nombre va siempre al lado). Aparecen en Clientas, en la lista de la Agenda, en la ficha, en Empleadas y en Comisiones. Si la persona está apagada (sin citas, cancelada o dada de baja), el círculo pasa a gris.
- **Tabla apilada con `td.lead`:** en móvil, la celda principal (la persona) se vuelve el título de la tarjeta, sin rótulo, y va primero aunque no sea la primera columna.
- **Pantallas con resumen arriba:** todas usan `StatCards` (Agenda, Servicios, Empleadas, Clientas y las pestañas de Caja). `format: "percent"` muestra porcentajes.
- **Empleadas en tarjetas:** el equipo es chico, así que se ve completo, sin paginar, con lo que cada una hizo en el mes en curso (el mismo cálculo que Caja).
- **Ficha de clienta** (`/clientas/$id`, F17): mismo esquema que el resto (`PageHeader` con "Volver a Clientas", `StatCards` y tabla paginada con el historial; vacío con acción "Ir a la agenda").
- **Ficha de la cita en dos columnas:** a la izquierda, la clienta, el horario y el detalle; a la derecha, el cobro (precio, descuento, medio de pago, comisión y lo que queda para el estudio).

## Carga diferida por pantalla

La Agenda (pantalla de inicio) y el alta de cita van en el paquete principal; el
resto de las pantallas se descarga al abrirla (`lazyRouteComponent` en
`router.tsx`). React y las demás librerías van en archivos propios
(`vite.config.ts`), que el navegador reutiliza de su caché entre versiones. El
archivo principal pasó de 567 KB a 85 KB.

Como el título de la pantalla nueva puede aparecer unos cuadros después,
`usePageFocus` (`routes/__root.tsx`) lo busca durante un momento y le da el
foco apenas aparece, salvo que la persona ya haya movido el foco. Compara contra
la última ruta atendida (no contra una marca de "primera vez"), así en
desarrollo, con los efectos dobles de StrictMode, no roba el foco en la carga
inicial.

## Responsive

Revisado con un recorrido automático (script de una sola vez, con Playwright) de 21 pantallas y modales en 6 anchos (320, 360, 390, 768, 1024 y 1366 px; táctil hasta 768) más capturas a ojo. Reglas que quedaron:

- **Nada empuja la pantalla hacia el costado.** Solo tienen scroll lateral los contenedores pensados para eso: el calendario, la fila de tarjetas de resumen y las tablas en tablet. Una grilla que se pueda achicar usa `minmax(0, 1fr)`, no `1fr`, que no baja de su contenido.
- **Calendario (Semana y Día):** la fila de los días queda fija arriba y la columna de horarios fija a la izquierda (`position: sticky`), con la esquina fija en los dos sentidos (`--z-sticky-3`).
- **Tablas en tablet:** si son más anchas que la pantalla, la columna de **acciones** queda fija a la derecha. En celular (≤ 600 px) cada fila pasa a ser una tarjeta encabezada por la persona o el concepto (`td.lead`).
- **Celular angosto (≤ 420 px):** las pestañas de Caja van en una grilla de 2 × 2 (el menú es el deslizable, ver "Navegación por ancho"). El rótulo del período puede ir en dos líneas, y los botones de una barra de herramientas ocupan el ancho con salto de línea.
- **Objetivos de toque:** 24 px como mínimo en todo (WCAG 2.5.8), incluidos "+N más" y los enlaces de las filas. En pantallas táctiles, botones, conmutadores, menú y enlaces de fila llegan a 44 px (`--control-h-sm` y `--control-h-md`).
- **Textos que no se parten:** teléfonos, fechas y nombres dentro de tablas (`white-space: nowrap`); lo que pasa a dos líneas es el servicio o el concepto.
- `e2e/tests/responsive.spec.ts` lo verifica: sin scroll lateral a 320 px, menú y pestañas completos a la vista, y horarios fijos al desplazar el calendario.

## Navegación por ancho

- **Escritorio (≥ 1100 px):** menú lateral completo, con el selector de tema al pie.
- **Tablet (601–1099 px):** columna de íconos de 72 px. El nombre de cada destino queda oculto a la vista pero es el nombre accesible y aparece al pasar el mouse. Arriba, "Expandir el menú" (☰) abre el menú completo deslizándolo desde la izquierda.
- **Celular (≤ 600 px):** barra superior con el botón de menú (☰) y la marca; el mismo menú deslizable.
- **El menú deslizable es un `Modal` en su variante `drawer`:** foco atrapado, el resto inerte, Escape y ✕ para cerrar, y foco devuelto al botón que lo abrió. Al elegir un destino se cierra solo y el foco va al título de la pantalla nueva (`restoreFocus`). Entra deslizándose (`--duration-drawer`), sin animación si se pidió reducir el movimiento.
- Reemplaza a la barra superior con los 5 destinos, que se veía mal en tablet y celular.

## Tema oscuro

- **Cómo se aplica:** `data-theme="dark"` en `<html>` reasigna los mismos tokens semánticos (`styles/tokens.css`), así que los componentes no cambian. La preferencia (Claro / Oscuro / Sistema) se guarda en `localStorage` (`bc-theme`). Con "Sistema" se sigue `prefers-color-scheme` y se actualiza si el sistema cambia (`hooks/useTheme.ts`). Un script en `index.html` lo aplica antes de dibujar, para que no haya un destello claro al cargar.
- **No es un claro invertido:** cada color se eligió para fondo oscuro y se verificó el contraste AA de cada par texto/fondo (los números están en el comentario de los tokens). La marca se aclara (`--primary`) y los botones sólidos llevan texto oscuro (`--primary-contrast`). `color-scheme: dark` pone oscuros los controles nativos (fecha, scroll).
- **Gráficos:** paleta propia para el fondo oscuro (`--viz-1..3` = `#c45f92`, `#c78530`, `#4a8fd8`), validada con `validate_palette.js --mode dark` contra `#1d171a`: banda de luminosidad, croma, daltonismo y contraste. El texto dentro de las barras va oscuro (`--viz-N-on`). Los globos de ayuda usan `--tooltip-bg` y `--tooltip-text`.
- **Selector (`ThemeToggle`):** tres botones con `aria-pressed`, al pie del menú lateral en escritorio y dentro del menú deslizable en tablet y celular.
- **Pruebas:** la regresión visual suma 15 capturas en oscuro (7 pantallas en escritorio y celular, más el modal de completar). `e2e/tests/tema.spec.ts` verifica que siga al sistema, que la elección se guarde y que no haya destello.

## Regresión visual

`pnpm test:visual` compara 20 vistas —17 pantallas (incluidas `/estilos`, las
cuatro pestañas de Caja: `caja`, `caja-cuentas`, `caja-gastos`,
`caja-comisiones`, la ficha de cita completada y pendiente, y la ficha de
clienta) y 3 estados (`modal-nueva-cita-errores`,
`modal-completar-medio-de-pago`, `caja-ganancia-por-rubro`)— en escritorio,
tablet y móvil (60 capturas), más 15 en tema oscuro (75 en total), contra las referencias de
`e2e/visual/__screenshots__/`, con la demo sembrada en una fecha fija y el reloj
del navegador congelado. Tras un cambio de diseño querido:
`pnpm test:visual:update` y revisar las imágenes nuevas antes de commitear.
Las referencias son de Linux + Chromium (las fuentes cambian entre sistemas), y
por eso la regresión visual no corre en la CI.

**Tolerancia:** `maxDiffPixels: 100` por captura (`e2e/playwright.visual.config.ts`),
un límite absoluto y chico. Antes era un porcentaje (1 %, unos 11.000 píxeles en
escritorio) y dos botones nuevos pasaban sin detectarse; con el límite estricto
aparecieron referencias viejas, que se regeneraron. Las corridas dan capturas
idénticas, así que no hace falta más margen.
