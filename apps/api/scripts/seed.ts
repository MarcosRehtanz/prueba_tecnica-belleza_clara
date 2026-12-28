import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { fakerES as faker } from "@faker-js/faker";

/** Semilla fija: cada corrida del seeder produce exactamente el mismo seed.json. */
faker.seed(20261227);

interface SeedService { id: string; name: string; durationMin: number; price: number; category: "PELO" | "UNAS" | "FACIALES" | "DEPILACION" | "MAQUILLAJE" | "CORPORAL" }
interface SeedEmployee { id: string; name: string; specialty: string }
interface SeedAppointment {
  id: string; clientName: string; clientPhone: string; serviceId: string; employeeId: string;
  dayOffset: number; hour: number; status: "pending" | "completed" | "cancelled"; notes?: string;
}

const SERVICIOS: Omit<SeedService, "id">[] = [
  { name: "Corte de damas", durationMin: 40, price: 9000, category: "PELO" },
  { name: "Tinte global", durationMin: 120, price: 35000, category: "PELO" },
  { name: "Manicura clásica", durationMin: 45, price: 8000, category: "UNAS" },
  { name: "Uñas acrílicas", durationMin: 90, price: 24000, category: "UNAS" },
  { name: "Limpieza facial profunda", durationMin: 60, price: 18000, category: "FACIALES" },
  { name: "Depilación con cera (piernas)", durationMin: 30, price: 6500, category: "DEPILACION" },
  { name: "Maquillaje social", durationMin: 50, price: 15000, category: "MAQUILLAJE" },
  { name: "Masaje descontracturante", durationMin: 60, price: 14000, category: "CORPORAL" },
];

const EMPLEADAS: Omit<SeedEmployee, "specialty">[] = [
  { name: "Lucía Paredes" },
  { name: "Sofía Ríos" },
  { name: "Valentina Gómez" },
];
const ESPECIALIDADES = ["Uñas acrílicas", "Faciales", "Depilación", "Maquillaje"];

const services: SeedService[] = SERVICIOS.map((s, i) => ({ id: `srv-${i + 1}`, ...s }));
const employees: SeedEmployee[] = EMPLEADAS.map((e, i) => ({
  id: `emp-${i + 1}`,
  name: e.name,
  specialty: faker.helpers.arrayElement(ESPECIALIDADES),
}));

const FIRST_NAMES = ["María", "Carla", "Ana", "Julieta", "Florencia", "Daniela", "Camila", "Luciana", "Paola", "Rocío"];
const LAST_NAMES = ["González", "Fernández", "Duarte", "Ledesma", "Paredes", "Ríos", "Gómez", "Sosa", "Herrera", "Vidal"];

function phone(): string {
  const area = faker.number.int({ min: 11, max: 29 });
  const mid = String(faker.number.int({ min: 100, max: 999 }));
  const end = String(faker.number.int({ min: 1000, max: 9999 }));
  return `+54 ${area} ${mid}-${end}`;
}

// ~20 citas variadas: pasadas (completadas/canceladas) y futuras (pendientes).
// dayOffset relativo a hoy → la demo siempre muestra agenda viva.
const appointments: SeedAppointment[] = [];
for (let i = 0; i < 22; i++) {
  const esPasada = i < 10;
  const dayOffset = esPasada ? -(i + 1) : i - 9; // -10..-1 pasadas, +0..+11 futuras
  const estado: SeedAppointment["status"] = esPasada
    ? (i % 4 === 0 ? "cancelled" : "completed")
    : "pending";
  appointments.push({
    id: `apt-seed-${String(i + 1).padStart(2, "0")}`,
    clientName: `${faker.helpers.arrayElement(FIRST_NAMES)} ${faker.helpers.arrayElement(LAST_NAMES)}`,
    clientPhone: phone(),
    serviceId: faker.helpers.arrayElement(services).id,
    employeeId: faker.helpers.arrayElement(employees).id,
    dayOffset,
    hour: faker.number.int({ min: 9, max: 18 }),
    status: estado,
    notes: faker.datatype.boolean() ? faker.lorem.words({ min: 2, max: 6 }) : undefined,
  });
}

const outDir = join(dirname(fileURLToPath(import.meta.url)), "..", "data");
mkdirSync(outDir, { recursive: true });
const target = join(outDir, "seed.json");
writeFileSync(target, JSON.stringify({ services, employees, appointments }, null, 2));
console.log(`seed.json generado en ${target} (${services.length} servicios, ${employees.length} empleadas, ${appointments.length} citas)`);
