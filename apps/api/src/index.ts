import express, { type NextFunction, type Request, type Response } from "express";
import { join } from "node:path";
import {
  apiErrorBody,
  appointmentFiltersSchema,
  createAppointmentSchema,
  createClientSchema,
  createEmployeeSchema,
  createExpenseSchema,
  createServiceSchema,
  updateClientSchema,
  updateEmployeeSchema,
  updateExpenseSchema,
  updateServiceSchema,
  updateStatusSchema,
} from "@belleza-clara/shared";
import { JsonStore } from "./store.js";
import { appointmentsRouter, catalogRouter, HttpError } from "./routes.js";

// DATA_DIR = apps/api/data, válido tanto bajo tsx (cwd=apps/api) como en tests.
const DATA_DIR = join(process.cwd(), "data");

/** Crea la app Express. Rutas de db/seed inyectables para los tests de integración. */
export function createApp(opts?: { dbPath?: string; seedPath?: string }) {
  const dbPath = opts?.dbPath ?? join(DATA_DIR, "db.json");
  const seedPath = opts?.seedPath ?? join(DATA_DIR, "seed.json");
  const store = new JsonStore(dbPath, seedPath);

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
  }));
  app.use("/api", appointmentsRouter(store, { filters: appointmentFiltersSchema, create: createAppointmentSchema, updateStatus: updateStatusSchema }));

  // 404 de rutas desconocidas, sin traza.
  app.use((_req, res) => res.status(404).json(apiErrorBody("Recurso no encontrado.", [])));

  // Manejador central de errores: traduce HttpError y oculta el resto.
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof HttpError) {
      res.status(err.status).json(apiErrorBody(err.message, (err.issues as never[]) ?? []));
      return;
    }
    console.error("Error no esperado:", err);
    res.status(500).json(apiErrorBody("Ocurrió un error inesperado.", []));
  });

  return app;
}

// Arranque solo cuando se ejecuta directo (`tsx watch src/index.ts`).
if (process.argv[1] && process.argv[1].endsWith("src/index.ts")) {
  const port = Number(process.env.PORT ?? 3001);
  createApp().listen(port, () => console.log(`API escuchando en http://localhost:${port}`));
}
