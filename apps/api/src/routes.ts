import { Router, type Request } from "express";
import { studioToday } from "@belleza-clara/shared";
import type { Store } from "./store.js";
import { validate } from "./middleware/validate.js";
import type { z } from "zod";
import type {
  AppointmentFilters, BalanceCheckInput, CommissionPaymentInput, CreateAppointmentInput, CreateClientInput, CreateEmployeeInput,
  CreateServiceInput, ExpenseInput, UpdateClientInput, UpdateEmployeeInput, UpdateServiceInput, UpdateStatusOutput,
} from "@belleza-clara/shared";

const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** Errores de dominio → código HTTP + cuerpo estándar (el handler central responde). */
export class HttpError extends Error {
  constructor(readonly status: number, message: string, readonly issues?: unknown[]) {
    super(message);
  }
}

/**
 * Teléfono ya usado por OTRA clienta → 409 con el error en el campo teléfono.
 * La base también lo garantiza (`phone_normalized UNIQUE`); este chequeo previo
 * solo existe para dar un mensaje con el nombre de la clienta dueña del número.
 */
function phoneConflict(store: Store, phone: string, path: string, exceptId?: string): HttpError | null {
  const owner = store.findClientByPhone(phone);
  if (!owner || owner.id === exceptId) return null;
  const message = `Ya existe una clienta con ese teléfono (${owner.name}). Buscala por nombre o teléfono para elegirla.`;
  return new HttpError(409, message, [{ path, message }]);
}

/**
 * Empleada de un gasto: debe existir; y si se ASIGNA (alta, o cambio en una
 * edición) tiene que estar activa. Un gasto viejo de una empleada que después
 * se dio de baja se puede seguir editando sin cambiarla.
 */
function checkExpenseEmployee(store: Store, employeeId: string | undefined, previousId?: string): void {
  if (!employeeId) return;
  const employee = store.getEmployee(employeeId);
  if (!employee) throw new HttpError(422, "La empleada seleccionada no existe.", [{ path: "employeeId", message: "La empleada seleccionada no existe." }]);
  if (!employee.active && employeeId !== previousId) {
    throw new HttpError(422, "La empleada seleccionada no está activa.", [{ path: "employeeId", message: "La empleada seleccionada no está activa." }]);
  }
}

/** Fecha `AAAA-MM-DD` de la querystring: ausente = sin filtro; presente y mal formada = 400. */
function queryDay(req: Request, key: string): string | undefined {
  const raw = req.query[key];
  if (raw === undefined || raw === "") return undefined;
  if (typeof raw !== "string" || !DAY_PATTERN.test(raw)) {
    throw new HttpError(400, "Los datos enviados no son válidos.", [{ path: key, message: "La fecha debe tener el formato AAAA-MM-DD" }]);
  }
  return raw;
}
const queryRange = (req: Request) => ({ desde: queryDay(req, "desde"), hasta: queryDay(req, "hasta") });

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
  copyFixedExpenses: Schema;
  createCommissionPayment: Schema;
  createBalanceCheck: Schema;
}

/**
 * @param today "hoy" del estudio. Por defecto el real; la demo con fecha fija
 *   (`SEED_TODAY`, regresión visual) lo fija para que saldos y arqueos coincidan con sus datos.
 */
