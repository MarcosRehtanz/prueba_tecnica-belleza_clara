import express, { type NextFunction, type Request, type Response } from "express";
import { join } from "node:path";
import {
  apiErrorBody,
  studioToday,
  type ApiIssue,
  appointmentFiltersSchema,
  createAppointmentSchema,
  createClientSchema,
  createEmployeeSchema,
  createExpenseSchema,
  createServiceSchema,
  copyFixedExpensesSchema,
  createBalanceCheckSchema,
  createCommissionPaymentSchema,
  updateClientSchema,
  updateEmployeeSchema,
  updateExpenseSchema,
  updateServiceSchema,
  updateStatusSchema,
} from "@belleza-clara/shared";
import { existsSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { ConstraintError, loadLegacyJson, loadSeed } from "./store.js";
import { SqliteStore } from "./db/sqliteStore.js";
import { appointmentsRouter, catalogRouter, HttpError } from "./routes.js";

// DATA_DIR = apps/api/data, válido tanto bajo tsx (cwd=apps/api) como en tests.
const DATA_DIR = join(process.cwd(), "data");
// DB_FILE (nombre dentro de data/) permite que los E2E usen su propia base
// y no ensucien la demo de `pnpm dev`.
const DB_FILE = process.env.DB_FILE ?? "belleza.db";
/** Persistencia de la versión anterior: si existe, se migra una sola vez a la base. */
const LEGACY_JSON = join(DATA_DIR, "db.json");

interface AppOptions {
  /** Archivo SQLite (`:memory:` en tests). */
  dbPath?: string;
  seedPath?: string;
  /** `db.json` de la versión anterior a importar si la base está vacía (`null` = no importar). */
  legacyJsonPath?: string | null;
}

/** Crea la app Express. Rutas de base/seed inyectables para los tests de integración. */
export function createApp(opts?: AppOptions) {
  const dbPath = opts?.dbPath ?? join(DATA_DIR, DB_FILE);
  const seedPath = opts?.seedPath ?? join(DATA_DIR, "seed.json");
  // Solo la base por defecto hereda el db.json viejo (los E2E arrancan del seed).
  const legacyPath = opts?.legacyJsonPath !== undefined ? opts.legacyJsonPath : process.env.DB_FILE ? null : LEGACY_JSON;
  // Base vacía (primer arranque): migra los datos del db.json anterior si hay;
  // si no, siembra la demo. Con datos, no toca nada.
  // SEED_TODAY (AAAA-MM-DD) fija el "hoy" de la demo: la usan las pruebas de
  // regresión visual para que las capturas no cambien de un día para otro.
  // También es el "hoy" de los saldos y arqueos, para que coincidan con esos datos.
  const fixedToday = process.env.SEED_TODAY;
  if (fixedToday !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(fixedToday)) throw new Error("SEED_TODAY debe tener el formato AAAA-MM-DD");
  const store = new SqliteStore(dbPath, () => {
    if (legacyPath && existsSync(legacyPath)) {
      const legacy = loadLegacyJson(legacyPath);
      if (legacy) {
        console.log(`Migrando datos de ${legacyPath} a ${dbPath}`);
        return legacy;
      }
    }
    return loadSeed(seedPath, fixedToday);
  });

  const app = express();
  app.use(express.json());

  app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
  app.use("/api", catalogRouter(store, {
    createService: createServiceSchema,
    updateService: updateServiceSchema,
    createEmployee: createEmployeeSchema,
    updateEmployee: updateEmployeeSchema,
    createClient: createClientSchema,
    updateClient: updateClientSchema,
    createExpense: createExpenseSchema,
    updateExpense: updateExpenseSchema,
    copyFixedExpenses: copyFixedExpensesSchema,
    createCommissionPayment: createCommissionPaymentSchema,
    createBalanceCheck: createBalanceCheckSchema,
  }, fixedToday ? () => fixedToday : studioToday));
  app.use("/api", appointmentsRouter(store, { filters: appointmentFiltersSchema, create: createAppointmentSchema, updateStatus: updateStatusSchema }, fixedToday ? () => fixedToday : studioToday));

  // 404 de rutas desconocidas, sin traza.
  app.use((_req, res) => res.status(404).json(apiErrorBody("Recurso no encontrado.", [])));

  // Manejador central de errores: traduce HttpError y oculta el resto.
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof HttpError) {
      res.status(err.status).json(apiErrorBody(err.message, toIssues(err.issues)));
      return;
    }
    // Errores de express.json(): JSON mal formado o cuerpo demasiado grande son
    // culpa del cliente (4xx), no un "error inesperado" 500.
    const parserType = bodyParserErrorType(err);
    if (parserType === "entity.parse.failed") {
      res.status(400).json(apiErrorBody("El cuerpo de la solicitud no es un JSON válido.", []));
      return;
    }
    if (parserType === "entity.too.large") {
      res.status(413).json(apiErrorBody("El cuerpo de la solicitud es demasiado grande.", []));
      return;
    }
    // La base rechazó la escritura (único, clave foránea, CHECK): nunca queda
    // un dato a medias, y el cliente recibe 409 en el formato estándar.
    if (err instanceof ConstraintError) {
      const message = err.kind === "unique" && err.field === "phone"
        ? "Ya existe una clienta con ese teléfono."
        : err.message;
      res.status(409).json(apiErrorBody(message, err.field ? [{ path: err.field, message }] : []));
      return;
    }
    console.error("Error no esperado:", err);
    res.status(500).json(apiErrorBody("Ocurrió un error inesperado.", []));
  });

  app.locals.store = store;
  return app;
}

/** `type` que body-parser adjunta a sus errores (`entity.parse.failed`, …). */
function bodyParserErrorType(err: unknown): string | undefined {
  if (typeof err !== "object" || err === null || !("type" in err)) return undefined;
  return typeof err.type === "string" ? err.type : undefined;
}

/** Normaliza los issues de un HttpError al formato estándar `{ path, message }`. */
function toIssues(issues: unknown[] | undefined): ApiIssue[] {
  return (issues ?? []).flatMap((issue) => {
    if (typeof issue !== "object" || issue === null) return [];
    const path = "path" in issue && typeof issue.path === "string" ? issue.path : "";
    const message = "message" in issue && typeof issue.message === "string" ? issue.message : "";
    return message ? [{ path, message }] : [];
  });
}

// Arranque solo cuando se ejecuta directo (`tsx src/index.ts` o `node dist/index.js`),
// no cuando lo importan los tests.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT ?? 3001);
  const app = createApp();
  const server = app.listen(port, () => console.log(`API escuchando en http://localhost:${port}`));
  // Cierre ordenado: la base termina sus escrituras antes de salir.
  const shutdown = () => server.close(() => {
    const store: unknown = app.locals.store;
    if (store instanceof SqliteStore) store.close();
    process.exit(0);
  });
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}
