# Modelo de datos — base relacional (SQLite)

Base relacional SQLite (`node:sqlite`, incluido en Node) que reemplazó al
archivo JSON (`apps/api/data/db.json`). El modelo es el mismo que usa la app;
las reglas que antes controlaba solo el código de la API ahora las garantiza la
base (claves foráneas, únicos, `CHECK`, transacciones).

- Esquema y migraciones: `apps/api/src/db/schema.ts` (`PRAGMA user_version`).
- Implementación: `apps/api/src/db/sqliteStore.ts` (interfaz `Store` en `apps/api/src/store.ts`).
- Archivo: `apps/api/data/belleza.db` (modo WAL). Si existe un `db.json` de la
  versión anterior y la base está vacía, se importa una vez al arrancar.

## Diagrama entidad-relación

```mermaid
erDiagram
    CLIENTS ||--o{ APPOINTMENTS : "reserva"
    SERVICES ||--o{ APPOINTMENTS : "se presta en"
    EMPLOYEES ||--o{ APPOINTMENTS : "atiende"
    EXPENSE_CATEGORIES ||--o{ EXPENSES : "clasifica"
    EMPLOYEES |o--o{ EXPENSES : "hizo o corresponde a"
    EMPLOYEES ||--o{ COMMISSION_PAYMENTS : "cobra"

    SERVICES {
        text id PK
        text name "2-60, NOT NULL"
        text category "CHECK: PELO|UNAS|FACIALES|DEPILACION|MAQUILLAJE|CORPORAL"
        integer price_cents "CHECK >= 0"
        boolean active "baja lógica, default true"
        text created_at
        text updated_at
    }

    EMPLOYEES {
        text id PK
        text name "2-60, NOT NULL"
        text specialty "NULL o 2-60"
        integer commission_pct "0-100, default 0"
        boolean active "baja lógica, default true"
        text created_at
        text updated_at
    }

    CLIENTS {
        text id PK
        text name "2-80, NOT NULL"
        text phone "6-20, tal como se escribió"
        text phone_normalized UK "sin espacios ni guiones: teléfono único"
        text created_at
        text updated_at
    }

    APPOINTMENTS {
        text id PK
        text client_id FK "RESTRICT"
        text service_id FK "RESTRICT"
        text employee_id FK "RESTRICT"
        text date_time "AAAA-MM-DDTHH:mm, hora del estudio"
        text status "CHECK: pending|completed|cancelled"
        integer precio_cobrado_cents "snapshot, CHECK >= 0"
        integer list_price_cents "precio de lista al reservar, NULL o >= 0"
        text payment_method "solo completadas: cash|transfer"
        integer commission_pct "solo completadas: 0-100, snapshot"
        text client_name_snapshot "nombre al reservar"
        text client_phone_snapshot "teléfono al reservar"
        text notes "NULL o <= 500"
        text created_at
        text updated_at
    }

    EXPENSE_CATEGORIES {
        text id PK
        text name "2-60, como se escribió"
        text name_key UK "sin mayúsculas ni espacios de más"
        text created_at
        text updated_at
    }

    EXPENSES {
        text id PK
        text concept "2-120, NOT NULL"
        text category_id FK "RESTRICT"
        text service_category "rubro: NULL o una de las 6 categorías"
        text employee_id FK "NULL o empleada, RESTRICT"
        integer amount_cents "CHECK >= 0"
        text date "AAAA-MM-DD"
        text kind "CHECK: variable|fixed, default variable"
        text payment_method "CHECK: cash|transfer, default cash"
        boolean active "baja lógica, default true"
        text created_at
        text updated_at
    }

    COMMISSION_PAYMENTS {
        text id PK
        text employee_id FK "RESTRICT"
        integer amount_cents "CHECK > 0"
        text date "AAAA-MM-DD"
        text payment_method "CHECK: cash|transfer"
        text notes "NULL o <= 200"
        boolean active "anulado = 0, default true"
        text created_at
        text updated_at
    }

    BALANCE_CHECKS {
        text id PK
        text account "CHECK: cash (Caja)|transfer (Cuenta)"
        text date "AAAA-MM-DD"
        integer expected_cents "saldo según el sistema"
        integer counted_cents "lo contado, CHECK >= 0"
        text notes "NULL o <= 200"
        text created_at "ordena arqueos del mismo día"
    }

    CASH_TRANSFERS {
        text id PK
        text kind "CHECK: withdrawal (retiro)|transfer (pase)"
        text from_account "CHECK: cash|transfer"
        text to_account "solo en pases: cash|transfer, distinta del origen"
        integer amount_cents "CHECK > 0"
        text date "AAAA-MM-DD"
        text notes "NULL o <= 200"
        boolean active "anulado = 0, default true"
        text created_at
        text updated_at
    }
```

