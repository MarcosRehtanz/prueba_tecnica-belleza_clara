import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { fakerES as faker } from "@faker-js/faker";

/** Semilla fija: cada corrida del seeder produce exactamente el mismo seed.json. */
faker.seed(20261227);

interface SeedService { id: string; name: string; price: number; category: "PELO" | "UNAS" | "FACIALES" | "DEPILACION" | "MAQUILLAJE" | "CORPORAL"; active: boolean }
interface SeedEmployee { id: string; name: string; specialty?: string; active: boolean }
interface SeedClient { id: string; name: string; phone: string }
interface SeedExpense { id: string; concept: string; category: string; amount: number; dayOffset: number }
interface SeedAppointment {
  id: string; clientId: string; clientName: string; clientPhone: string; serviceId: string; employeeId: string;
  dayOffset: number; hour: number; status: "pending" | "completed" | "cancelled"; precioCobrado: number; notes?: string;
}

const SERVICIOS: Omit<SeedService, "id">[] = [
  { name: "Corte de damas", price: 9000, category: "PELO", active: true },
  { name: "Tinte global", price: 35000, category: "PELO", active: true },
  { name: "Manicura clásica", price: 8000, category: "UNAS", active: true },
  { name: "Uñas acrílicas", price: 24000, category: "UNAS", active: true },
  { name: "Limpieza facial profunda", price: 18000, category: "FACIALES", active: true },
  { name: "Depilación con cera (piernas)", price: 6500, category: "DEPILACION", active: true },
  { name: "Maquillaje social", price: 15000, category: "MAQUILLAJE", active: true },
  { name: "Masaje descontracturante", price: 14000, category: "CORPORAL", active: false },
];

const EMPLEADAS: Omit<SeedEmployee, "id">[] = [
  { name: "Lucía Paredes", specialty: "Uñas acrílicas", active: true },
  { name: "Sofía Ríos", specialty: "Maquillaje y faciales", active: true },
  { name: "Valentina Gómez", specialty: "Depilación y cabello", active: true },
];

const services: SeedService[] = SERVICIOS.map((s, i) => ({ id: `srv-${i + 1}`, ...s }));
const employees: SeedEmployee[] = EMPLEADAS.map((e, i) => ({ id: `emp-${i + 1}`, ...e }));

const FIRST_NAMES = ["María", "Carla", "Ana", "Julieta", "Florencia", "Daniela", "Camila", "Luciana", "Paola", "Rocío"];
const LAST_NAMES = ["González", "Fernández", "Duarte", "Ledesma", "Paredes", "Ríos", "Gómez", "Sosa", "Herrera", "Vidal"];

function phone(): string {
  const area = faker.number.int({ min: 11, max: 29 });
  const mid = String(faker.number.int({ min: 100, max: 999 }));
  const end = String(faker.number.int({ min: 1000, max: 9999 }));
  return `+54 ${area} ${mid}-${end}`;
}

const clients: SeedClient[] = Array.from({ length: 10 }, (_, i) => ({
  id: `cli-${i + 1}`,
  name: `${faker.helpers.arrayElement(FIRST_NAMES)} ${faker.helpers.arrayElement(LAST_NAMES)}`,
  phone: phone(),
}));

// ~20 citas variadas: pasadas (completadas/canceladas) y futuras (pendientes).
const appointments: SeedAppointment[] = [];
for (let i = 0; i < 22; i++) {
  const esPasada = i < 10;
  const dayOffset = esPasada ? -(i + 1) : i - 9; // -10..-1 pasadas, +0..+11 futuras
  const estado: SeedAppointment["status"] = esPasada ? (i % 4 === 0 ? "cancelled" : "completed") : "pending";
  const client = faker.helpers.arrayElement(clients);
  const service = faker.helpers.arrayElement(services.filter((s) => s.active));
  appointments.push({
    id: `apt-seed-${String(i + 1).padStart(2, "0")}`,
    clientId: client.id,
    clientName: client.name,
    clientPhone: client.phone,
    serviceId: service.id,
    employeeId: faker.helpers.arrayElement(employees.filter((e) => e.active)).id,
    dayOffset,
    hour: faker.number.int({ min: 9, max: 18 }),
    status: estado,
    precioCobrado: service.price,
    notes: faker.datatype.boolean() ? faker.lorem.words({ min: 2, max: 6 }) : undefined,
  });
}

const expenses: SeedExpense[] = [
  { id: "exp-1", concept: "Esmaltes y top coat", category: "Insumos uñas", amount: 18500, dayOffset: -8 },
  { id: "exp-2", concept: "Crema facial hidratante", category: "Insumos faciales", amount: 12300, dayOffset: -5 },
  { id: "exp-3", concept: "Cera depilatoria", category: "Insumos depilación", amount: 7600, dayOffset: -2 },
  { id: "exp-4", concept: "Limpieza del local", category: "Servicios", amount: 9000, dayOffset: -1 },
  { id: "exp-5", concept: "Algodón y descartables", category: "Insumos generales", amount: 4200, dayOffset: 0 },
];

const outDir = join(dirname(fileURLToPath(import.meta.url)), "..", "data");
mkdirSync(outDir, { recursive: true });
const target = join(outDir, "seed.json");
writeFileSync(target, JSON.stringify({ services, employees, clients, appointments, expenses }, null, 2));
console.log(`seed.json generado en ${target} (${services.length} servicios, ${employees.length} empleadas, ${clients.length} clientas, ${appointments.length} citas, ${expenses.length} gastos)`);
