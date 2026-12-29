import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import request from "supertest";
import type { Agent } from "supertest";
import { createApp } from "./index.js";
import type { Store } from "./store.js";
import { studioToday } from "@belleza-clara/shared";

/** Año siguiente: las citas de prueba siempre quedan en el futuro (la regla rechaza el pasado). */
const NEXT_YEAR = new Date().getFullYear() + 1;

let agent: Agent;
let dir: string;
let store: Store;

/**
 * Cita pendiente de HOY (más temprano): la API no deja crear citas en el pasado
 * ni completar las futuras, así que se arma directo en la base.
 */
function pendingToday(): { id: string; precioCobrado: number; dateTime: string } {
  const client = store.listClientsWithStats()[0];
  const service = store.listServices().find((x) => x.active);
  const employee = store.listEmployees().find((x) => x.active);
  if (!client || !service || !employee) throw new Error("seed incompleto");
  return store.addAppointment({
    clientId: client.id, clientName: client.name, clientPhone: client.phone, serviceId: service.id, employeeId: employee.id,
    dateTime: `${studioToday()}T00:00`, precioCobrado: service.price, listPrice: service.price, notes: undefined,
  });
}

beforeAll(() => {
  // db/seed en un tmp aislado por corrida: no toca el data/ del repo.
  dir = mkdtempSync(join(tmpdir(), "bc-api-"));
  const app = createApp({
    dbPath: join(dir, "test.db"),
    legacyJsonPath: null,
    seedPath: join(process.cwd(), "data", "seed.json"),
  });
  agent = request(app);
  store = app.locals.store as Store;
});

afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("GET /api/health", () => {
  it("responde ok", async () => {
    const res = await agent.get("/api/health").expect(200);
    expect(res.body).toEqual({ status: "ok" });
  });
});

describe("validación [2] — mismo mensaje que el formulario", () => {
  it("un POST inválido devuelve los mensajes en español de shared", async () => {
    const res = await agent
      .post("/api/appointments")
      .send({ clientName: "M", clientPhone: "12", serviceId: "", employeeId: "", dateTime: "2020-01-01T10:00" })
      .expect(400);
    expect(res.body.message).toBe("Los datos enviados no son válidos.");
    const paths = (res.body.issues as { path: string }[]).map((i) => i.path);
    expect(paths).toContain("clientName");
    expect(res.body.issues.find((i: { path: string }) => i.path === "clientName").message).toBe(
      "El nombre de la clienta debe tener al menos 2 caracteres",
    );
  });
});

describe("Servicios — CRUD y activo [1][2]", () => {
  it("lista servicios con active y sin durationMin", async () => {
    const res = await agent.get("/api/services?limit=50").expect(200);
    expect(res.body.items.length).toBeGreaterThan(0);
    expect(res.body.items[0].active).toBeTypeOf("boolean");
    expect("durationMin" in res.body.items[0]).toBe(false);
  });

  it("actualiza servicio (nombre/precio/categoría/activo)", async () => {
    const servicios = await agent.get("/api/services?limit=50").expect(200);
    const target = servicios.body.items[0];
    const res = await agent
      .put(`/api/services/${target.id}`)
      .send({ name: "Manicura premium", price: 12000, category: target.category, active: false })
      .expect(200);
    expect(res.body).toMatchObject({ id: target.id, name: "Manicura premium", price: 12000, active: false });
    expect("durationMin" in res.body).toBe(false);
  });

  it("400 si la edición viola esquema [2] (mismo mensaje)", async () => {
    const servicios = await agent.get("/api/services?limit=50").expect(200);
    const res = await agent
      .put(`/api/services/${servicios.body.items[0].id}`)
      .send({ name: "X", price: 12000, category: "UNAS", active: true })
      .expect(400);
    expect(res.body.issues.some((i: { path: string }) => i.path === "name")).toBe(true);
  });
});

