import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { Appointment, Employee, Service } from "@belleza-clara/shared";

/** Datos tal como los guarda `seed.json`: las fechas van en offsets de días/horas
 *  contra "ahora" para que la demo siempre esté viva sin perder determinismo. */
interface SeedService {
  id: string;
  name: string;
  durationMin: number;
  price: number;
  category: Service["category"];
}
interface SeedEmployee {
  id: string;
  name: string;
  specialty: string;
}
interface SeedAppointment {
  id: string;
  clientName: string;
  clientPhone: string;
  serviceId: string;
  employeeId: string;
  /** Días (relativos a hoy) + hora local; `null` no se usa aquí. */
  dayOffset: number;
  hour: number;
  status: Appointment["status"];
  notes?: string;
}
interface SeedFile {
  services: SeedService[];
  employees: SeedEmployee[];
  appointments: SeedAppointment[];
}

/** Persistencia en memoria con volcado a JSON en disco (escritura atómica). */
export interface Store {
  listServices(): Service[];
  getService(id: string): Service | undefined;
  addService(input: Omit<Service, "id">): Service;
  updateService(id: string, input: Omit<Service, "id">): Service | undefined;
  listEmployees(): Employee[];
  getEmployee(id: string): Employee | undefined;
  addEmployee(input: Omit<Employee, "id">): Employee;
  updateEmployee(id: string, input: Omit<Employee, "id">): Employee | undefined;
  listAppointments(): Appointment[];
  getAppointment(id: string): Appointment | undefined;
  addAppointment(
    input: Omit<Appointment, "id" | "status" | "priceSnapshot"> & {
      priceSnapshot: number;
    },
  ): Appointment;
  updateAppointmentStatus(id: string, status: Appointment["status"]): Appointment | undefined;
}

const DATETIME_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

/** `AAAA-MM-DDTHH:mm` local desplazado `dayOffset` días desde hoy. */
function expandDateTime(now: Date, dayOffset: number, hour: number): string {
  const d = new Date(now);
  d.setDate(d.getDate() + dayOffset);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(hour)}:00`;
}

export class JsonStore implements Store {
  private services: Service[] = [];
  private employees: Employee[] = [];
  private appointments: Appointment[] = [];

  constructor(
    private readonly filePath: string,
    private readonly seedPath: string,
  ) {
    if (!this.load()) this.bootstrap();
  }

  /** Lee `db.json`; devuelve false si no existe o está corrupto (para re-sembrar). */
  private load(): boolean {
    try {
      const raw = readFileSync(this.filePath, "utf8");
      const data = JSON.parse(raw) as {
        services: Service[];
        employees: Employee[];
        appointments: Appointment[];
      };
      if (!Array.isArray(data.services) || !Array.isArray(data.appointments) || !Array.isArray(data.employees)) return false;
      this.services = data.services;
      this.employees = data.employees;
      this.appointments = data.appointments;
      return true;
    } catch {
      return false;
    }
  }

  /** Crea el estado inicial materializando el seed contra la fecha actual. */
  private bootstrap(): void {
    const seed = JSON.parse(readFileSync(this.seedPath, "utf8")) as SeedFile;
    const now = new Date();
    this.services = seed.services.map((s) => ({ ...s }));
    this.employees = seed.employees.map((e) => ({ ...e }));
    this.appointments = seed.appointments.map((a) => {
      const dateTime = expandDateTime(now, a.dayOffset, a.hour);
      if (!DATETIME_PATTERN.test(dateTime)) throw new Error(`dateTime generado inválido: ${dateTime}`);
      const service = this.services.find((s) => s.id === a.serviceId);
      if (!service) throw new Error(`El seed referencia un servicio inexistente: ${a.serviceId}`);
      return {
        id: a.id,
        clientName: a.clientName,
        clientPhone: a.clientPhone,
        serviceId: a.serviceId,
        employeeId: a.employeeId,
        dateTime,
        status: a.status,
        priceSnapshot: service.price,
        notes: a.notes,
      };
    });
    this.persist();
  }

  /** Escritura atómica: escribe un temporal y lo mueve por encima del destino. */
  private persist(): void {
    mkdirSync(dirname(this.filePath), { recursive: true });
    const tmp = join(dirname(this.filePath), `.db.${process.pid}.tmp`);
    writeFileSync(tmp, JSON.stringify({ services: this.services, employees: this.employees, appointments: this.appointments }, null, 2));
    renameSync(tmp, this.filePath);
  }

  listServices(): Service[] {
    return [...this.services];
  }
  getService(id: string): Service | undefined {
    return this.services.find((s) => s.id === id);
  }
  addService(input: Omit<Service, "id">): Service {
    const service: Service = { id: `srv-${randomUUID().slice(0, 8)}`, ...input };
    this.services.push(service);
    this.persist();
    return service;
  }

  updateService(id: string, input: Omit<Service, "id">): Service | undefined {
    const index = this.services.findIndex((s) => s.id === id);
    if (index === -1) return undefined;
    const updated: Service = { id, ...input };
    this.services[index] = updated;
    this.persist();
    return updated;
  }

  listEmployees(): Employee[] {
    return [...this.employees];
  }
  getEmployee(id: string): Employee | undefined {
    return this.employees.find((e) => e.id === id);
  }
  addEmployee(input: Omit<Employee, "id">): Employee {
    const employee: Employee = { id: `emp-${randomUUID().slice(0, 8)}`, ...input };
    this.employees.push(employee);
    this.persist();
    return employee;
  }

  updateEmployee(id: string, input: Omit<Employee, "id">): Employee | undefined {
    const index = this.employees.findIndex((e) => e.id === id);
    if (index === -1) return undefined;
    const updated: Employee = { id, ...input };
    this.employees[index] = updated;
    this.persist();
    return updated;
  }

  listAppointments(): Appointment[] {
    return [...this.appointments];
  }
  getAppointment(id: string): Appointment | undefined {
    return this.appointments.find((a) => a.id === id);
  }
  addAppointment(
    input: Omit<Appointment, "id" | "status" | "priceSnapshot"> & { priceSnapshot: number },
  ): Appointment {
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
