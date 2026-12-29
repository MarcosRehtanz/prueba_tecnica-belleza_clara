# Sistema de diseño v2 — Belleza Clara

Paleta **Ciruela**, tipografía del sistema e íconos SVG propios (sin emojis). Todo
lo visual sale de **tokens** (`apps/web/src/styles/tokens.css`) y de **componentes
base** (`apps/web/src/components/ui/`). Las pantallas no definen botones, tablas
ni tarjetas propias.

Catálogo vivo: **`/estilos`** con `pnpm dev` (solo existe en desarrollo).

## Reglas

1. **Nada suelto**: en los `.module.css` no van colores hex, tamaños de letra en
   px, sombras ni z-index numéricos. Si falta algo, se agrega un token.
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

Preparado para tema oscuro: los componentes solo usan tokens semánticos; un
`[data-theme="dark"]` que los reasigne alcanzaría (no implementado).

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
| `Form.module.css` | Formularios: columna, grupos (`fieldset`), dos campos por fila, casillas |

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
`Toast` (avisos fuera del fondo inerte).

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
- **Ficha de la cita en dos columnas:** a la izquierda, la clienta, el horario y el detalle; a la derecha, el cobro (precio, descuento, medio de pago, comisión y lo que queda para el estudio).

## Regresión visual

`pnpm test:visual` compara 18 vistas —15 pantallas (incluidas `/estilos` y las
cuatro pestañas de Caja: `caja`, `caja-cuentas`, `caja-gastos`,
`caja-comisiones`) y 3 estados (`modal-nueva-cita-errores`,
`modal-completar-medio-de-pago`, `caja-ganancia-por-rubro`)— en escritorio,
tablet y móvil (54 capturas) contra las referencias de
`e2e/visual/__screenshots__/`, con la demo sembrada en una fecha fija y el reloj
del navegador congelado. Tras un cambio de diseño querido:
`pnpm test:visual:update` y revisar las imágenes nuevas antes de commitear.
Las referencias son de Linux + Chromium (las fuentes cambian entre sistemas).