describe("POST /api/appointments — clienta a demanda y precioCobrado", () => {
  it("crea cita pendiente, congela precioCobrado y crea la clienta", async () => {
    const servicios = (await agent.get("/api/services?limit=50").expect(200)).body.items;
    const srv = servicios.find((s: { active: boolean }) => s.active);
    const empleados = (await agent.get("/api/employees?limit=50").expect(200)).body.items;
    const emp = empleados.find((e: { active: boolean }) => e.active);
    const res = await agent
      .post("/api/appointments")
      .send({
        clientName: "Rosa Medina",
        clientPhone: "+54 11 2222-3333",
        serviceId: srv.id,
        employeeId: emp.id,
        dateTime: `${NEXT_YEAR}-06-01T10:00`,
      })
      .expect(201);
    expect(res.body.status).toBe("pending");
    expect(res.body.precioCobrado).toBe(srv.price);
    expect(res.body.clientId).toBeTruthy();

    const clients = (await agent.get("/api/clients?q=Rosa%20Medina").expect(200)).body.items;
    expect(clients.some((c: { name: string }) => c.name === "Rosa Medina")).toBe(true);
  });

  it("permite ajustar precioCobrado (snapshot)", async () => {
    const servicios = (await agent.get("/api/services?limit=50").expect(200)).body.items;
    const srv = servicios.find((s: { active: boolean }) => s.active);
    const emp = (await agent.get("/api/employees?limit=50").expect(200)).body.items.find((e: { active: boolean }) => e.active);
    const res = await agent
      .post("/api/appointments")
      .send({ clientName: "Rosa Medina", clientPhone: "+54 11 2222-3333", serviceId: srv.id, employeeId: emp.id, dateTime: `${NEXT_YEAR}-06-02T10:00`, precioCobrado: 9999 })
      .expect(201);
    expect(res.body.precioCobrado).toBe(9999);
  });

  it("usa la clienta existente cuando llega clientId (sin crear duplicada)", async () => {
    const page = (await agent.get("/api/clients?limit=50").expect(200)).body;
    const existing = page.items[0];
    const srv = (await agent.get("/api/services?limit=50").expect(200)).body.items.find((x: { active: boolean }) => x.active);
    const emp = (await agent.get("/api/employees?limit=50").expect(200)).body.items.find((x: { active: boolean }) => x.active);
    // el total de la cartera (no el largo de la página: con más de 50 la comparación no probaba nada)
    const before = page.total;
    const res = await agent
      .post("/api/appointments")
      .send({ clientId: existing.id, serviceId: srv.id, employeeId: emp.id, dateTime: `${NEXT_YEAR}-06-05T10:00` })
      .expect(201);
    expect(res.body.clientId).toBe(existing.id);
    expect(res.body.clientName).toBe(existing.name);
    const after = (await agent.get("/api/clients?limit=1").expect(200)).body.total;
    expect(after).toBe(before); // no se creó ninguna nueva
  });

  it("rechaza clientId inexistente con 422", async () => {
    const srv = (await agent.get("/api/services?limit=50").expect(200)).body.items.find((x: { active: boolean }) => x.active);
    const emp = (await agent.get("/api/employees?limit=50").expect(200)).body.items.find((x: { active: boolean }) => x.active);
    const res = await agent
      .post("/api/appointments")
      .send({ clientId: "cli-no-existe", serviceId: srv.id, employeeId: emp.id, dateTime: `${NEXT_YEAR}-06-06T10:00` })
      .expect(422);
    expect(res.body.issues[0].path).toBe("clientId");
  });

  it("rechaza servicio inexistente con 422 y mismo formato", async () => {
    const emp = (await agent.get("/api/employees?limit=50").expect(200)).body.items[0];
    const res = await agent
      .post("/api/appointments")
      .send({ clientName: "Rosa Medina", clientPhone: "+54 11 2222-3333", serviceId: "srv-inexistente", employeeId: emp.id, dateTime: `${NEXT_YEAR}-06-01T10:00` })
      .expect(422);
    expect(res.body.issues[0].path).toBe("serviceId");
  });

  it("rechaza servicio inactivo con 422", async () => {
    const servicios = (await agent.get("/api/services?limit=50").expect(200)).body.items;
    const inactivo = servicios.find((s: { active: boolean }) => !s.active);
    expect(inactivo).toBeTruthy();
    const emp = (await agent.get("/api/employees?limit=50").expect(200)).body.items.find((e: { active: boolean }) => e.active);
    const res = await agent
      .post("/api/appointments")
      .send({ clientName: "Rosa Medina", clientPhone: "+54 11 2222-3333", serviceId: inactivo.id, employeeId: emp.id, dateTime: `${NEXT_YEAR}-06-03T10:00` })
      .expect(422);
    expect(res.body.issues[0]).toMatchObject({ path: "serviceId", message: "El servicio seleccionado no está activo." });
  });

  it("rechaza empleada inactiva con 422", async () => {
    const servicios = (await agent.get("/api/services?limit=50").expect(200)).body.items;
    const srv = servicios.find((s: { active: boolean }) => s.active);
    // crear empleada inactiva
    const emp = (await agent.post("/api/employees").send({ name: "Empleada Inactiva", specialty: "Test", active: false }).expect(201)).body;
    const res = await agent
      .post("/api/appointments")
      .send({ clientName: "Rosa Medina", clientPhone: "+54 11 2222-3333", serviceId: srv.id, employeeId: emp.id, dateTime: `${NEXT_YEAR}-06-04T10:00` })
      .expect(422);
    expect(res.body.issues[0]).toMatchObject({ path: "employeeId", message: "La empleada seleccionada no está activa." });
  });
});