`BALANCE_CHECKS` y `CASH_TRANSFERS` no tienen claves foráneas: la "cuenta" es
uno de los dos medios de pago (`cash` = Caja, el cajón; `transfer` = Cuenta,
banco o billetera virtual), no una tabla.

## Relaciones y cardinalidad

| Relación | Cardinalidad | Regla en la base |
|---|---|---|
| Clienta → Citas | 1 a 0..N | `appointments.client_id` → `clients.id`, `ON DELETE RESTRICT` |
| Servicio → Citas | 1 a 0..N | `appointments.service_id` → `services.id`, `ON DELETE RESTRICT` |
| Empleada → Citas | 1 a 0..N | `appointments.employee_id` → `employees.id`, `ON DELETE RESTRICT` |
| Categoría de gasto → Gastos | 1 a 0..N | `expenses.category_id` → `expense_categories.id`, `ON DELETE RESTRICT` |
| Empleada → Gastos | 0..1 a 0..N (opcional) | `expenses.employee_id` → `employees.id`, `ON DELETE RESTRICT`; al asignarla debe estar activa |
| Empleada → Pagos de comisión | 1 a 0..N | `commission_payments.employee_id` → `employees.id`, `ON DELETE RESTRICT`; se le puede pagar a una empleada dada de baja (se le sigue debiendo) |
| Medio de pago → Caja / Cuenta | enum | `payment_method` en citas, gastos y pagos de comisión, `account` en arqueos y `from_account`/`to_account` en retiros y pases: `cash` → Caja, `transfer` → Cuenta (`CHECK`) |
| Rubro de un gasto | opcional | `expenses.service_category`: una de las 6 categorías de servicio (`CHECK`). Cruza con las citas vía `services.category` para la ganancia por rubro |

`RESTRICT` porque nada se borra de verdad (baja lógica con `active`): si alguien
intentara borrar un servicio con citas, la base lo impide en vez de dejar citas
huérfanas.

## Decisiones del modelo

- **Dinero en centavos enteros** (`*_cents INTEGER`): elimina de raíz el
  problema de coma flotante que tuvimos con `19,99`. La API sigue hablando en
  pesos con decimales; la conversión vive en un solo lugar (el `Store`).
- **Teléfono único por clienta** vía `phone_normalized UNIQUE`: hoy lo controla
  la ruta (409); con la base, ni un error de código ni dos pedidos simultáneos
  pueden crear duplicados.
- **Snapshots en la cita** (`precio_cobrado_cents`, `list_price_cents`,
  `client_name_snapshot`, `client_phone_snapshot`): congelan lo que valía al
  reservar. Cambiar el precio del catálogo o corregir el nombre de una clienta
  no altera la caja histórica. Al **completar** se congelan además el medio de
  pago y el % de comisión que la empleada tiene en ese momento
  (`payment_method`, `commission_pct`): cambiarle el % después no altera lo ya
  liquidado. La diferencia `list_price_cents − precio_cobrado_cents` (cuando es
  positiva) es el descuento.
- **Un medio de pago por cita**: efectivo o transferencia, sin pagos mixtos
  (decisión de alcance).
- **Estado y categoría con `CHECK`**: mismos enums que `packages/shared`; la
  base rechaza valores fuera de lista aunque el código falle.
- **Fechas como texto** (`AAAA-MM-DDTHH:mm` en la zona del estudio): coincide
  con el contrato actual, ordena bien como texto y no depende de la zona del
  servidor.
- **Cambio de estado atómico**: `UPDATE appointments SET status = ? WHERE id = ?
  AND status = 'pending'`; si no afecta filas, es 404 o 409. Dos pestañas
  completando la misma cita ya no pueden pisarse. La misma sentencia guarda el
  medio de pago y copia el `commission_pct` actual de la empleada (subconsulta),
  sin "leer y después escribir".
