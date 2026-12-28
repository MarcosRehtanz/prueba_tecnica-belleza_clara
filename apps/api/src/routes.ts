import { Router } from "express";
import type { Store } from "./store.js";
import { validate } from "./middleware/validate.js";
import type { z } from "zod";
import type { AppointmentFilters, CreateAppointmentInput, CreateClientInput, CreateEmployeeInput, CreateExpenseInput, CreateServiceInput, UpdateClientInput, UpdateEmployeeInput, UpdateExpenseInput, UpdateServiceInput } from "@belleza-clara/shared";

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
  createClient: Schema;
  updateClient: Schema;
  createExpense: Schema;
  updateExpense: Schema;
}

export function catalogRouter(store: Store, schemas: CatalogSchemas): Router {
  const router = Router();

  // Servicios
  router.get("/services", (_req, res) => res.json(store.listServices()));
  router.post("/services", validate(schemas.createService), (req, res) => {
    const b = req.body as CreateServiceInput;
    res.status(201).json(store.addService({ ...b, active: b.active ?? true }));
  });
  router.put("/services/:id", validate(schemas.updateService), (req, res) => {
    const b = req.body as UpdateServiceInput;
    const updated = store.updateService(String(req.params.id), { ...b, active: b.active ?? true });
    if (!updated) throw new HttpError(404, "El servicio no existe.");
    res.json(updated);
  });

  // Empleadas
  router.get("/employees", (_req, res) => res.json(store.listEmployees()));
  router.post("/employees", validate(schemas.createEmployee), (req, res) => {
    const b = req.body as CreateEmployeeInput;
    res.status(201).json(store.addEmployee({ name: b.name, specialty: b.specialty, active: b.active ?? true }));
  });
  router.put("/employees/:id", validate(schemas.updateEmployee), (req, res) => {
    const b = req.body as UpdateEmployeeInput;
    const updated = store.updateEmployee(String(req.params.id), { name: b.name, specialty: b.specialty, active: b.active ?? true });
    if (!updated) throw new HttpError(404, "La empleada no existe.");
    res.json(updated);
  });

  // Clientas (alimentadas por citas; también alta/edición manual)
  router.get("/clients", (_req, res) => {
    const appointments = store.listAppointments();
    const items = store.listClients().map((c) => {
      const mine = appointments.filter((a) => a.clientId === c.id);
      const completed = mine.filter((a) => a.status === "completed");
      const last = [...mine].sort((a, b) => b.dateTime.localeCompare(a.dateTime))[0];
      return {
        ...c,
        appointmentsCount: mine.length,
        lastVisit: last?.dateTime,
        totalCompleted: completed.reduce((acc, a) => acc + a.precioCobrado, 0),
      };
    });
    res.json(items);
  });
  router.post("/clients", validate(schemas.createClient), (req, res) => {
    res.status(201).json(store.addClient(req.body as CreateClientInput));
  });
  router.put("/clients/:id", validate(schemas.updateClient), (req, res) => {
    const updated = store.updateClient(String(req.params.id), req.body as UpdateClientInput);
    if (!updated) throw new HttpError(404, "La clienta no existe.");
    res.json(updated);
  });

  // Gastos / insumos
  router.get("/expenses", (_req, res) => {
    const items = [...store.listExpenses()].sort((a, b) => b.date.localeCompare(a.date));
    res.json(items);
  });
  router.post("/expenses", validate(schemas.createExpense), (req, res) => {
    const b = req.body as CreateExpenseInput;
    res.status(201).json(store.addExpense({ ...b, active: b.active ?? true }));
  });
  router.put("/expenses/:id", validate(schemas.updateExpense), (req, res) => {
    const b = req.body as UpdateExpenseInput;
    const updated = store.updateExpense(String(req.params.id), { ...b, active: b.active ?? true });
    if (!updated) throw new HttpError(404, "El gasto no existe.");
    res.json(updated);
  });
  // Borrado LÓGICO: el registro queda para auditoría pero deja de contar en caja.
  router.delete("/expenses/:id", (req, res) => {
    const expense = store.getExpense(String(req.params.id));
    if (!expense) throw new HttpError(404, "El gasto no existe.");
    res.json(store.updateExpense(expense.id, { ...expense, active: false }) ?? expense);
  });

  // Resumen de caja (ingresos completadas - gastos). Filtros opcionales: fecha exacta o período desde/hasta.
  router.get("/cash/summary", (req, res) => {
    const fecha = typeof req.query.fecha === "string" && /^\d{4}-\d{2}-\d{2}$/.test(req.query.fecha) ? req.query.fecha : undefined;
    const desde = typeof req.query.desde === "string" && /^\d{4}-\d{2}-\d{2}$/.test(req.query.desde) ? req.query.desde : undefined;
    const hasta = typeof req.query.hasta === "string" && /^\d{4}-\d{2}-\d{2}$/.test(req.query.hasta) ? req.query.hasta : undefined;
    let appts = store.listAppointments().filter((a) => a.status === "completed");
    let expenses = store.listExpenses().filter((e) => e.active !== false);
    if (fecha) {
      appts = appts.filter((a) => a.dateTime.startsWith(fecha));
      expenses = expenses.filter((e) => e.date === fecha);
    } else {
      if (desde) { appts = appts.filter((a) => a.dateTime.slice(0, 10) >= desde); expenses = expenses.filter((e) => e.date >= desde); }
      if (hasta) { appts = appts.filter((a) => a.dateTime.slice(0, 10) <= hasta); expenses = expenses.filter((e) => e.date <= hasta); }
    }
    const income = appts.reduce((acc, a) => acc + a.precioCobrado, 0);
    const expenseTotal = expenses.reduce((acc, e) => acc + e.amount, 0);
    res.json({ income, expenses: expenseTotal, balance: income - expenseTotal });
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
    const { q, status, estado, employeeId, category, categoria, fecha, desde, hasta, page, limit } = req.query as unknown as AppointmentFilters;
    const statusFilter = status ?? estado;
    const categoryFilter = category ?? categoria;

    let items = store.listAppointments();
    if (q) {
      const needle = q.toLowerCase();
      items = items.filter((a) => a.clientName.toLowerCase().includes(needle) || a.clientPhone.toLowerCase().includes(needle));
    }
    if (statusFilter) items = items.filter((a) => a.status === statusFilter);
    if (employeeId) items = items.filter((a) => a.employeeId === employeeId);
    if (fecha) items = items.filter((a) => a.dateTime.startsWith(fecha));
    // Rango inclusivo por día (vista calendario Semana/Mes): compara el AAAA-MM-DD del dateTime.
    if (desde) items = items.filter((a) => a.dateTime.slice(0, 10) >= desde);
    if (hasta) items = items.filter((a) => a.dateTime.slice(0, 10) <= hasta);
    if (categoryFilter) {
      const idsOfCategory = new Set(store.listServices().filter((s) => s.category === categoryFilter).map((s) => s.id));
      items = items.filter((a) => idsOfCategory.has(a.serviceId));
    }

    // Orden: más recientes primero (dateTime descendente).
    items.sort((a, b) => b.dateTime.localeCompare(a.dateTime));

    // summary sobre el conjunto FILTRADO (no sobre todas las citas).
    const completed = items.filter((a) => a.status === "completed");
    const summary = {
      completedRevenue: completed.reduce((acc, a) => acc + a.precioCobrado, 0),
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
    // Anotación de solo lectura para la tabla: nombre del servicio y de la empleada.
    const serviceNames = new Map(store.listServices().map((sv) => [sv.id, sv.name]));
    const employeeNames = new Map(store.listEmployees().map((e) => [e.id, e.name]));
    const annotated = items.slice(start, start + limit).map((a) => ({
      ...a,
      serviceName: serviceNames.get(a.serviceId) ?? "—",
      employeeName: employeeNames.get(a.employeeId) ?? "—",
    }));
    res.json({ items: annotated, total, page: safePage, totalPages, summary });
  });

  router.get("/appointments/:id", (req, res) => {
    const appointment = store.getAppointment(String(req.params.id));
    if (!appointment) throw new HttpError(404, "La cita no existe.");
    const service = store.getService(appointment.serviceId);
    const employee = store.getEmployee(appointment.employeeId);
    res.json({
      ...appointment,
      serviceName: service?.name ?? "—",
      employeeName: employee?.name ?? "—",
      serviceCategory: service?.category ?? null,
    });
  });

  router.post("/appointments", validate(schemas.create), (req, res) => {
    const input = req.body as CreateAppointmentInput;
    const service = store.getService(input.serviceId);
    if (!service) throw new HttpError(422, "El servicio seleccionado no existe.", [{ path: "serviceId", message: "El servicio seleccionado no existe." }]);
    if (!service.active) throw new HttpError(422, "El servicio seleccionado no está activo.", [{ path: "serviceId", message: "El servicio seleccionado no está activo." }]);
    const employee = store.getEmployee(input.employeeId);
    if (!employee) throw new HttpError(422, "La empleada seleccionada no existe.", [{ path: "employeeId", message: "La empleada seleccionada no existe." }]);
    if (!employee.active) throw new HttpError(422, "La empleada seleccionada no está activa.", [{ path: "employeeId", message: "La empleada seleccionada no está activa." }]);

    // Clienta: si eligió una existente se usa tal cual; si no, se crea/actualiza a demanda por teléfono.
    let client;
    if (input.clientId) {
      const existing = store.getClient(input.clientId);
      if (!existing) throw new HttpError(422, "La clienta seleccionada no existe.", [{ path: "clientId", message: "La clienta seleccionada no existe." }]);
      client = existing;
    } else {
      if (!input.clientName || !input.clientPhone) {
        throw new HttpError(400, "Los datos enviados no son válidos.", [{ path: "clientName", message: "Elegí una clienta existente o escribí nombre y teléfono para crearla" }]);
      }
      client = store.upsertClient({ name: input.clientName, phone: input.clientPhone });
    }
    const precioCobrado = input.precioCobrado ?? service.price;
    const created = store.addAppointment({
      clientId: client.id,
      clientName: client.name,
      clientPhone: client.phone,
      serviceId: input.serviceId,
      employeeId: input.employeeId,
      dateTime: input.dateTime,
      precioCobrado,
      notes: input.notes,
    });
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