describe("GET /api/appointments — filtros, orden y summary [4]", () => {
  it("filtra por q y pagina", async () => {
    const res = await agent.get("/api/appointments?limit=5&page=1").expect(200);
    expect(res.body.items.length).toBeLessThanOrEqual(5);
    expect(res.body.page).toBe(1);
    expect(res.body.totalPages).toBeGreaterThanOrEqual(1);
  });

  it("ordena por dateTime descendente", async () => {
    const res = await agent.get("/api/appointments?limit=50").expect(200);
    const fechas = res.body.items.map((a: { dateTime: string }) => a.dateTime);
    const sorted = [...fechas].sort((a, b) => b.localeCompare(a));
    expect(fechas).toEqual(sorted);
  });

  it("filtra por categoría cruzando con el servicio de la cita", async () => {
    const servicios = await agent.get("/api/services?limit=50").expect(200);
    const res = await agent.get("/api/appointments?categoria=PELO&limit=50").expect(200);
    const idsPelo = new Set(servicios.body.items.filter((s: { category: string }) => s.category === "PELO").map((s: { id: string }) => s.id));
    expect(res.body.items.length).toBeGreaterThan(0);
    for (const a of res.body.items) expect(idsPelo.has(a.serviceId)).toBe(true);
  });

  it("filtra por fecha exacta", async () => {
    const all = (await agent.get("/api/appointments?limit=50").expect(200)).body.items;
    const day = all[0].dateTime.slice(0, 10);
    const res = await agent.get(`/api/appointments?fecha=${day}&limit=50`).expect(200);
    expect(res.body.items.length).toBeGreaterThan(0);
    for (const a of res.body.items) expect(a.dateTime.startsWith(day)).toBe(true);
  });

  it("400 si la categoría del filtro no existe en el enum", async () => {
    const res = await agent.get("/api/appointments?categoria=spa").expect(400);
    expect(res.body.issues.some((i: { path: string }) => i.path === "categoria" || i.path === "category")).toBe(true);
  });

  it("filtra por rango desde/hasta (vista calendario)", async () => {
    const res = await agent.get("/api/appointments?desde=2026-01-01&hasta=2099-12-31&limit=50").expect(200);
    expect(res.body.total).toBeGreaterThan(0);
    for (const a of res.body.items) {
      const day = a.dateTime.slice(0, 10);
      expect(day >= "2026-01-01" && day <= "2099-12-31").toBe(true);
    }
    const vacio = await agent.get("/api/appointments?desde=2000-01-01&hasta=2000-01-31&limit=50").expect(200);
    expect(vacio.body.total).toBe(0);
  });

  it("400 si el rango tiene una fecha que no existe en el calendario [2]", async () => {
    const res = await agent.get("/api/appointments?desde=2026-02-30").expect(400);
    expect(res.body.issues.some((i: { path: string }) => i.path === "desde")).toBe(true);
  });

  it("el summary respeta el filtro de estado", async () => {
    const todas = await agent.get("/api/appointments?limit=50").expect(200);
    const soloCompletadas = await agent.get("/api/appointments?estado=completed&limit=50").expect(200);
    expect(soloCompletadas.body.summary.countByStatus.pending).toBe(0);
    expect(soloCompletadas.body.summary.completedRevenue).toBeGreaterThan(0);
    expect(soloCompletadas.body.summary.countByStatus.completed).toBe(todas.body.summary.countByStatus.completed);
  });
});

describe("GET /api/appointments/:id — ficha", () => {
  it("devuelve la cita anotada con nombres y categoría", async () => {
    const list = await agent.get("/api/appointments?limit=1").expect(200);
    const id = list.body.items[0].id;
    const res = await agent.get(`/api/appointments/${id}`).expect(200);
    expect(res.body.id).toBe(id);
    expect(res.body.serviceName).toBeTruthy();
    expect(res.body.employeeName).toBeTruthy();
  });

  it("404 con el formato estándar si no existe", async () => {
    const res = await agent.get("/api/appointments/no-existe").expect(404);
    expect(res.body.message).toBe("La cita no existe.");
  });
});

describe("PATCH /api/appointments/:id/status [3]", () => {
  it("cambia a completed y luego 409 al reintentar", async () => {
    const id = pendingToday().id;
    const updated = await agent.patch(`/api/appointments/${id}/status`).send({ status: "completed", paymentMethod: "cash" }).expect(200);
    expect(updated.body.status).toBe("completed");
    const again = await agent.patch(`/api/appointments/${id}/status`).send({ status: "cancelled" }).expect(409);
    expect(again.body.message).toBe("Esta cita ya está completada o cancelada.");
  });

  it("?simulateError=true devuelve 500 real y NO muta el estado", async () => {
    const list = await agent.get("/api/appointments?estado=pending&limit=1").expect(200);
    const id = list.body.items[0].id;
    const fail = await agent.patch(`/api/appointments/${id}/status?simulateError=true`).send({ status: "completed", paymentMethod: "cash" }).expect(500);
    expect(fail.body.message).toBe("Fallo simulado del servidor.");
    // sigue pendiente
    const after = (await agent.get("/api/appointments?estado=pending&limit=50").expect(200)).body.items.find((a: { id: string }) => a.id === id);
    expect(after.status).toBe("pending");
  });
});

