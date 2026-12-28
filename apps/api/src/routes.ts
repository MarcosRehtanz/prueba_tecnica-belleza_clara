import { Router } from "express";
import type { Store } from "./store.js";
import { validate } from "./middleware/validate.js";
import type { z } from "zod";
import type { AppointmentFilters, CreateAppointmentInput, CreateEmployeeInput, CreateServiceInput, UpdateEmployeeInput, UpdateServiceInput } from "@belleza-clara/shared";

/** Errores de dominio → código HTTP + cuerpo estándar (el handler central responde). */
export class HttpError extends Error {
  constructor(readonly status: number, message: string, readonly issues?: unknown[]) {
    super(message);
  }
}

type Schema = z.ZodTypeAny;

interface CatalogSchemas {
  createService: Schema;
  updateService: Schema;
  createEmployee: Schema;
  updateEmployee: Schema;
}

export function catalogRouter(store: Store, schemas: CatalogSchemas): Router {
  const router = Router();

  // Servicios
  router.get("/services", (_req, res) => res.json(store.listServices()));
  router.post("/services", validate(schemas.createService), (req, res) => {
    res.status(201).json(store.addService(req.body as CreateServiceInput));
  });
  router.put("/services/:id", validate(schemas.updateService), (req, res) => {
    const updated = store.updateService(String(req.params.id), req.body as UpdateServiceInput);
    if (!updated) throw new HttpError(404, "El servicio no existe.");
    res.json(updated);
  });

  // Empleadas
  router.get("/employees", (_req, res) => res.json(store.listEmployees()));
  router.post("/employees", validate(schemas.createEmployee), (req, res) => {
    res.status(201).json(store.addEmployee(req.body as CreateEmployeeInput));
  });
  router.put("/employees/:id", validate(schemas.updateEmployee), (req, res) => {
    const updated = store.updateEmployee(String(req.params.id), req.body as UpdateEmployeeInput);
    if (!updated) throw new HttpError(404, "La empleada no existe.");
    res.json(updated);
  });

  return router;
}

interface AppointmentSchemas {
  filters: Schema;
  create: Schema;
  updateStatus: Schema;
}

export function appointmentsRouter(store: Store, schemas: AppointmentSchemas): Router {
  const router = Router();

  router.get("/appointments", validate(schemas.filters, "query"), (req, res) => {
    const { q, status, employeeId, category, page, limit } = req.query as unknown as AppointmentFilters;

    let items = store.listAppointments();
    if (q) items = items.filter((a) => a.clientName.toLowerCase().includes(q.toLowerCase()));
    if (status) items = items.filter((a) => a.status === status);
    if (employeeId) items = items.filter((a) => a.employeeId === employeeId);
    // La categoría vive en el servicio de la cita: se filtra cruzando serviceId.
    if (category) {
      const idsOfCategory = new Set(store.listServices().filter((s) => s.category === category).map((s) => s.id));
      items = items.filter((a) => idsOfCategory.has(a.serviceId));
    }

    // Orden: más recientes primero (dateTime descendente).
    items.sort((a, b) => b.dateTime.localeCompare(a.dateTime));

    // summary sobre el conjunto FILTRADO (no sobre todas las citas).
    const completed = items.filter((a) => a.status === "completed");
    const summary = {
      completedRevenue: completed.reduce((acc, a) => acc + a.priceSnapshot, 0),
      countByStatus: {
        pending: items.filter((a) => a.status === "pending").length,
        completed: completed.length,
        cancelled: items.filter((a) => a.status === "cancelled").length,
      },
    };

    const total = items.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const safePage = Math.min(page, totalPages);
    const start = (safePage - 1) * limit;
    res.json({ items: items.slice(start, start + limit), total, page: safePage, totalPages, summary });
  });

  router.post("/appointments", validate(schemas.create), (req, res) => {
    const input = req.body as CreateAppointmentInput;
    const service = store.getService(input.serviceId);
    if (!service) throw new HttpError(422, "El servicio seleccionado no existe.", [{ path: "serviceId", message: "El servicio seleccionado no existe." }]);
    const employee = store.getEmployee(input.employeeId);
    if (!employee) throw new HttpError(422, "La empleada seleccionada no existe.", [{ path: "employeeId", message: "La empleada seleccionada no existe." }]);
    const created = store.addAppointment({ ...input, priceSnapshot: service.price });
    res.status(201).json(created);
  });

  router.patch("/appointments/:id/status", validate(schemas.updateStatus), (req, res) => {
    // Validar ANTES de simular: un body inválido debe dar 400 aunque venga ?simulateError=true.
    const { status } = req.body as { status: "completed" | "cancelled" };
    if (req.query.simulateError === "true") {
      throw new HttpError(500, "Fallo simulado del servidor.");
    }
    const appointment = store.getAppointment(String(req.params.id));
    if (!appointment) throw new HttpError(404, "La cita no existe.");
    if (appointment.status !== "pending") {
      throw new HttpError(409, "Esta cita ya está completada o cancelada.");
    }
    const updated = store.updateAppointmentStatus(appointment.id, status);
    res.json(updated);
  });

  return router;
}
