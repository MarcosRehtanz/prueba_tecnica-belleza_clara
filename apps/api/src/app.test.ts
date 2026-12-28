import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import request from "supertest";
import type { Agent } from "supertest";
import { createApp } from "./index.js";

let agent: Agent;
let dir: string;

beforeAll(() => {
  // db/seed en un tmp aislado por corrida: no toca el data/ del repo.
  dir = mkdtempSync(join(tmpdir(), "bc-api-"));
  const app = createApp({
    dbPath: join(dir, "db.json"),
    seedPath: join(process.cwd(), "data", "seed.json"),
  });
  agent = request(app);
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
    const res = await agent.get("/api/services").expect(200);
    expect(res.body.length).toBeGreaterThan(0);
    expect(res.body[0].active).toBeTypeOf("boolean");
    expect("durationMin" in res.body[0]).toBe(false);
  });

  it("actualiza servicio (nombre/precio/categoría/activo)", async () => {
    const servicios = await agent.get("/api/services").expect(200);
    const target = servicios.body[0];
    const res = await agent
      .put(`/api/services/${target.id}`)
      .send({ name: "Manicura premium", price: 12000, category: target.category, active: false })
      .expect(200);
    expect(res.body).toMatchObject({ id: target.id, name: "Manicura premium", price: 12000, active: false });
    expect("durationMin" in res.body).toBe(false);
  });

  it("400 si la edición viola esquema [2] (mismo mensaje)", async () => {
    const servicios = await agent.get("/api/services").expect(200);
    const res = await agent
      .put(`/api/services/${servicios.body[0].id}`)
      .send({ name: "X", price: 12000, category: "UNAS", active: true })
      .expect(400);
    expect(res.body.issues.some((i: { path: string }) => i.path === "name")).toBe(true);
  });
});

describe("POST /api/appointments — clienta a demanda y precioCobrado", () => {
  it("crea cita pendiente, congela precioCobrado y crea la clienta", async () => {
    const servicios = (await agent.get("/api/services").expect(200)).body;
    const srv = servicios.find((s: { active: boolean }) => s.active);
    const empleados = (await agent.get("/api/employees").expect(200)).body;
    const emp = empleados.find((e: { active: boolean }) => e.active);
    const res = await agent
      .post("/api/appointments")
      .send({
        clientName: "Rosa Medina",
        clientPhone: "+54 11 2222-3333",
        serviceId: srv.id,
        employeeId: emp.id,
        dateTime: "2027-06-01T10:00",
      })
      .expect(201);
    expect(res.body.status).toBe("pending");
    expect(res.body.precioCobrado).toBe(srv.price);
    expect(res.body.clientId).toBeTruthy();

    const clients = (await agent.get("/api/clients").expect(200)).body;
    expect(clients.some((c: { name: string }) => c.name === "Rosa Medina")).toBe(true);
  });

  it("permite ajustar precioCobrado (snapshot)", async () => {
    const servicios = (await agent.get("/api/services").expect(200)).body;
    const srv = servicios.find((s: { active: boolean }) => s.active);
    const emp = (await agent.get("/api/employees").expect(200)).body.find((e: { active: boolean }) => e.active);
    const res = await agent
      .post("/api/appointments")
      .send({ clientName: "Rosa Medina", clientPhone: "+54 11 2222-3333", serviceId: srv.id, employeeId: emp.id, dateTime: "2027-06-02T10:00", precioCobrado: 9999 })
      .expect(201);
    expect(res.body.precioCobrado).toBe(9999);
  });

  it("usa la clienta existente cuando llega clientId (sin crear duplicada)", async () => {
    const clients = (await agent.get("/api/clients").expect(200)).body;
    const existing = clients[0];
    const srv = (await agent.get("/api/services").expect(200)).body.find((x: { active: boolean }) => x.active);
    const emp = (await agent.get("/api/employees").expect(200)).body.find((x: { active: boolean }) => x.active);
    const before = clients.length;
    const res = await agent
      .post("/api/appointments")
      .send({ clientId: existing.id, serviceId: srv.id, employeeId: emp.id, dateTime: "2027-06-05T10:00" })
      .expect(201);
    expect(res.body.clientId).toBe(existing.id);
    expect(res.body.clientName).toBe(existing.name);
    const after = (await agent.get("/api/clients").expect(200)).body;
    expect(after.length).toBe(before); // no se creó ninguna nueva
  });

  it("rechaza clientId inexistente con 422", async () => {
    const srv = (await agent.get("/api/services").expect(200)).body.find((x: { active: boolean }) => x.active);
    const emp = (await agent.get("/api/employees").expect(200)).body.find((x: { active: boolean }) => x.active);
    const res = await agent
      .post("/api/appointments")
      .send({ clientId: "cli-no-existe", serviceId: srv.id, employeeId: emp.id, dateTime: "2027-06-06T10:00" })
      .expect(422);
    expect(res.body.issues[0].path).toBe("clientId");
  });

  it("rechaza servicio inexistente con 422 y mismo formato", async () => {
    const emp = (await agent.get("/api/employees").expect(200)).body[0];
    const res = await agent
      .post("/api/appointments")
      .send({ clientName: "Rosa Medina", clientPhone: "+54 11 2222-3333", serviceId: "srv-inexistente", employeeId: emp.id, dateTime: "2027-06-01T10:00" })
      .expect(422);
    expect(res.body.issues[0].path).toBe("serviceId");
  });

  it("rechaza servicio inactivo con 422", async () => {
    const servicios = (await agent.get("/api/services").expect(200)).body;
    const inactivo = servicios.find((s: { active: boolean }) => !s.active);
    expect(inactivo).toBeTruthy();
    const emp = (await agent.get("/api/employees").expect(200)).body.find((e: { active: boolean }) => e.active);
    const res = await agent
      .post("/api/appointments")
      .send({ clientName: "Rosa Medina", clientPhone: "+54 11 2222-3333", serviceId: inactivo.id, employeeId: emp.id, dateTime: "2027-06-03T10:00" })
      .expect(422);
    expect(res.body.issues[0]).toMatchObject({ path: "serviceId", message: "El servicio seleccionado no está activo." });
  });

  it("rechaza empleada inactiva con 422", async () => {
    const servicios = (await agent.get("/api/services").expect(200)).body;
    const srv = servicios.find((s: { active: boolean }) => s.active);
    // crear empleada inactiva
    const emp = (await agent.post("/api/employees").send({ name: "Empleada Inactiva", specialty: "Test", active: false }).expect(201)).body;
    const res = await agent
      .post("/api/appointments")
      .send({ clientName: "Rosa Medina", clientPhone: "+54 11 2222-3333", serviceId: srv.id, employeeId: emp.id, dateTime: "2027-06-04T10:00" })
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
    const servicios = await agent.get("/api/services").expect(200);
    const res = await agent.get("/api/appointments?categoria=PELO&limit=50").expect(200);
    const idsPelo = new Set(servicios.body.filter((s: { category: string }) => s.category === "PELO").map((s: { id: string }) => s.id));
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
    const list = await agent.get("/api/appointments?estado=pending&limit=1").expect(200);
    const id = list.body.items[0].id;
    const updated = await agent.patch(`/api/appointments/${id}/status`).send({ status: "completed" }).expect(200);
    expect(updated.body.status).toBe("completed");
    const again = await agent.patch(`/api/appointments/${id}/status`).send({ status: "cancelled" }).expect(409);
    expect(again.body.message).toBe("Esta cita ya está completada o cancelada.");
  });

  it("?simulateError=true devuelve 500 real y NO muta el estado", async () => {
    const list = await agent.get("/api/appointments?estado=pending&limit=1").expect(200);
    const id = list.body.items[0].id;
    const fail = await agent.patch(`/api/appointments/${id}/status?simulateError=true`).send({ status: "completed" }).expect(500);
    expect(fail.body.message).toBe("Fallo simulado del servidor.");
    // sigue pendiente
    const after = (await agent.get("/api/appointments?estado=pending&limit=50").expect(200)).body.items.find((a: { id: string }) => a.id === id);
    expect(after.status).toBe("pending");
  });
});