describe("Gastos y caja", () => {
  it("crea gasto y el resumen de caja lo refleja", async () => {
    const before = (await agent.get("/api/cash/summary").expect(200)).body;
    await agent.post("/api/expenses").send({ concept: "Esmaltes", category: "Insumos", amount: 5000, date: "2031-12-01" }).expect(201);
    const after = (await agent.get("/api/cash/summary").expect(200)).body;
    expect(after.expenses).toBe(before.expenses + 5000);
    expect(after.balance).toBe(after.income - after.commissions - after.expenses);
  });

  it("400 por gasto inválido con mensaje en español [2]", async () => {
    const res = await agent.post("/api/expenses").send({ concept: "X", category: "I", amount: -1, date: "mal" }).expect(400);
    expect(res.body.message).toBe("Los datos enviados no son válidos.");
  });

  it("resumen de caja filtra por fecha", async () => {
    const fecha = "2031-12-01";
    const res = await agent.get(`/api/cash/summary?fecha=${fecha}`).expect(200);
    // hay al menos el gasto que registramos en 2031-12-01
    expect(res.body.expenses).toBeGreaterThanOrEqual(5000);
    expect(res.body.balance).toBe(res.body.income - res.body.commissions - res.body.expenses);
    // una fecha sin movimientos da 0
    const empty = await agent.get("/api/cash/summary?fecha=2000-01-01").expect(200);
    expect(empty.body).toMatchObject({ income: 0, expenses: 0, balance: 0 });
  });

  it("edita un gasto y la caja refleja el cambio", async () => {
    const created = (await agent.post("/api/expenses").send({ concept: "Descartables", category: "Insumos", amount: 2000, date: "2031-12-02" }).expect(201)).body;
    await agent.put(`/api/expenses/${created.id}`).send({ concept: "Descartables", category: "Insumos", amount: 3500, date: "2031-12-02" }).expect(200);
    const res = await agent.get("/api/cash/summary?fecha=2031-12-02").expect(200);
    expect(res.body.expenses).toBe(3500);
  });

  it("DELETE es lógico: el gasto deja de contar pero sigue listado inactivo", async () => {
    const created = (await agent.post("/api/expenses").send({ concept: "Cera", category: "Insumos", amount: 1500, date: "2031-12-03" }).expect(201)).body;
    await agent.delete(`/api/expenses/${created.id}`).expect(200);
    const list = (await agent.get("/api/expenses?limit=50").expect(200)).body.items;
    const gone = list.find((x: { id: string }) => x.id === created.id);
    expect(gone.active).toBe(false);
    const caja = await agent.get("/api/cash/summary?fecha=2031-12-03").expect(200);
    expect(caja.body.expenses).toBe(0); // no cuenta
  });

  it("resumen de caja filtra por período desde/hasta", async () => {
    const res = await agent.get("/api/cash/summary?desde=2031-12-01&hasta=2031-12-01").expect(200);
    expect(res.body.expenses).toBeGreaterThanOrEqual(5000);
    const none = await agent.get("/api/cash/summary?desde=2000-01-01&hasta=2000-01-02").expect(200);
    expect(none.body).toMatchObject({ income: 0, expenses: 0, balance: 0 });
  });
});

describe("robustez de la API", () => {
  it("un JSON mal formado responde 400 con el formato estándar (no 500)", async () => {
    const res = await agent.post("/api/appointments").set("content-type", "application/json").send("{").expect(400);
    expect(res.body).toEqual({ message: "El cuerpo de la solicitud no es un JSON válido.", issues: [] });
  });

  it("acepta montos de 2 decimales como 19,99 (coma flotante)", async () => {
    const res = await agent.post("/api/services").send({ name: "Esmaltado", category: "UNAS", price: 19.99 }).expect(201);
    expect(res.body.price).toBe(19.99);
  });

  it("/api/cash/summary rechaza una fecha mal formada con 400", async () => {
    const res = await agent.get("/api/cash/summary?fecha=2026-1-1").expect(400);
    expect(res.body.issues[0].path).toBe("fecha");
  });

  it("los totales de caja se redondean a centavos", async () => {
    const res = await agent.get("/api/cash/summary").expect(200);
    for (const n of [res.body.income, res.body.expenses, res.body.balance]) {
      expect(Math.round(n * 100) / 100).toBe(n);
    }
  });
});

describe("clientas: teléfono único (sin renombrar en silencio)", () => {
  it("alta manual con un teléfono existente → 409 en el campo phone", async () => {
    const existing = (await agent.get("/api/clients?limit=50").expect(200)).body.items[0];
    const res = await agent.post("/api/clients").send({ name: "Otra Persona", phone: existing.phone }).expect(409);
    expect(res.body.issues[0].path).toBe("phone");
    const after = (await agent.get("/api/clients?limit=50").expect(200)).body.items.find((c: { id: string }) => c.id === existing.id);
    expect(after.name).toBe(existing.name);
  });

  it("editar con el teléfono de OTRA clienta → 409; con el propio → 200", async () => {
    const [a, b] = (await agent.get("/api/clients?limit=50").expect(200)).body.items;
    await agent.put(`/api/clients/${a.id}`).send({ name: a.name, phone: b.phone }).expect(409);
    await agent.put(`/api/clients/${a.id}`).send({ name: a.name, phone: a.phone }).expect(200);
  });

  it("cita con clienta nueva cuyo teléfono ya existe: mismo nombre reutiliza, otro nombre → 409", async () => {
    const existing = (await agent.get("/api/clients?limit=50").expect(200)).body.items[0];
    const srv = (await agent.get("/api/services?limit=50").expect(200)).body.items.find((s: { active: boolean }) => s.active);
    const emp = (await agent.get("/api/employees?limit=50").expect(200)).body.items.find((e: { active: boolean }) => e.active);
    const base = { serviceId: srv.id, employeeId: emp.id, dateTime: `${NEXT_YEAR}-07-01T10:00` };
    const ok = await agent.post("/api/appointments").send({ ...base, clientName: existing.name.toUpperCase(), clientPhone: existing.phone }).expect(201);
    expect(ok.body.clientId).toBe(existing.id);
    const conflict = await agent.post("/api/appointments").send({ ...base, clientName: "Nombre Distinto", clientPhone: existing.phone }).expect(409);
    expect(conflict.body.issues[0].path).toBe("clientPhone");
  });
});

