import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { Appointment, Client, Employee, Expense, Service } from "@belleza-clara/shared";

/** Datos tal como los guarda `seed.json`: fechas en offsets de días contra "ahora". */
interface SeedService { id: string; name: string; price: number; category: Service["category"]; active: boolean }
interface SeedEmployee { id: string; name: string; specialty?: string; active: boolean }
interface SeedClient { id: string; name: string; phone: string }
interface SeedExpense { id: string; concept: string; category: string; amount: number; dayOffset: number }
interface SeedAppointment {
  id: string; clientId: string; clientName: string; clientPhone: string; serviceId: string; employeeId: string;
  dayOffset: number; hour: number; status: Appointment["status"]; precioCobrado: number; notes?: string;
}
interface SeedFile {
  services: SeedService[];
  employees: SeedEmployee[];
  clients: SeedClient[];
  appointments: SeedAppointment[];
  expenses: SeedExpense[];
}

export interface Store {
  listServices(): Service[];
  getService(id: string): Service | undefined;
  addService(input: Omit<Service, "id">): Service;
  updateService(id: string, input: Omit<Service, "id">): Service | undefined;
  listEmployees(): Employee[];
  getEmployee(id: string): Employee | undefined;
  addEmployee(input: { name: string; specialty?: string; active: boolean }): Employee;
  updateEmployee(id: string, input: { name: string; specialty?: string; active: boolean }): Employee | undefined;
  listClients(): Client[];
  getClient(id: string): Client | undefined;
  addClient(input: Omit<Client, "id">): Client;
  updateClient(id: string, input: Omit<Client, "id">): Client | undefined;
  upsertClient(input: Omit<Client, "id">): Client;
  listExpenses(): Expense[];
  getExpense(id: string): Expense | undefined;
  addExpense(input: Omit<Expense, "id">): Expense;
  updateExpense(id: string, input: Omit<Expense, "id">): Expense | undefined;
  listAppointments(): Appointment[];
  getAppointment(id: string): Appointment | undefined;
  addAppointment(input: Omit<Appointment, "id" | "status">): Appointment;
  updateAppointmentStatus(id: string, status: Appointment["status"]): Appointment | undefined;
}

const DATETIME_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