describe("Gastos y caja", () => {
  it("crea gasto y el resumen de caja lo refleja", async () => {
    const before = (await agent.get("/api/cash/summary").expect(200)).body;
    await agent.post("/api/expenses").send({ concept: "Esmaltes", category: "Insumos", amount: 5000, date: "2026-12-01" }).expect(201);
    const after = (await agent.get("/api/cash/summary").expect(200)).body;
    expect(after.expenses).toBe(before.expenses + 5000);
    expect(after.balance).toBe(after.income - after.expenses);
  });

  it("400 por gasto inválido con mensaje en español [2]", async () => {
    const res = await agent.post("/api/expenses").send({ concept: "X", category: "I", amount: -1, date: "mal" }).expect(400);
    expect(res.body.message).toBe("Los datos enviados no son válidos.");
  });

  it("resumen de caja filtra por fecha", async () => {
    const fecha = "2026-12-01";
    const res = await agent.get(`/api/cash/summary?fecha=${fecha}`).expect(200);
    // hay al menos el gasto que registramos en 2026-12-01
    expect(res.body.expenses).toBeGreaterThanOrEqual(5000);
    expect(res.body.balance).toBe(res.body.income - res.body.expenses);
    // una fecha sin movimientos da 0
    const empty = await agent.get("/api/cash/summary?fecha=2000-01-01").expect(200);
    expect(empty.body).toEqual({ income: 0, expenses: 0, balance: 0 });
  });

  it("edita un gasto y la caja refleja el cambio", async () => {
    const created = (await agent.post("/api/expenses").send({ concept: "Descartables", category: "Insumos", amount: 2000, date: "2026-12-02" }).expect(201)).body;
    await agent.put(`/api/expenses/${created.id}`).send({ concept: "Descartables", category: "Insumos", amount: 3500, date: "2026-12-02" }).expect(200);
    const res = await agent.get("/api/cash/summary?fecha=2026-12-02").expect(200);
    expect(res.body.expenses).toBe(3500);
  });

  it("DELETE es lógico: el gasto deja de contar pero sigue listado inactivo", async () => {
    const created = (await agent.post("/api/expenses").send({ concept: "Cera", category: "Insumos", amount: 1500, date: "2026-12-03" }).expect(201)).body;
    await agent.delete(`/api/expenses/${created.id}`).expect(200);
    const list = (await agent.get("/api/expenses").expect(200)).body;
    const gone = list.find((x: { id: string }) => x.id === created.id);
    expect(gone.active).toBe(false);
    const caja = await agent.get("/api/cash/summary?fecha=2026-12-03").expect(200);
    expect(caja.body.expenses).toBe(0); // no cuenta
  });

  it("resumen de caja filtra por período desde/hasta", async () => {
    const res = await agent.get("/api/cash/summary?desde=2026-12-01&hasta=2026-12-01").expect(200);
    expect(res.body.expenses).toBeGreaterThanOrEqual(5000);
    const none = await agent.get("/api/cash/summary?desde=2000-01-01&hasta=2000-01-02").expect(200);
    expect(none.body).toEqual({ income: 0, expenses: 0, balance: 0 });
  });
});