describe("gastos relacionados: categoría, rubro y empleada", () => {
  it("la categoría se unifica sin importar mayúsculas/espacios y aparece en /expense-categories", async () => {
    const a = (await agent.post("/api/expenses").send({ concept: "Guantes", category: "Descartables", amount: 100, date: "2026-11-01" }).expect(201)).body;
    const b = (await agent.post("/api/expenses").send({ concept: "Toallas", category: "  DESCARTABLES ", amount: 200, date: "2026-11-02" }).expect(201)).body;
    expect(b.categoryId).toBe(a.categoryId);
    expect(b.category).toBe("Descartables");
    const cats = (await agent.get("/api/expense-categories").expect(200)).body as { name: string; expensesCount: number }[];
    expect(cats.filter((c) => c.name.toLowerCase() === "descartables")).toEqual([expect.objectContaining({ expensesCount: 2 })]);
  });

  it("rubro y empleada opcionales; la respuesta trae el nombre de la empleada", async () => {
    const res = await agent.post("/api/expenses").send({ concept: "Esmaltes", category: "Insumos", serviceCategory: "UNAS", employeeId: "emp-1", amount: 300, date: "2026-11-03" }).expect(201);
    expect(res.body).toMatchObject({ serviceCategory: "UNAS", employeeId: "emp-1", employeeName: expect.any(String) });
    const vacio = await agent.post("/api/expenses").send({ concept: "Luz", category: "Servicios", serviceCategory: "", employeeId: "", amount: 50, date: "2026-11-03" }).expect(201);
    expect(vacio.body.serviceCategory).toBeUndefined();
    expect(vacio.body.employeeId).toBeUndefined();
  });

  it("empleada inexistente → 422; rubro inválido → 400", async () => {
    const r = await agent.post("/api/expenses").send({ concept: "X1", category: "Insumos", employeeId: "emp-nada", amount: 1, date: "2026-11-04" }).expect(422);
    expect(r.body.issues[0].path).toBe("employeeId");
    await agent.post("/api/expenses").send({ concept: "X2", category: "Insumos", serviceCategory: "OTRO", amount: 1, date: "2026-11-04" }).expect(400);
  });

  it("empleada inactiva: no se puede asignar a un gasto nuevo, pero se puede editar uno viejo sin cambiarla", async () => {
    const emp = (await agent.post("/api/employees").send({ name: "Temporal Baja", active: true }).expect(201)).body;
    const gasto = (await agent.post("/api/expenses").send({ concept: "Comisión", category: "Comisiones", employeeId: emp.id, amount: 1000, date: "2026-11-05" }).expect(201)).body;
    await agent.put(`/api/employees/${emp.id}`).send({ name: emp.name, active: false }).expect(200);
    await agent.post("/api/expenses").send({ concept: "Otra", category: "Comisiones", employeeId: emp.id, amount: 1, date: "2026-11-05" }).expect(422);
    await agent.put(`/api/expenses/${gasto.id}`).send({ concept: "Comisión corregida", category: "Comisiones", employeeId: emp.id, amount: 1200, date: "2026-11-05" }).expect(200);
  });

  it("la caja detalla ingresos − gastos por rubro y los totales cierran", async () => {
    const day = "2026-10-15";
    await agent.post("/api/expenses").send({ concept: "Acrílico", category: "Insumos", serviceCategory: "UNAS", amount: 1500, date: day }).expect(201);
    await agent.post("/api/expenses").send({ concept: "Alquiler", category: "Fijos", amount: 500, date: day }).expect(201);
    const res = (await agent.get(`/api/cash/summary?fecha=${day}`).expect(200)).body as { expenses: number; byRubro: { serviceCategory: string | null; expenses: number; balance: number }[] };
    expect(res.byRubro.find((r) => r.serviceCategory === "UNAS")).toMatchObject({ expenses: 1500, balance: -1500 });
    expect(res.byRubro.find((r) => r.serviceCategory === null)).toMatchObject({ expenses: 500 });
    expect(res.byRubro.reduce((t, r) => t + r.expenses, 0)).toBe(res.expenses);
  });
});

