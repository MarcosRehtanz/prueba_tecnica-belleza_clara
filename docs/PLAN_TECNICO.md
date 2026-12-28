# Plan técnico — Mini-ERP para estudios de estética (MVP)

**Stack:** monorepo con **pnpm workspaces**.

| Paquete | Tecnología |
|---|---|
| `apps/web` | React + Vite + TypeScript |
| `apps/api` | Node.js + Express + TypeScript |
| `packages/shared` | Esquemas Zod y tipos compartidos |
| `e2e/` | Playwright |

---

## 1. Alcance

### MVP

- **Servicios:** alta y listado (nombre, duración en minutos, precio).
- **Empleadas:** alta y listado (nombre, especialidad).
- **Agenda de citas (flujo principal):**
  - crear cita (clienta, servicio, empleada, fecha/hora, notas);
  - cambiar estado (`pendiente` → `completada` / `cancelada`);
  - filtrar por búsqueda, estado, empleada y página;
  - ver el resumen de caja (ingresos de citas completadas).

### PosMVP

- Portal público de reservas para clientas.
- Roles de usuario / login de empleadas.
- Control avanzado de inventario de insumos.

---

## 2. Arquitectura del monorepo

```text
prueba_tecnica-belleza_clara/
├── package.json              # Scripts raíz: dev, typecheck, lint, test:e2e
├── pnpm-workspace.yaml       # apps/*, packages/*, e2e
├── tsconfig.base.json        # strict: true
├── packages/
│   └── shared/               # Contratos y validaciones compartidas
│       └── src/
│           ├── schemas.ts    # Esquemas Zod (citas, servicios, empleadas, filtros)
│           ├── types.ts      # Tipos inferidos con z.infer<>
│           ├── errors.ts     # Formato de error { message, issues } + helpers
│           └── index.ts      # Exportaciones públicas del paquete
├── apps/
│   ├── api/                  # Backend Express
│   │   └── src/
│   │       ├── index.ts      # Servidor + CORS + manejo de errores
│   │       ├── store.ts      # Persistencia en archivo JSON (interfaz `Store`) con datos iniciales
│   │       └── routes/       # /api/appointments, /api/services, /api/employees
│   └── web/                  # Frontend React
│       └── src/
│           ├── api/          # Cliente fetch con AbortSignal
│           ├── hooks/        # useAppointments (optimista + URL params + abort)
│           └── components/   # AppointmentForm, AppointmentList, SummaryCards, estados
├── e2e/                      # Playwright: flujo principal + respuestas en desorden
├── README.md
└── MANUAL.md                 # Manual para usuaria no técnica
```

**Comando único:** `pnpm dev` en la raíz levanta `apps/api` (puerto `3001`) y `apps/web` (puerto `5173`, con proxy `/api` → `3001`) en paralelo.

---

## 3. Modelo de datos y endpoints

### Entidades (`packages/shared`)

- **Service:** `id`, `name`, `durationMin`, `price`
- **Employee:** `id`, `name`, `specialty`
- **Appointment:** `id`, `clientName`, `clientPhone`, `serviceId`, `employeeId`, `dateTime` (ISO), `status` (`"pending" | "completed" | "cancelled"`), `priceSnapshot`, `notes`

### Reglas de campos y listado (acuerdadas 26/12/2026; las codifica `packages/shared`)

| Ítem | Regla |
|---|---|
| Horario del calendario | Fijo 9:00–20:00 en franjas de 30 min (`daySlots()` en `apps/web/src/utils/calendar.ts`). La dueña no puede ampliar apertura/cierre todavía — decisión tomada en F4b; parametrizarlo queda registrado como pendiente (configuración del estudio) |
| Categoría de servicio | Enum cerrado `PELO, UNAS, FACIALES, DEPILACION, MAQUILLAJE, CORPORAL` (etiquetas en español). Obligatoria al crear/editar. Filtrable en la agenda vía el servicio de cada cita |
| Nombre de clienta | 2–80 caracteres; error: *"El nombre de la clienta debe tener al menos 2 caracteres"* |
| Teléfono | 6–20 caracteres; solo dígitos, espacios, `+` y `-` |
| Fecha/hora de cita | Formato `AAAA-MM-DDTHH:mm` (la salida de `datetime-local`); **al crear se rechaza una fecha pasada**; cambiar el estado de una cita pasada sí está permitido |
| Notas | Opcionales, máximo 500 caracteres |
| Servicio | Nombre 2–60; duración entera de 5–480 minutos; precio ≥ 0 |
| Empleada | Nombre y especialidad de 2–60 caracteres cada uno |
| Cambio de estado | `PATCH` solo acepta `completed` o `cancelled`, y solo desde `pending` |
| Orden del listado | `dateTime` descendente (más recientes primero) |
| Paginación | `page` default 1; `limit` default 10, máximo 50 |
| Resumen de caja | Calculado sobre el **conjunto filtrado** (no sobre todas las citas) |
| Filtros | `q` hasta 100 caracteres; vacío cuenta como "no enviado" |

### Endpoints (`apps/api`)

| Método | Ruta | Descripción |
|---|---|---|
| `GET` | `/api/health` | Estado del servidor |
| `GET` / `POST` | `/api/services` | Listar / crear servicios |
| `GET` / `POST` | `/api/employees` | Listar / crear empleadas |
| `GET` | `/api/appointments?q=&status=&employeeId=&page=&limit=` | Devuelve `{ items, total, page, totalPages, summary }` |
| `POST` | `/api/appointments` | Crear cita |
| `PATCH` | `/api/appointments/:id/status` | Cambiar estado; acepta `?simulateError=true` para forzar un `500` |