export function catalogRouter(store: Store, schemas: CatalogSchemas, today: () => string = studioToday): Router {
  const router = Router();

  // Servicios
  router.get("/services", (_req, res) => res.json(store.listServices()));
  router.post("/services", validate(schemas.createService), (req, res) => {
    const b = req.body as CreateServiceInput;
    res.status(201).json(store.addService({ name: b.name, category: b.category, price: b.price, active: b.active ?? true }));
  });
  router.put("/services/:id", validate(schemas.updateService), (req, res) => {
    const b = req.body as UpdateServiceInput;
    const updated = store.updateService(String(req.params.id), { name: b.name, category: b.category, price: b.price, active: b.active ?? true });
    if (!updated) throw new HttpError(404, "El servicio no existe.");
    res.json(updated);
  });

  // Empleadas
  router.get("/employees", (_req, res) => res.json(store.listEmployees()));
  router.post("/employees", validate(schemas.createEmployee), (req, res) => {
    const b = req.body as CreateEmployeeInput;
    res.status(201).json(store.addEmployee({ name: b.name, specialty: b.specialty, commissionPct: b.commissionPct ?? 0, active: b.active ?? true }));
  });
  router.put("/employees/:id", validate(schemas.updateEmployee), (req, res) => {
    const b = req.body as UpdateEmployeeInput;
    const updated = store.updateEmployee(String(req.params.id), { name: b.name, specialty: b.specialty, commissionPct: b.commissionPct ?? 0, active: b.active ?? true });
    if (!updated) throw new HttpError(404, "La empleada no existe.");
    res.json(updated);
  });

  // Clientas (alimentadas por citas; también alta/edición manual). El historial
  // (cantidad de citas, última visita, total cobrado) lo agrega la base.
  router.get("/clients", (_req, res) => res.json(store.listClientsWithStats()));
  router.post("/clients", validate(schemas.createClient), (req, res) => {
    const input = req.body as CreateClientInput;
    const conflict = phoneConflict(store, input.phone, "phone");
    if (conflict) throw conflict;
    res.status(201).json(store.addClient({ name: input.name, phone: input.phone }));
  });
  router.put("/clients/:id", validate(schemas.updateClient), (req, res) => {
    const id = String(req.params.id);
    const input = req.body as UpdateClientInput;
    if (!store.getClient(id)) throw new HttpError(404, "La clienta no existe.");
    const conflict = phoneConflict(store, input.phone, "phone", id);
    if (conflict) throw conflict;
    const updated = store.updateClient(id, { name: input.name, phone: input.phone });
    if (!updated) throw new HttpError(404, "La clienta no existe.");
    res.json(updated);
  });

  // Gastos / insumos. Cada gasto se relaciona con una categoría (tabla propia:
  // la API la busca por nombre o la crea), y opcionalmente con un rubro y una empleada.
  router.get("/expenses", (req, res) => res.json(store.listExpenses(queryRange(req))));
  router.get("/expense-categories", (_req, res) => res.json(store.listExpenseCategories()));
  router.post("/expenses", validate(schemas.createExpense), (req, res) => {
    const b = req.body as ExpenseInput;
    checkExpenseEmployee(store, b.employeeId);
    res.status(201).json(store.addExpense({
      concept: b.concept, category: b.category, serviceCategory: b.serviceCategory, employeeId: b.employeeId, amount: b.amount, date: b.date,
      kind: b.kind, paymentMethod: b.paymentMethod, active: b.active,
    }));
  });
  // Repite los gastos fijos del mes anterior que todavía no estén cargados en `month`.
  router.post("/expenses/copy-fixed", validate(schemas.copyFixedExpenses), (req, res) => {
    const { month } = req.body as { month: string };
    res.status(201).json(store.copyFixedExpenses(month));
  });
  router.put("/expenses/:id", validate(schemas.updateExpense), (req, res) => {
    const id = String(req.params.id);
    const b = req.body as ExpenseInput;
    const current = store.getExpense(id);
    if (!current) throw new HttpError(404, "El gasto no existe.");
    checkExpenseEmployee(store, b.employeeId, current.employeeId);
    const updated = store.updateExpense(id, {
      concept: b.concept, category: b.category, serviceCategory: b.serviceCategory, employeeId: b.employeeId, amount: b.amount, date: b.date,
      kind: b.kind, paymentMethod: b.paymentMethod, active: b.active,
    });
    if (!updated) throw new HttpError(404, "El gasto no existe.");
    res.json(updated);
  });
  // Borrado LÓGICO: el registro queda para auditoría pero deja de contar en caja.
  router.delete("/expenses/:id", (req, res) => {
    const updated = store.deactivateExpense(String(req.params.id));
    if (!updated) throw new HttpError(404, "El gasto no existe.");
    res.json(updated);
  });

  // Resultado del período (ingresos − comisiones − gastos). Filtros opcionales:
  // fecha exacta o período desde/hasta. Un filtro mal formado es 400, no "se ignora".
  router.get("/cash/summary", (req, res) => {
    res.json(store.cashSummary({ fecha: queryDay(req, "fecha"), ...queryRange(req) }));
  });

  // Caja (efectivo) y Cuenta (transferencias): saldos, movimientos y arqueos.
  router.get("/cash/accounts", (_req, res) => res.json(store.accountBalances(today())));
  router.get("/cash/movements", (req, res) => res.json(store.cashMovements(queryRange(req))));
  router.post("/cash/checks", validate(schemas.createBalanceCheck), (req, res) => {
    const b = req.body as BalanceCheckInput;
    // el arqueo es de HOY (en la zona del estudio): compara contra el saldo de ahora
    res.status(201).json(store.addBalanceCheck({ account: b.account, counted: b.counted, notes: b.notes, date: today() }));
  });

  // Comisiones: liquidación del período y pagos a las empleadas.
  router.get("/commissions", (req, res) => res.json(store.commissionReport(queryRange(req))));
  router.get("/commission-payments", (req, res) => res.json(store.listCommissionPayments(queryRange(req))));
  router.post("/commission-payments", validate(schemas.createCommissionPayment), (req, res) => {
    const b = req.body as CommissionPaymentInput;
    // se le puede pagar a una empleada dada de baja (se le sigue debiendo), pero tiene que existir
    if (!store.getEmployee(b.employeeId)) {
      throw new HttpError(422, "La empleada seleccionada no existe.", [{ path: "employeeId", message: "La empleada seleccionada no existe." }]);
    }
    res.status(201).json(store.addCommissionPayment({ employeeId: b.employeeId, amount: b.amount, date: b.date, paymentMethod: b.paymentMethod, notes: b.notes }));
  });
  // Anular (baja lógica): queda registrado pero deja de contar.
  router.delete("/commission-payments/:id", (req, res) => {
    const updated = store.deactivateCommissionPayment(String(req.params.id));
    if (!updated) throw new HttpError(404, "El pago no existe.");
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

  // Filtrado, orden (dateTime desc), paginación y resumen sobre el conjunto
  // filtrado se resuelven en SQL (ver SqliteStore.queryAppointments).
  router.get("/appointments", validate(schemas.filters, "query"), (req, res) => {
    const f = req.query as unknown as AppointmentFilters;
    res.json(
      store.queryAppointments({
        q: f.q,
        status: f.status ?? f.estado,
        employeeId: f.employeeId,
        category: f.category ?? f.categoria,
        fecha: f.fecha,
        desde: f.desde,
        hasta: f.hasta,
        page: f.page,
        limit: f.limit,
      }),
    );
  });

  router.get("/appointments/:id", (req, res) => {
    const appointment = store.getAppointment(String(req.params.id));
    if (!appointment) throw new HttpError(404, "La cita no existe.");
    res.json(appointment);
  });

  router.post("/appointments", validate(schemas.create), (req, res) => {
    const input = req.body as CreateAppointmentInput;
    // Todo el alta (clienta nueva + cita) en UNA transacción: si algo falla, no
    // queda una clienta creada sin su cita.
    const created = store.transaction(() => {
      const service = store.getService(input.serviceId);
      if (!service) throw new HttpError(422, "El servicio seleccionado no existe.", [{ path: "serviceId", message: "El servicio seleccionado no existe." }]);
      if (!service.active) throw new HttpError(422, "El servicio seleccionado no está activo.", [{ path: "serviceId", message: "El servicio seleccionado no está activo." }]);
      const employee = store.getEmployee(input.employeeId);
      if (!employee) throw new HttpError(422, "La empleada seleccionada no existe.", [{ path: "employeeId", message: "La empleada seleccionada no existe." }]);
      if (!employee.active) throw new HttpError(422, "La empleada seleccionada no está activa.", [{ path: "employeeId", message: "La empleada seleccionada no está activa." }]);

      // Clienta: si eligió una existente se usa tal cual; si no, se crea a demanda.
      // Un teléfono que ya pertenece a otra clienta NO la renombra en silencio: si
      // el nombre coincide se reutiliza; si no, 409 para que la elija del buscador.
      let client;
      if (input.clientId) {
        client = store.getClient(input.clientId);
        if (!client) throw new HttpError(422, "La clienta seleccionada no existe.", [{ path: "clientId", message: "La clienta seleccionada no existe." }]);
      } else {
        if (!input.clientName || !input.clientPhone) {
          throw new HttpError(400, "Los datos enviados no son válidos.", [{ path: "clientName", message: "Elegí una clienta existente o escribí nombre y teléfono para crearla" }]);
        }
        const owner = store.findClientByPhone(input.clientPhone);
        if (owner && owner.name.trim().toLowerCase() === input.clientName.trim().toLowerCase()) {
          client = owner;
        } else {
          const conflict = phoneConflict(store, input.clientPhone, "clientPhone");
          if (conflict) throw conflict;
          client = store.addClient({ name: input.clientName, phone: input.clientPhone });
        }
      }
      return store.addAppointment({
        clientId: client.id,
        clientName: client.name,
        clientPhone: client.phone,
        serviceId: input.serviceId,
        employeeId: input.employeeId,
        dateTime: input.dateTime,
        precioCobrado: input.precioCobrado ?? service.price,
        listPrice: service.price,
        notes: input.notes,
      });
    });
    res.status(201).json(created);
  });

  router.patch("/appointments/:id/status", validate(schemas.updateStatus), (req, res) => {
    // Validar ANTES de simular: un body inválido debe dar 400 aunque venga ?simulateError=true.
    const { status, paymentMethod } = req.body as UpdateStatusOutput;
    if (req.query.simulateError === "true") {
      throw new HttpError(500, "Fallo simulado del servidor.");
    }
    const result = store.transitionAppointmentStatus(String(req.params.id), status, paymentMethod);
    if (!result.ok && result.reason === "not_found") throw new HttpError(404, "La cita no existe.");
    if (!result.ok) throw new HttpError(409, "Esta cita ya está completada o cancelada.");
    res.json(result.appointment);
  });

  return router;
}