describe("Caja y cuenta, comisiones (F15)", () => {
  it("completar SIN medio de pago es 400 en el campo paymentMethod", async () => {
    const list = await agent.get("/api/appointments?estado=pending&limit=1").expect(200);
    const res = await agent.patch(`/api/appointments/${list.body.items[0].id}/status`).send({ status: "completed" }).expect(400);
    expect(res.body.issues).toEqual([{ path: "paymentMethod", message: "Elegí cómo pagó la clienta: efectivo o transferencia" }]);
  });

  it("cobrar por transferencia queda en Cuenta (movimientos)", async () => {
    const pending = pendingToday();
    const day = pending.dateTime.slice(0, 10);
    const completed = await agent.patch(`/api/appointments/${pending.id}/status`).send({ status: "completed", paymentMethod: "transfer" }).expect(200);
    expect(completed.body).toMatchObject({ paymentMethod: "transfer", commissionPct: expect.any(Number) });
    const movements = (await agent.get(`/api/cash/movements?desde=${day}&hasta=${day}&limit=50`).expect(200)).body.items;
    expect(movements).toContainEqual(expect.objectContaining({ id: `cobro-${pending.id}`, kind: "income", account: "transfer", amount: pending.precioCobrado }));
  });

  it("arqueo: valida, guarda lo esperado y deja el saldo en lo contado", async () => {
    await agent.post("/api/cash/checks").send({ account: "cajon", counted: -1 }).expect(400);
    const check = (await agent.post("/api/cash/checks").send({ account: "cash", counted: 12345.5, notes: "cierre" }).expect(201)).body;
    expect(check.difference).toBeCloseTo(check.counted - check.expected, 2);
    const accounts = (await agent.get("/api/cash/accounts").expect(200)).body;
    expect(accounts.cash).toMatchObject({ balance: 12345.5, lastCheck: { id: check.id } });
  });

  it("pagos de comisión: 422 si la empleada no existe, alta y anulación", async () => {
    const bad = await agent.post("/api/commission-payments").send({ employeeId: "emp-nada", amount: 100, date: "2026-12-01", paymentMethod: "cash" }).expect(422);
    expect(bad.body.issues[0].path).toBe("employeeId");
    await agent.post("/api/commission-payments").send({ employeeId: "emp-1", amount: 0, date: "2026-12-01", paymentMethod: "cash" }).expect(400);
    const before = (await agent.get("/api/commissions").expect(200)).body.lines.find((l: { employeeId: string }) => l.employeeId === "emp-1");
    const paid = (await agent.post("/api/commission-payments").send({ employeeId: "emp-1", amount: 1000, date: "2026-12-01", paymentMethod: "transfer" }).expect(201)).body;
    const mid = (await agent.get("/api/commissions").expect(200)).body.lines.find((l: { employeeId: string }) => l.employeeId === "emp-1");
    expect(mid.owed).toBeCloseTo(before.owed - 1000, 2);
    await agent.delete(`/api/commission-payments/${paid.id}`).expect(200);
    await agent.delete("/api/commission-payments/no-existe").expect(404);
    const after = (await agent.get("/api/commissions").expect(200)).body.lines.find((l: { employeeId: string }) => l.employeeId === "emp-1");
    expect(after.owed).toBeCloseTo(before.owed, 2);
  });

  it("empleada con comisión: valida 0–100 entero", async () => {
    const bad = await agent.post("/api/employees").send({ name: "Comisión Mal", commissionPct: 120 }).expect(400);
    expect(bad.body.issues[0]).toEqual({ path: "commissionPct", message: "La comisión no puede superar el 100 %" });
    const ok = await agent.post("/api/employees").send({ name: "Comisión Bien", commissionPct: 35 }).expect(201);
    expect(ok.body.commissionPct).toBe(35);
  });

  it("copiar gastos fijos: valida el mes y no duplica", async () => {
    await agent.post("/api/expenses/copy-fixed").send({ month: "2027-13" }).expect(400);
    await agent.post("/api/expenses").send({ concept: "Alquiler test", category: "Local", amount: 1000, date: "2030-01-15", kind: "fixed" }).expect(201);
    const first = (await agent.post("/api/expenses/copy-fixed").send({ month: "2030-02" }).expect(201)).body;
    expect(first).toEqual([expect.objectContaining({ concept: "Alquiler test", date: "2030-02-15", kind: "fixed" })]);
    expect((await agent.post("/api/expenses/copy-fixed").send({ month: "2030-02" }).expect(201)).body).toEqual([]);
    const feb = (await agent.get("/api/expenses?desde=2030-02-01&hasta=2030-02-28").expect(200)).body.items;
    expect(feb).toHaveLength(1);
  });

  it("los reportes rechazan fechas mal formadas con 400", async () => {
    await agent.get("/api/commissions?desde=2026-1-1").expect(400);
    await agent.get("/api/cash/movements?hasta=ayer").expect(400);
    await agent.get("/api/expenses?desde=x").expect(400);
  });
});

describe("Paginado real en el servidor", () => {
  it("clientas: página, total, búsqueda por nombre y por teléfono", async () => {
    const p1 = (await agent.get("/api/clients?limit=3").expect(200)).body;
    expect(p1.items).toHaveLength(3);
    expect(p1.totalPages).toBe(Math.ceil(p1.total / 3));
    const p2 = (await agent.get("/api/clients?limit=3&page=2").expect(200)).body;
    expect(p2.items[0].id).not.toBe(p1.items[0].id);
    // pedir una página que no existe devuelve la última
    const last = (await agent.get("/api/clients?limit=3&page=999").expect(200)).body;
    expect(last.page).toBe(p1.totalPages);
    const target = p1.items[0];
    const byName = (await agent.get(`/api/clients?q=${encodeURIComponent(target.name.toUpperCase().slice(0, 4))}`).expect(200)).body;
    expect(byName.items.map((c: { id: string }) => c.id)).toContain(target.id);
    const digits = target.phone.replace(/[^0-9]/g, "").slice(-6);
    const byPhone = (await agent.get(`/api/clients?q=${digits.slice(0, 3)}-${digits.slice(3)}`).expect(200)).body;
    expect(byPhone.items.map((c: { id: string }) => c.id)).toContain(target.id);
    await agent.get("/api/clients?limit=500").expect(400);
  });

  it("resumen de clientas sobre toda la cartera", async () => {
    const s = (await agent.get("/api/clients/summary").expect(200)).body;
    const all = (await agent.get("/api/clients?limit=50").expect(200)).body;
    expect(s.total).toBe(all.total);
    expect(s.withVisits).toBeLessThanOrEqual(s.total);
  });

  it("opciones de servicios y empleadas: solo activas, sin paginar", async () => {
    const srv = (await agent.get("/api/services/options").expect(200)).body;
    expect(Array.isArray(srv)).toBe(true);
    expect(srv.every((s: { active: boolean }) => s.active)).toBe(true);
    const emp = (await agent.get("/api/employees/options").expect(200)).body;
    expect(emp.every((e: { active: boolean }) => e.active)).toBe(true);
  });

  it("gastos: búsqueda por concepto o categoría y totales del filtro", async () => {
    const page = (await agent.get("/api/expenses?q=insumos&limit=2").expect(200)).body;
    expect(page.items.length).toBeLessThanOrEqual(2);
    expect(page.summary.count).toBeGreaterThanOrEqual(page.items.filter((e: { active: boolean }) => e.active).length);
    expect(page.summary.total).toBeCloseTo(page.summary.fixed + page.summary.variable, 2);
  });

  it("movimientos: paginados en SQL, filtro por cuenta y totales por cuenta", async () => {
    const all = (await agent.get("/api/cash/movements?limit=50").expect(200)).body;
    const cash = (await agent.get("/api/cash/movements?account=cash&limit=50").expect(200)).body;
    expect(cash.items.every((m: { account: string }) => m.account === "cash")).toBe(true);
    expect(cash.total).toBeLessThanOrEqual(all.total);
    expect(cash.summary).toEqual(all.summary); // los totales por cuenta no dependen del filtro
    const p2 = (await agent.get("/api/cash/movements?limit=5&page=2").expect(200)).body;
    expect(p2.items).toEqual(all.items.slice(5, 10));
  });

  it("vista previa de repetir fijos = lo que copia el POST", async () => {
    await agent.post("/api/expenses").send({ concept: "Seguro previa", category: "Local", amount: 500, date: "2032-04-10", kind: "fixed" }).expect(201);
    const preview = (await agent.get("/api/expenses/copy-fixed?month=2032-05").expect(200)).body;
    const copied = (await agent.post("/api/expenses/copy-fixed").send({ month: "2032-05" }).expect(201)).body;
    expect(preview.map((e: { concept: string; date: string }) => [e.concept, e.date])).toEqual(copied.map((e: { concept: string; date: string }) => [e.concept, e.date]));
    await agent.get("/api/expenses/copy-fixed?month=2032-5").expect(400);
  });
});