---

## 4. Cómo se cumple cada punto del núcleo obligatorio

### Reglas de interacción obligatorias (aplican a toda pantalla con datos)

1. **Consulta primero.** La pantalla muestra el listado por defecto; no abre ningún formulario vacío al entrar.
2. **Habilitar para escribir.** Agregar, editar o borrar siempre empieza con un **botón** explícito (*Nuevo…*, *Editar*, *Eliminar*) que revela el formulario o dispara la acción. Nunca hay campos editables sueltos esperando escritura.
3. **Confirmación modal.** Toda escritura se confirma con un **modal** antes de enviar. En acciones optimistas (cambio de estado de cita, punto [3]) el orden es: clic → modal → confirmar → recién ahí update optimista + `PATCH`. El criterio "instantáneo tras confirmar" se mantiene, y el modal incluye el interruptor *"Simular fallo"* para demostrar la reversión.
4. **Campos obligatorios visibles.** Todo formulario declara qué campos son requeridos: leyenda *"Los campos marcados con * son obligatorios"* arriba y asterisco rojo en cada etiqueta obligatoria (`Field required`). El asterisco es decorativo (`aria-hidden`) y se anuncia "obligatorio" a lectores de pantalla; no depende solo del color [7]. En citas, todos los campos son obligatorios salvo **notas**.

### 1. TypeScript estricto en cliente y servidor (sin `any` ni `@ts-ignore`)

- `tsconfig.base.json` con `"strict": true`.
- `pnpm typecheck` corre `tsc --noEmit` en `shared`, `api` y `web`.
- ESLint con `@typescript-eslint/no-explicit-any: "error"` y `@typescript-eslint/ban-ts-comment: "error"`.

### 2. Mismo esquema de validación entre formulario y API

- `packages/shared/src/schemas.ts` define `createAppointmentSchema` con mensajes en español (p. ej. *"El nombre de la clienta debe tener al menos 2 caracteres"*).
- **Web:** los formularios usan **React Hook Form** con `zodResolver(createAppointmentSchema)`, así validan con el mismo esquema antes de enviar.
- Los errores `400` del servidor se cargan en los campos con `setError`, de modo que se ven igual vengan del cliente o de la API.
- **API:** valida `req.body` con el mismo esquema y responde `400` con el mismo mensaje.
- **Demostración:** un `curl` que salta el formulario recibe el mismo error del servidor.

### 3. Actualización optimista con reversión y aviso

- Al cambiar el estado de una cita, la fila y el resumen de caja se actualizan al instante.
- Si `PATCH /api/appointments/:id/status` falla (500 o red), se restaura el estado previo de la cita y del resumen, y se muestra un aviso de error.
- **Cómo provocar el fallo:** interruptor *"Simular fallo de servidor"* al pie de la pantalla Agenda, que envía `?simulateError=true`. El `500` lo produce la API por el manejador de errores central (HTTP real, store intacto); el frontend no finge promesas rechazadas, así que la reversión ejercita la misma ruta que una caída verdadera. Se valida el cuerpo **antes** de simular. Reproducible con `curl` sin la UI.

### 4. Filtros y página en la URL

- `q`, `status`, `employeeId` y `page` viven en los search params tipados de TanStack Router y se validan al cargar con `validateSearch` + `appointmentFiltersSchema`.
- Cambiar un filtro actualiza la URL (`/?q=maria&status=pending&page=2`).
- Pegar la URL en otra pestaña o usar **Atrás** reconstruye los mismos filtros y resultados.

### 5. Búsqueda que descarta respuestas viejas

- Cada cambio de filtros hace `fetch(..., { signal })`; la request anterior se cancela con `controller.abort()` y se ignora el `AbortError`.
- **Prueba automatizada:** Playwright intercepta `/api/appointments*` con `page.route`, demora la respuesta de `"ma"` (800 ms) y responde rápido la de `"maria"` (50 ms); se verifica que en pantalla quedan solo los resultados de `"maria"`.

### 6. Estados de carga, error y vacío

- **Carga:** skeleton o spinner con `aria-busy="true"`.
- **Error:** mensaje claro con botón **"Reintentar"**.
- **Vacío:** distingue *"Todavía no hay citas cargadas"* de *"No encontramos citas para ese filtro"* (con botón **"Limpiar filtros"**).

### 7. Flujo principal usable solo con teclado

- Todos los `<input>` y `<select>` tienen `<label htmlFor>`; los errores usan `aria-invalid` y `aria-describedby`.
- Foco visible con `:focus-visible` en botones, enlaces y campos.
- Solo elementos nativos interactivos (`<button>`, `<a>`): `Tab`, `Enter` y `Space` funcionan en todo el flujo.

### 8. Prueba E2E y arranque con un comando

- `playwright.config.ts` con `webServer: { command: "pnpm dev", url: "http://localhost:5173", reuseExistingServer: !process.env.CI }`.
- `pnpm test:e2e` levanta API + web y ejecuta:
  1. Flujo principal: crear cita → verla en el listado → filtrar por URL → completarla → verificar el resumen de caja.
  2. Prueba de respuestas en desorden (punto 5).