- **Correcciones con la misma idea** (F17): editar una cita (`… WHERE id = ? AND
  status = 'pending'`), reabrirla (`status IN ('completed', 'cancelled')` →
  `pending`, con `payment_method` y `commission_pct` en `NULL`, como exigen los
  triggers) y cambiar el medio de pago (`status = 'completed'`) son un solo
  `UPDATE` condicionado al estado: si otra pestaña la cambió en el medio, 409.
- **Superposición** (F17): `round(abs(julianday(a) − julianday(b)) × 1440)`
  da la distancia en minutos entre dos citas; sin el `round`, 30 minutos exactos
  daban 29,9999 y contaban como superpuestas.
- **Índices previstos**: `appointments(date_time)` (orden y rango del
  calendario), `appointments(client_id)`, `appointments(service_id)`,
  `appointments(status)`, `expenses(date)`.

## Migraciones

| Versión | Cambio |
|---|---|
| 1 | Modelo inicial: servicios, empleadas, clientas, citas, gastos (categoría como texto) |
| 2 | Gastos relacionados: tabla `expense_categories` (las categorías de texto existentes se convierten en filas, unificando mayúsculas/espacios), `expenses.category_id`, `service_category` y `employee_id`. Reconstruye `expenses` conservando todos los datos (SQLite no permite agregar claves foráneas a una tabla existente) |
| 3 | Caja y cuenta, comisiones y gastos fijos (detalle abajo). Solo `ADD COLUMN` y tablas nuevas: no hay claves foráneas nuevas en tablas existentes, así que no hace falta reconstruir ninguna |
| 4 | Retiros de la dueña y pases entre Caja y Cuenta: tabla nueva `cash_transfers` (detalle abajo). No toca tablas existentes |

### Migración 3 en detalle

- **Columnas nuevas:** `employees.commission_pct` (entero 0–100, default 0);
  `appointments.payment_method`, `commission_pct` y `list_price_cents`;
  `expenses.kind` (`variable`/`fixed`, default `variable`) y
  `expenses.payment_method` (default `cash`), con índice `expenses(kind)`.
- **Tablas nuevas:** `commission_payments` (índices por empleada y fecha) y
  `balance_checks` (índice por `account, created_at`).
- **Datos anteriores:** las citas ya completadas se toman como cobradas **en
  efectivo** y **sin comisión** (`commission_pct = 0`: no se sabía); el precio de
  lista de todas las citas pasa a ser el precio **actual** de su servicio. Los
  gastos existentes quedan como variables pagados en efectivo (defaults).
- **Triggers** `appointments_payment_insert` y `appointments_payment_update`
  (`BEFORE INSERT/UPDATE`): abortan si una cita completada no tiene medio de pago
  o comisión, o si una no completada los tiene. Un `CHECK` de una columna
  agregada con `ALTER TABLE` no puede mirar otra columna (`status`), por eso la
  regla vive en triggers.

### Migración 4 en detalle

- **Tabla nueva** `cash_transfers` (índice por `date`), con baja lógica
  (`active`): anular un retiro o un pase no lo borra.
- **Regla en la base** (`CHECK` de tabla, que sí puede mirar varias columnas
  porque la tabla es nueva):

  ```sql
  CHECK ((kind = 'withdrawal' AND to_account IS NULL)
      OR (kind = 'transfer' AND to_account IS NOT NULL AND to_account <> from_account))
  ```

  Un retiro solo tiene origen; un pase tiene origen y destino distintos. Además,
  `amount_cents > 0`, cuentas dentro de `cash`/`transfer` y nota hasta 200.
- **Sin datos anteriores que convertir:** antes de esta migración no había forma
  de registrar retiros ni pases.

## Cálculos de caja

Todo se calcula en centavos enteros y se convierte a pesos al final.

### Comisión

Por cita completada: `round(precio_cobrado_cents × commission_pct ÷ 100)`, con
el % congelado en la cita. El **redondeo es por cita** (al centavo) y después se
suma, así la liquidación de una empleada coincide con la suma de sus citas.

- **Generada en el período**: suma de las comisiones de sus citas completadas
  con fecha en el período (`GET /api/commissions`).