describe("Citas: editar, reabrir, corregir el pago y superposición (F17)", () => {
  async function futureAppointment(employeeId = "emp-1", time = "10:00") {
    return (await agent.post("/api/appointments").send({
      clientName: `Edición ${Math.random().toString(36).slice(2, 7)}`, clientPhone: `11 ${String(Date.now()).slice(-8)}`,
      serviceId: "srv-3", employeeId, dateTime: `${NEXT_YEAR}-07-07T${time}`,
    }).expect(201)).body;
  }

  it("no se puede completar una cita futura (422); sí cancelarla", async () => {
    const a = await futureAppointment();
    const res = await agent.patch(`/api/appointments/${a.id}/status`).send({ status: "completed", paymentMethod: "cash" }).expect(422);
    expect(res.body.message).toBe("Solo se puede completar una cita de hoy o de días anteriores.");
    await agent.patch(`/api/appointments/${a.id}/status`).send({ status: "cancelled" }).expect(200);
  });

  it("reprograma una pendiente; valida fecha pasada; otro servicio actualiza el precio de lista", async () => {
    const a = await futureAppointment();
    const body = { serviceId: "srv-2", employeeId: "emp-2", dateTime: `${NEXT_YEAR}-08-08T15:30`, precioCobrado: 8000, notes: "movida" };
    const updated = (await agent.put(`/api/appointments/${a.id}`).send(body).expect(200)).body;
    expect(updated).toMatchObject({ serviceId: "srv-2", employeeId: "emp-2", dateTime: `${NEXT_YEAR}-08-08T15:30`, precioCobrado: 8000, listPrice: 35000, notes: "movida" });
    const past = await agent.put(`/api/appointments/${a.id}`).send({ ...body, dateTime: "2000-01-01T10:00" }).expect(400);
    expect(past.body.issues[0]).toEqual({ path: "dateTime", message: "La cita no puede ser en el pasado" });
    await agent.put("/api/appointments/no-existe").send(body).expect(404);
  });

  it("una pendiente cuya hora ya pasó se corrige sin moverla, pero no a otra fecha pasada", async () => {
    const { id, dateTime } = pendingToday();
    const current = (await agent.get(`/api/appointments/${id}`).expect(200)).body;
    const body = { serviceId: current.serviceId, employeeId: current.employeeId, dateTime, precioCobrado: 5000, notes: "corregida" };
    const fixed = (await agent.put(`/api/appointments/${id}`).send(body).expect(200)).body;
    expect(fixed).toMatchObject({ dateTime, precioCobrado: 5000, notes: "corregida" });
    const moved = await agent.put(`/api/appointments/${id}`).send({ ...body, dateTime: "2000-01-01T10:00" }).expect(400);
    expect(moved.body.issues[0]).toEqual({ path: "dateTime", message: "La cita no puede ser en el pasado" });
  });

  it("una cita cerrada no se edita: se reabre (borra cobro y comisión) y se corrige el pago", async () => {
    const { id } = pendingToday();
    await agent.patch(`/api/appointments/${id}/status`).send({ status: "completed", paymentMethod: "cash" }).expect(200);
    const fixed = (await agent.patch(`/api/appointments/${id}/payment`).send({ paymentMethod: "transfer" }).expect(200)).body;
    expect(fixed.paymentMethod).toBe("transfer");
    await agent.put(`/api/appointments/${id}`).send({ serviceId: "srv-2", employeeId: "emp-1", dateTime: `${NEXT_YEAR}-01-01T10:00`, precioCobrado: 1 }).expect(409);
    const reopened = (await agent.post(`/api/appointments/${id}/reopen`).expect(200)).body;
    expect(reopened).toMatchObject({ status: "pending" });
    expect(reopened.paymentMethod).toBeUndefined();
    expect(reopened.commissionPct).toBeUndefined();
    await agent.post(`/api/appointments/${id}/reopen`).expect(409);
    await agent.patch(`/api/appointments/${id}/payment`).send({ paymentMethod: "cash" }).expect(409); // pendiente: no tiene pago
    // con el fallo simulado no cambia nada (la web revierte su cambio optimista)
    await agent.patch(`/api/appointments/${id}/status`).send({ status: "completed", paymentMethod: "cash" }).expect(200);
    await agent.post(`/api/appointments/${id}/reopen?simulateError=true`).expect(500);
    await agent.patch(`/api/appointments/${id}/payment?simulateError=true`).send({ paymentMethod: "transfer" }).expect(500);
    expect((await agent.get(`/api/appointments/${id}`).expect(200)).body).toMatchObject({ status: "completed", paymentMethod: "cash" });
  });

  it("superposición: misma empleada a menos de 30 minutos (excluye la propia y las canceladas)", async () => {
    const a = await futureAppointment("emp-3", "11:00");
    const near = (await agent.get(`/api/appointments/conflicts?employeeId=emp-3&dateTime=${NEXT_YEAR}-07-07T11:20`).expect(200)).body;
    expect(near.map((x: { id: string }) => x.id)).toContain(a.id);
    const far = (await agent.get(`/api/appointments/conflicts?employeeId=emp-3&dateTime=${NEXT_YEAR}-07-07T11:30`).expect(200)).body;
    expect(far.map((x: { id: string }) => x.id)).not.toContain(a.id);
    const self = (await agent.get(`/api/appointments/conflicts?employeeId=emp-3&dateTime=${NEXT_YEAR}-07-07T11:00&excludeId=${a.id}`).expect(200)).body;
    expect(self.map((x: { id: string }) => x.id)).not.toContain(a.id);
    await agent.get("/api/appointments/conflicts?employeeId=emp-3&dateTime=mañana").expect(400);
  });

  it("clienta: ficha con historial y búsqueda por teléfono antes de confirmar", async () => {
    const c = (await agent.get("/api/clients?limit=1").expect(200)).body.items[0];
    expect((await agent.get(`/api/clients/${c.id}`).expect(200)).body).toMatchObject({ id: c.id, appointmentsCount: expect.any(Number) });
    await agent.get("/api/clients/no-existe").expect(404);
    const hist = (await agent.get(`/api/appointments?clientId=${c.id}&limit=50`).expect(200)).body;
    expect(hist.items.every((a: { clientId: string }) => a.clientId === c.id)).toBe(true);
    const found = (await agent.get(`/api/clients/lookup?phone=${encodeURIComponent(c.phone.replace(/[\s-]/g, ""))}`).expect(200)).body;
    expect(found.client?.id).toBe(c.id);
    expect((await agent.get("/api/clients/lookup?phone=123").expect(200)).body).toEqual({ client: null });
  });
});