function expandDateTime(now: Date, dayOffset: number, hour: number): string {
  const d = new Date(now);
  d.setDate(d.getDate() + dayOffset);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(hour)}:00`;
}
function expandDate(now: Date, dayOffset: number): string {
  const d = new Date(now);
  d.setDate(d.getDate() + dayOffset);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function normPhone(phone: string): string {
  return phone.replace(/[\s-]/g, "");
}

export class JsonStore implements Store {
  private services: Service[] = [];
  private employees: Employee[] = [];
  private clients: Client[] = [];
  private expenses: Expense[] = [];
  private appointments: Appointment[] = [];

  constructor(
    private readonly filePath: string,
    private readonly seedPath: string,
  ) {
    if (!this.load()) this.bootstrap();
  }

  private load(): boolean {
    try {
      const raw = readFileSync(this.filePath, "utf8");
      const data = JSON.parse(raw) as {
        services: Service[]; employees: Employee[]; clients: Client[]; expenses: Expense[]; appointments: Appointment[];
      };
      if (![data.services, data.employees, data.clients, data.expenses, data.appointments].every(Array.isArray)) return false;
      this.services = data.services;
      this.employees = data.employees;
      this.clients = data.clients;
      this.expenses = data.expenses;
      this.appointments = data.appointments;
      return true;
    } catch {
      return false;
    }
  }

  private bootstrap(): void {
    const seed = JSON.parse(readFileSync(this.seedPath, "utf8")) as SeedFile;
    const now = new Date();
    this.services = seed.services.map((s) => ({ ...s }));
    this.employees = seed.employees.map((e) => ({ id: e.id, name: e.name, specialty: e.specialty, active: e.active }));
    this.clients = seed.clients.map((c) => ({ ...c }));
    this.expenses = seed.expenses.map((e) => ({ id: e.id, concept: e.concept, category: e.category, amount: e.amount, date: expandDate(now, e.dayOffset), active: true }));
    this.appointments = seed.appointments.map((a) => {
      const dateTime = expandDateTime(now, a.dayOffset, a.hour);
      if (!DATETIME_PATTERN.test(dateTime)) throw new Error(`dateTime generado inválido: ${dateTime}`);
      return {
        id: a.id,
        clientId: a.clientId,
        clientName: a.clientName,
        clientPhone: a.clientPhone,
        serviceId: a.serviceId,
        employeeId: a.employeeId,
        dateTime,
        status: a.status,
        precioCobrado: a.precioCobrado,
        notes: a.notes,
      };
    });
    this.persist();
  }

  private persist(): void {
    mkdirSync(dirname(this.filePath), { recursive: true });
    const tmp = join(dirname(this.filePath), `.db.${process.pid}.tmp`);
    writeFileSync(tmp, JSON.stringify({ services: this.services, employees: this.employees, clients: this.clients, expenses: this.expenses, appointments: this.appointments }, null, 2));
    renameSync(tmp, this.filePath);
  }

  listServices(): Service[] { return [...this.services]; }
  getService(id: string): Service | undefined { return this.services.find((s) => s.id === id); }
  addService(input: Omit<Service, "id">): Service {
    const service: Service = { id: `srv-${randomUUID().slice(0, 8)}`, ...input, active: input.active ?? true };
    this.services.push(service);
    this.persist();
    return service;
  }
  updateService(id: string, input: Omit<Service, "id">): Service | undefined {
    const index = this.services.findIndex((s) => s.id === id);
    if (index === -1) return undefined;
    const updated: Service = { id, ...input, active: input.active ?? true };
    this.services[index] = updated;
    this.persist();
    return updated;
  }

  listEmployees(): Employee[] { return [...this.employees]; }
  getEmployee(id: string): Employee | undefined { return this.employees.find((e) => e.id === id); }
  addEmployee(input: { name: string; specialty?: string; active: boolean }): Employee {
    const employee: Employee = { id: `emp-${randomUUID().slice(0, 8)}`, name: input.name, specialty: input.specialty, active: input.active };
    this.employees.push(employee);
    this.persist();
    return employee;
  }
  updateEmployee(id: string, input: { name: string; specialty?: string; active: boolean }): Employee | undefined {
    const index = this.employees.findIndex((e) => e.id === id);
    if (index === -1) return undefined;
    const updated: Employee = { id, name: input.name, specialty: input.specialty, active: input.active };
    this.employees[index] = updated;
    this.persist();
    return updated;
  }

  listClients(): Client[] { return [...this.clients]; }
  getClient(id: string): Client | undefined { return this.clients.find((c) => c.id === id); }
  addClient(input: Omit<Client, "id">): Client {
    const existing = this.clients.find((c) => normPhone(c.phone) === normPhone(input.phone));
    if (existing) {
      // si ya existe por teléfono, actualizamos nombre/teléfono (misma regla que upsert)
      existing.name = input.name;
      existing.phone = input.phone;
      this.persist();
      return existing;
    }
    const client: Client = { id: `cli-${randomUUID().slice(0, 8)}`, ...input };
    this.clients.push(client);
    this.persist();
    return client;
  }
  updateClient(id: string, input: Omit<Client, "id">): Client | undefined {
    const index = this.clients.findIndex((c) => c.id === id);
    if (index === -1) return undefined;
    const updated: Client = { id, ...input };
    this.clients[index] = updated;
    this.persist();
    return updated;
  }
  /** Crea o actualiza por teléfono normalizado (flujo "clienta a demanda"). */
  upsertClient(input: Omit<Client, "id">): Client {
    const existing = this.clients.find((c) => normPhone(c.phone) === normPhone(input.phone));
    if (existing) {
      existing.name = input.name;
      existing.phone = input.phone;
      this.persist();
      return existing;
    }
    const client: Client = { id: `cli-${randomUUID().slice(0, 8)}`, ...input };
    this.clients.push(client);
    this.persist();
    return client;
  }

  listExpenses(): Expense[] { return [...this.expenses]; }
  getExpense(id: string): Expense | undefined { return this.expenses.find((e) => e.id === id); }
  addExpense(input: Omit<Expense, "id">): Expense {
    const expense: Expense = { id: `exp-${randomUUID().slice(0, 8)}`, ...input, active: input.active ?? true };
    this.expenses.push(expense);
    this.persist();
    return expense;
  }
  updateExpense(id: string, input: Omit<Expense, "id">): Expense | undefined {
    const index = this.expenses.findIndex((e) => e.id === id);
    if (index === -1) return undefined;
    const updated: Expense = { id, ...input };
    this.expenses[index] = updated;
    this.persist();
    return updated;
  }

  listAppointments(): Appointment[] { return [...this.appointments]; }
  getAppointment(id: string): Appointment | undefined { return this.appointments.find((a) => a.id === id); }
  addAppointment(input: Omit<Appointment, "id" | "status">): Appointment {
    const appointment: Appointment = { id: `apt-${randomUUID().slice(0, 8)}`, status: "pending", ...input };
    this.appointments.push(appointment);
    this.persist();
    return appointment;
  }
  updateAppointmentStatus(id: string, status: Appointment["status"]): Appointment | undefined {
    const appointment = this.getAppointment(id);
    if (!appointment) return undefined;
    appointment.status = status;
    this.persist();
    return appointment;
  }
}