- **A pagar hoy** (`owed`): toda la comisión generada, de cualquier fecha, menos
  todos los pagos activos. Negativo = adelanto. Un pago anulado (`active = 0`)
  queda registrado pero no cuenta.
- La liquidación lista las empleadas activas y las inactivas que tengan
  movimientos en el período o saldo pendiente.

### Saldo de Caja y de Cuenta

Por cuenta (`cash` = Caja, `transfer` = Cuenta), con todo lo fechado **hasta hoy
inclusive** (en la zona del estudio):

```text
saldo = cobros de citas completadas con ese medio
      − gastos activos pagados con ese medio
      − pagos de comisión activos con ese medio
      + Σ (contado − esperado) de los arqueos de esa cuenta
      − retiros y pases activos que salen de esa cuenta (from_account)
      + pases activos que entran a esa cuenta (to_account)
```

Un retiro o pase anulado (`active = 0`) no cuenta. Lo fechado a futuro (un
gasto cargado para mañana) todavía no movió plata. Las
citas cuentan por su fecha, no por el día en que se marcaron completadas. Con
`SEED_TODAY` (demo con fecha fija) ese "hoy" es el fijado.

### Arqueo (Caja) y conciliación (Cuenta)

`POST /api/cash/checks` registra lo **contado**. Lo **esperado** es el saldo de
esa cuenta a la fecha del arqueo, calculado dentro de la misma transacción que
lo guarda. La diferencia `contado − esperado` (positiva = sobraba, negativa =
faltaba) entra al saldo como ajuste, así que después del arqueo el saldo es
exactamente lo contado. El **primer arqueo** hace de saldo inicial (con la base
vacía, lo esperado es 0 y la diferencia es todo lo contado). En los movimientos
aparece como "Ajuste por arqueo".

### Resultado del período y punto de equilibrio

`GET /api/cash/summary?desde&hasta` es **devengado**: la cita por su fecha, la
comisión cuando se completa (aunque todavía no se haya pagado) y los gastos por
su fecha. Ganancia = ingresos − comisiones − gastos (fijos + variables). Los
pagos de comisión no entran acá (ya se contó la comisión generada); sí mueven el
saldo de Caja o Cuenta. Lo mismo los **retiros y pases** (migración 4): no son
ingreso ni gasto del negocio, así que no cambian la ganancia ni el punto de
equilibrio; solo los saldos y los movimientos (un pase aparece dos veces: sale
de una cuenta y entra a la otra).

```text
margen           = 1 − (comisiones + gastos variables) ÷ ingresos
punto de equilibrio = gastos fijos ÷ margen
```

Es lo que hay que facturar para que lo que queda de cada peso, después de
comisiones y gastos variables, cubra los fijos. Es `null` si no hubo ingresos o
el margen no es positivo.

## Ganancia por rubro

`GET /api/cash/summary` devuelve `byRubro`: por cada categoría de servicio, los
ingresos de sus citas completadas (cita → servicio → categoría) menos las
comisiones de esas citas y menos los gastos asignados a ese rubro; los gastos
sin rubro aparecen aparte. La suma de los rubros coincide siempre con los
totales.

## Fuera de este modelo (posibles extensiones)

- **Historial de estados** (`appointment_status_changes`: quién, cuándo, de qué
  a qué): útil para auditoría; hoy no se registra.
- **Categorías de servicio como tabla**: hoy son un enum cerrado de 6 valores;
  una tabla permitiría que la dueña cree las suyas (y los rubros de los gastos
  pasarían a apuntarle por clave foránea).
- **Usuarios y roles**: PosMVP (login de empleadas).
- **Alquiler de box** (la empleada le paga al estudio un fijo en lugar de cobrar
  comisión): hoy solo hay comisión por porcentaje.
- **Pagos mixtos** (parte efectivo, parte transferencia): hoy un medio por cita.
- **Exportación para el contador** y aviso de tope de monotributo.

Ya resuelto en la migración 3 (antes no estaba en el modelo): medio de pago,
comisiones con pagos, saldos de Caja y Cuenta con arqueos, gastos fijos y
variables, y precio de lista para medir descuentos. En la migración 4: retiros
de la dueña y pases entre Caja y Cuenta.