describe("Retiros y movimientos entre Caja y Cuenta (F17)", () => {
  it("un retiro baja el saldo; un pase mueve de una cuenta a otra; anular lo revierte", async () => {
    const before = (await agent.get("/api/cash/accounts").expect(200)).body;
    const today = studioToday();
    const retiro = (await agent.post("/api/cash/transfers").send({ kind: "withdrawal", from: "cash", amount: 1000, date: today, notes: "sueldo" }).expect(201)).body;
    const pase = (await agent.post("/api/cash/transfers").send({ kind: "transfer", from: "cash", to: "transfer", amount: 500, date: today }).expect(201)).body;
    const mid = (await agent.get("/api/cash/accounts").expect(200)).body;
    expect(mid.cash.balance).toBeCloseTo(before.cash.balance - 1500, 2);
    expect(mid.transfer.balance).toBeCloseTo(before.transfer.balance + 500, 2);
    const moves = (await agent.get(`/api/cash/movements?desde=${today}&hasta=${today}&limit=50`).expect(200)).body.items;
    expect(moves.filter((m: { transferId?: string }) => m.transferId === pase.id).map((m: { amount: number }) => m.amount).sort()).toEqual([-500, 500]);
    await agent.delete(`/api/cash/transfers/${retiro.id}`).expect(200);
    await agent.delete(`/api/cash/transfers/${pase.id}`).expect(200);
    const after = (await agent.get("/api/cash/accounts").expect(200)).body;
    expect(after.cash.balance).toBeCloseTo(before.cash.balance, 2);
    await agent.delete("/api/cash/transfers/no-existe").expect(404);
  });

  it("valida: el pase necesita destino distinto del origen; un retiro no lleva destino", async () => {
    const res = await agent.post("/api/cash/transfers").send({ kind: "transfer", from: "cash", to: "cash", amount: 1, date: "2027-01-01" }).expect(400);
    expect(res.body.issues[0]).toEqual({ path: "to", message: "La cuenta de destino tiene que ser distinta de la de origen" });
    await agent.post("/api/cash/transfers").send({ kind: "withdrawal", from: "cash", amount: 0, date: "2027-01-01" }).expect(400);
  });
});
