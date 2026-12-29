import type { DatabaseSync } from "node:sqlite";
import { SERVICE_CATEGORIES, APPOINTMENT_STATUSES, EXPENSE_KINDS, PAYMENT_METHODS, expenseCategoryKey } from "@belleza-clara/shared";

/** Lista SQL `'A','B',…` a partir de los enums compartidos (misma fuente que Zod). */
const sqlList = (values: readonly string[]) => values.map((v) => `'${v}'`).join(", ");

const NOW = `(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`;
const DAY_GLOB = `'[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'`;
const DATETIME_GLOB = `'[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T[0-9][0-9]:[0-9][0-9]'`;

/**
 * Migraciones en orden. La base guarda en `PRAGMA user_version` cuántas aplicó;
 * al arrancar se corren solo las que faltan, cada una en su transacción.
 * Nunca se edita una migración ya publicada: los cambios van en una nueva.
 *
 * Tablas STRICT: SQLite rechaza tipos equivocados (p. ej. texto en un INTEGER).
 * Las reglas de `packages/shared` se repiten como CHECK: la base las garantiza
 * aunque un error de código intente saltearlas. Ver docs/MODELO_DATOS.md.
 */
export const MIGRATIONS: readonly string[] = [
  // 1 — modelo inicial
  `
  CREATE TABLE services (
    id          TEXT PRIMARY KEY,
    name        TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 2 AND 60),
    category    TEXT NOT NULL CHECK (category IN (${sqlList(SERVICE_CATEGORIES)})),
    price_cents INTEGER NOT NULL CHECK (price_cents >= 0),
    active      INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
    created_at  TEXT NOT NULL DEFAULT ${NOW},
    updated_at  TEXT NOT NULL DEFAULT ${NOW}
  ) STRICT;

  CREATE TABLE employees (
    id         TEXT PRIMARY KEY,
    name       TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 2 AND 60),
    specialty  TEXT CHECK (specialty IS NULL OR length(trim(specialty)) BETWEEN 2 AND 60),
    active     INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT ${NOW},
    updated_at TEXT NOT NULL DEFAULT ${NOW}
  ) STRICT;

  CREATE TABLE clients (
    id               TEXT PRIMARY KEY,
    name             TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 2 AND 80),
    phone            TEXT NOT NULL CHECK (length(phone) BETWEEN 6 AND 20),
    -- teléfono sin espacios ni guiones: identifica a la clienta (único)
    phone_normalized TEXT NOT NULL UNIQUE,
    created_at       TEXT NOT NULL DEFAULT ${NOW},
    updated_at       TEXT NOT NULL DEFAULT ${NOW}
  ) STRICT;

  CREATE TABLE appointments (
    id                    TEXT PRIMARY KEY,
    client_id             TEXT NOT NULL REFERENCES clients (id) ON DELETE RESTRICT,
    service_id            TEXT NOT NULL REFERENCES services (id) ON DELETE RESTRICT,
    employee_id           TEXT NOT NULL REFERENCES employees (id) ON DELETE RESTRICT,
    -- AAAA-MM-DDTHH:mm en la zona del estudio (ordena bien como texto)
    date_time             TEXT NOT NULL CHECK (date_time GLOB ${DATETIME_GLOB}),
    status                TEXT NOT NULL DEFAULT 'pending' CHECK (status IN (${sqlList(APPOINTMENT_STATUSES)})),
    -- snapshots: lo que valía al reservar (la caja histórica no cambia)
    precio_cobrado_cents  INTEGER NOT NULL CHECK (precio_cobrado_cents >= 0),
    client_name_snapshot  TEXT NOT NULL,
    client_phone_snapshot TEXT NOT NULL,
    notes                 TEXT CHECK (notes IS NULL OR length(notes) <= 500),
    created_at            TEXT NOT NULL DEFAULT ${NOW},
    updated_at            TEXT NOT NULL DEFAULT ${NOW}
  ) STRICT;

  CREATE INDEX appointments_date_time ON appointments (date_time);
  CREATE INDEX appointments_client ON appointments (client_id);
  CREATE INDEX appointments_service ON appointments (service_id);
  CREATE INDEX appointments_employee ON appointments (employee_id);
  CREATE INDEX appointments_status ON appointments (status);

  CREATE TABLE expenses (
    id           TEXT PRIMARY KEY,
    concept      TEXT NOT NULL CHECK (length(trim(concept)) BETWEEN 2 AND 120),
    category     TEXT NOT NULL CHECK (length(trim(category)) BETWEEN 2 AND 60),
    amount_cents INTEGER NOT NULL CHECK (amount_cents >= 0),
    date         TEXT NOT NULL CHECK (date GLOB ${DAY_GLOB}),
    active       INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
    created_at   TEXT NOT NULL DEFAULT ${NOW},
    updated_at   TEXT NOT NULL DEFAULT ${NOW}
  ) STRICT;

  CREATE INDEX expenses_date ON expenses (date);
  `,

  // 2 — gastos relacionados: categoría en tabla propia, rubro y empleada opcionales.
  // SQLite no permite agregar claves foráneas a una tabla existente: se crea la
  // tabla nueva, se copian los datos y se reemplaza la vieja (patrón oficial).
  `
  CREATE TABLE expense_categories (
    id         TEXT PRIMARY KEY,
    name       TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 2 AND 60),
    -- clave sin mayúsculas ni espacios de más: "Insumos " y "insumos" son la misma
    name_key   TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL DEFAULT ${NOW},
    updated_at TEXT NOT NULL DEFAULT ${NOW}
  ) STRICT;

  -- una categoría por cada texto distinto que ya existía (variantes unificadas)
  INSERT INTO expense_categories (id, name, name_key)
  SELECT 'ecat-' || lower(hex(randomblob(4))), min(trim(category)), expense_key(category)
  FROM expenses
  GROUP BY expense_key(category);

  CREATE TABLE expenses_new (
    id               TEXT PRIMARY KEY,
    concept          TEXT NOT NULL CHECK (length(trim(concept)) BETWEEN 2 AND 120),
    category_id      TEXT NOT NULL REFERENCES expense_categories (id) ON DELETE RESTRICT,
    -- rubro del estudio (mismas categorías que los servicios); NULL = sin rubro
    service_category TEXT CHECK (service_category IS NULL OR service_category IN (${sqlList(SERVICE_CATEGORIES)})),
    employee_id      TEXT REFERENCES employees (id) ON DELETE RESTRICT,
    amount_cents     INTEGER NOT NULL CHECK (amount_cents >= 0),
    date             TEXT NOT NULL CHECK (date GLOB ${DAY_GLOB}),
    active           INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
    created_at       TEXT NOT NULL DEFAULT ${NOW},
    updated_at       TEXT NOT NULL DEFAULT ${NOW}
  ) STRICT;

  INSERT INTO expenses_new (id, concept, category_id, amount_cents, date, active, created_at, updated_at)
  SELECT e.id, e.concept, c.id, e.amount_cents, e.date, e.active, e.created_at, e.updated_at
  FROM expenses e
  JOIN expense_categories c ON c.name_key = expense_key(e.category);

  DROP TABLE expenses;
  ALTER TABLE expenses_new RENAME TO expenses;

  CREATE INDEX expenses_date ON expenses (date);
  CREATE INDEX expenses_category ON expenses (category_id);
  CREATE INDEX expenses_employee ON expenses (employee_id);
  CREATE INDEX expenses_service_category ON expenses (service_category);
  `,

  // 3 — caja y cuenta, comisiones y gastos fijos.
  // ADD COLUMN alcanza (no hay claves foráneas nuevas en tablas existentes).
  `
  -- % de comisión de cada empleada sobre lo que atiende
  ALTER TABLE employees ADD COLUMN commission_pct INTEGER NOT NULL DEFAULT 0 CHECK (commission_pct BETWEEN 0 AND 100);

  -- al completar: cómo pagó la clienta y el % de la empleada EN ESE MOMENTO (snapshot)
  ALTER TABLE appointments ADD COLUMN payment_method TEXT CHECK (payment_method IS NULL OR payment_method IN (${sqlList(PAYMENT_METHODS)}));
  ALTER TABLE appointments ADD COLUMN commission_pct INTEGER CHECK (commission_pct IS NULL OR commission_pct BETWEEN 0 AND 100);
  -- precio de lista al reservar: la diferencia con lo cobrado es el descuento
  ALTER TABLE appointments ADD COLUMN list_price_cents INTEGER CHECK (list_price_cents IS NULL OR list_price_cents >= 0);

  -- Datos anteriores: lo completado se toma como cobrado en efectivo y sin
  -- comisión (no se sabía); el precio de lista, el actual del servicio.
  UPDATE appointments SET payment_method = 'cash', commission_pct = 0 WHERE status = 'completed';
  UPDATE appointments SET list_price_cents = (SELECT s.price_cents FROM services s WHERE s.id = appointments.service_id);

  -- Regla: una cita completada SIEMPRE tiene medio de pago y comisión, y una no
  -- completada nunca. Un CHECK de columna agregada no puede mirar el estado, así
  -- que la base lo garantiza con triggers.
  CREATE TRIGGER appointments_payment_insert BEFORE INSERT ON appointments
  WHEN (NEW.status = 'completed') <> (NEW.payment_method IS NOT NULL)
    OR (NEW.status = 'completed') <> (NEW.commission_pct IS NOT NULL)
  BEGIN SELECT RAISE(ABORT, 'medio de pago y comision solo en citas completadas'); END;

  CREATE TRIGGER appointments_payment_update BEFORE UPDATE ON appointments
  WHEN (NEW.status = 'completed') <> (NEW.payment_method IS NOT NULL)
    OR (NEW.status = 'completed') <> (NEW.commission_pct IS NOT NULL)
  BEGIN SELECT RAISE(ABORT, 'medio de pago y comision solo en citas completadas'); END;

  ALTER TABLE expenses ADD COLUMN kind TEXT NOT NULL DEFAULT 'variable' CHECK (kind IN (${sqlList(EXPENSE_KINDS)}));
  ALTER TABLE expenses ADD COLUMN payment_method TEXT NOT NULL DEFAULT 'cash' CHECK (payment_method IN (${sqlList(PAYMENT_METHODS)}));
  CREATE INDEX expenses_kind ON expenses (kind);

  CREATE TABLE commission_payments (
    id             TEXT PRIMARY KEY,
    employee_id    TEXT NOT NULL REFERENCES employees (id) ON DELETE RESTRICT,
    amount_cents   INTEGER NOT NULL CHECK (amount_cents > 0),
    date           TEXT NOT NULL CHECK (date GLOB ${DAY_GLOB}),
    payment_method TEXT NOT NULL CHECK (payment_method IN (${sqlList(PAYMENT_METHODS)})),
    notes          TEXT CHECK (notes IS NULL OR length(notes) <= 200),
    -- anulado = 0: queda registrado pero no cuenta
    active         INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
    created_at     TEXT NOT NULL DEFAULT ${NOW},
    updated_at     TEXT NOT NULL DEFAULT ${NOW}
  ) STRICT;
  CREATE INDEX commission_payments_employee ON commission_payments (employee_id);
  CREATE INDEX commission_payments_date ON commission_payments (date);

  -- Arqueos de Caja / conciliaciones de Cuenta: lo esperado según el sistema y lo
  -- contado. La diferencia ajusta el saldo (el primero hace de saldo inicial).
  CREATE TABLE balance_checks (
    id             TEXT PRIMARY KEY,
    account        TEXT NOT NULL CHECK (account IN (${sqlList(PAYMENT_METHODS)})),
    date           TEXT NOT NULL CHECK (date GLOB ${DAY_GLOB}),
    expected_cents INTEGER NOT NULL,
    counted_cents  INTEGER NOT NULL CHECK (counted_cents >= 0),
    notes          TEXT CHECK (notes IS NULL OR length(notes) <= 200),
    created_at     TEXT NOT NULL DEFAULT ${NOW}
  ) STRICT;
  CREATE INDEX balance_checks_account ON balance_checks (account, created_at);
  `,

  // 4 — retiros de la dueña y movimientos entre Caja y Cuenta: mueven saldos
  // pero no son ingreso ni gasto del negocio (no cambian la ganancia).
  `
  CREATE TABLE cash_transfers (
    id           TEXT PRIMARY KEY,
    kind         TEXT NOT NULL CHECK (kind IN ('withdrawal', 'transfer')),
    from_account TEXT NOT NULL CHECK (from_account IN (${sqlList(PAYMENT_METHODS)})),
    -- solo en transferencias, y distinta del origen
    to_account   TEXT CHECK (to_account IS NULL OR to_account IN (${sqlList(PAYMENT_METHODS)})),
    amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
    date         TEXT NOT NULL CHECK (date GLOB ${DAY_GLOB}),
    notes        TEXT CHECK (notes IS NULL OR length(notes) <= 200),
    active       INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
    created_at   TEXT NOT NULL DEFAULT ${NOW},
    updated_at   TEXT NOT NULL DEFAULT ${NOW},
    CHECK ((kind = 'withdrawal' AND to_account IS NULL) OR (kind = 'transfer' AND to_account IS NOT NULL AND to_account <> from_account))
  ) STRICT;
  CREATE INDEX cash_transfers_date ON cash_transfers (date);
  `,
];

/** Configura la conexión y aplica las migraciones pendientes. */
export function migrate(db: DatabaseSync): void {
  // Por conexión: SQLite no hace cumplir las claves foráneas si no se pide.
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec("PRAGMA busy_timeout = 5000;");
  // Misma normalización que la API (packages/shared), usable desde SQL en las migraciones.
  db.function("expense_key", { deterministic: true }, (value) => (typeof value === "string" ? expenseCategoryKey(value) : value));
  const row = db.prepare("PRAGMA user_version").get();
  const current = typeof row?.user_version === "number" ? row.user_version : 0;
  if (current > MIGRATIONS.length) {
    throw new Error(`La base está en la versión ${current} y este código solo conoce hasta la ${MIGRATIONS.length}.`);
  }
  for (let version = current; version < MIGRATIONS.length; version++) {
    db.exec("BEGIN IMMEDIATE;");
    try {
      db.exec(MIGRATIONS[version] ?? "");
      db.exec(`PRAGMA user_version = ${version + 1};`);
      db.exec("COMMIT;");
    } catch (error) {
      db.exec("ROLLBACK;");
      throw error;
    }
  }
}
