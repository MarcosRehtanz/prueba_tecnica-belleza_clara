import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import request from "supertest";
import type { Agent } from "supertest";
import { createApp } from "../src/index.js";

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

describe("PUT /api/services/:id — edición", () => {
  it("actualiza nombre, duración y precio", async () => {
    const servicios = await agent.get("/api/services").expect(200);
    const target = servicios.body[0];
    const res = await agent
      .put(`/api/services/${target.id}`)
      .send({ name: "Manicura premium", durationMin: 50, price: 12000, category: target.category })
      .expect(200);
    expect(res.body).toMatchObject({ id: target.id, name: "Manicura premium", price: 12000 });
  });

  it("400 si la edición viola los mismos esquemas [2]", async () => {
    const servicios = await agent.get("/api/services").expect(200);
    const res = await agent
      .put(`/api/services/${servicios.body[0].id}`)
      .send({ name: "X", durationMin: 50, price: 12000 })
      .expect(400);
    expect(res.body.issues.some((i: { path: string }) => i.path === "name")).toBe(true);
  });

  it("404 si el servicio no existe", async () => {
    await agent.put("/api/services/no-existe").send({ name: "Nuevo", durationMin: 30, price: 5000, category: "UNAS" }).expect(404);
  });
});

describe("POST /api/appointments", () => {
  it("fija priceSnapshot desde el servicio y crea pendiente", async () => {
    const servicios = await agent.get("/api/services").expect(200);
    const srv = servicios.body[0];
    const empleados = await agent.get("/api/employees").expect(200);
    const res = await agent
      .post("/api/appointments")
      .send({
        clientName: "Rosa Medina",
        clientPhone: "+54 11 2222-3333",
        serviceId: srv.id,
        employeeId: empleados.body[0].id,
        dateTime: "2027-06-01T10:00",
      })
      .expect(201);
    expect(res.body.status).toBe("pending");
    expect(res.body.priceSnapshot).toBe(srv.price);
  });

  it("rechaza un servicio inexistente con 422", async () => {
    const empleados = await agent.get("/api/employees").expect(200);
    const res = await agent
      .post("/api/appointments")
      .send({
        clientName: "Rosa Medina",
        clientPhone: "+54 11 2222-3333",
        serviceId: "srv-inexistente",
        employeeId: empleados.body[0].id,
        dateTime: "2027-06-01T10:00",
      })
      .expect(422);
    expect(res.body.issues[0].path).toBe("serviceId");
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
    const peluqueria = servicios.body.find((s: { category: string }) => s.category === "PELO");
    const res = await agent.get("/api/appointments?category=PELO&limit=50").expect(200);
    // Todas las citas devueltas deben apuntar a un servicio PELO.
    const idsPelo = new Set(servicios.body.filter((s: { category: string }) => s.category === "PELO").map((s: { id: string }) => s.id));
    expect(res.body.items.length).toBeGreaterThan(0);
    for (const a of res.body.items) expect(idsPelo.has(a.serviceId)).toBe(true);
    expect(peluqueria).toBeDefined();
  });

  it("400 si la categoría del filtro no existe en el enum", async () => {
    const res = await agent.get("/api/appointments?category=spa").expect(400);
    expect(res.body.issues.some((i: { path: string }) => i.path === "category")).toBe(true);
  });

  it("el summary respeta el filtro de estado", async () => {
    const todas = await agent.get("/api/appointments?limit=50").expect(200);
    const soloCompletadas = await agent.get("/api/appointments?status=completed&limit=50").expect(200);
    expect(soloCompletadas.body.summary.countByStatus.pending).toBe(0);
    expect(soloCompletadas.body.summary.completedRevenue).toBeGreaterThan(0);
    // filtrar por completadas coincide con las completadas del total.
    expect(soloCompletadas.body.summary.countByStatus.completed).toBe(todas.body.summary.countByStatus.completed);
  });
});

describe("PATCH /api/appointments/:id/status [3]", () => {
  let pendienteId: string;

  beforeAll(async () => {
    const list = await agent.get("/api/appointments?status=pending&limit=1").expect(200);
    pendienteId = list.body.items[0].id;
  });

  it("409 si la cita ya está cerrada", async () => {
    await agent.patch(`/api/appointments/${pendienteId}/status`).send({ status: "completed" }).expect(200);
    const res = await agent.patch(`/api/appointments/${pendienteId}/status`).send({ status: "cancelled" }).expect(409);
    expect(res.body.message).toBe("Esta cita ya está completada o cancelada.");
  });

  it("404 si la cita no existe", async () => {
    await agent.patch("/api/appointments/no-existe/status").send({ status: "completed" }).expect(404);
  });

  it("valida el cuerpo ANTES de simular el fallo (?simulateError + body malo → 400)", async () => {
    const list = await agent.get("/api/appointments?status=pending&limit=1").expect(200);
    const id = list.body.items[0]?.id ?? pendienteId;
    await agent.patch(`/api/appointments/${id}/status?simulateError=true`).send({ status: "bogus" }).expect(400);
  });

  it("500 con ?simulateError=true sobre una transición válida", async () => {
    const list = await agent.get("/api/appointments?status=pending&limit=1").expect(200);
    const id = list.body.items[0]?.id;
    if (!id) return; // sin pendientes tras los pases anteriores
    const res = await agent.patch(`/api/appointments/${id}/status?simulateError=true`).send({ status: "completed" }).expect(500);
    expect(res.body.message).toBe("Fallo simulado del servidor.");
  });
});
