import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { fakerES as faker } from "@faker-js/faker";
import {
  appointmentSchema,
  createBalanceCheckSchema,
  createClientSchema,
  createCommissionPaymentSchema,
  createEmployeeSchema,
  createExpenseSchema,
  createServiceSchema,
} from "@belleza-clara/shared";

/** Semilla fija: cada corrida del seeder produce exactamente el mismo seed.json. */
faker.seed(20261227);

interface SeedService { id: string; name: string; price: number; category: "PELO" | "UNAS" | "FACIALES" | "DEPILACION" | "MAQUILLAJE" | "CORPORAL"; active: boolean }
interface SeedEmployee { id: string; name: string; specialty?: string; commissionPct: number; active: boolean }
interface SeedClient { id: string; name: string; phone: string }
interface SeedExpense {
  id: string; concept: string; category: string; amount: number; dayOffset: number;
  /** Rubro (mismas categorías que los servicios) y empleada: opcionales. */
  serviceCategory?: SeedService["category"]; employeeId?: string;
  kind: "fixed" | "variable"; paymentMethod: "cash" | "transfer";
}
interface SeedCommissionPayment { id: string; employeeId: string; amount: number; dayOffset: number; paymentMethod: "cash" | "transfer"; notes?: string }
interface SeedBalanceCheck { id: string; account: "cash" | "transfer"; counted: number; dayOffset: number; notes?: string }
interface SeedAppointment {
  id: string; clientId: string; clientName: string; clientPhone: string; serviceId: string; employeeId: string;
  dayOffset: number; hour: number; status: "pending" | "completed" | "cancelled"; precioCobrado: number; listPrice: number;
  paymentMethod?: "cash" | "transfer"; notes?: string;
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
  { name: "Lucía Paredes", specialty: "Uñas acrílicas", commissionPct: 40, active: true },
  { name: "Sofía Ríos", specialty: "Maquillaje y faciales", commissionPct: 45, active: true },
  { name: "Valentina Gómez", specialty: "Depilación y cabello", commissionPct: 50, active: true },
];

const services: SeedService[] = SERVICIOS.map((s, i) => ({ id: `srv-${i + 1}`, ...s }));
const employees: SeedEmployee[] = EMPLEADAS.map((e, i) => ({ id: `emp-${i + 1}`, ...e }));

const FIRST_NAMES = ["María", "Carla", "Ana", "Julieta", "Florencia", "Daniela", "Camila", "Luciana", "Paola", "Rocío"];
const LAST_NAMES = ["González", "Fernández", "Duarte", "Ledesma", "Paredes", "Ríos", "Gómez", "Sosa", "Herrera", "Vidal"];

/** Teléfonos ya usados (normalizados): la base exige teléfono único por clienta. */
const usedPhones = new Set<string>();

function phone(): string {
  for (;;) {
    const area = faker.number.int({ min: 11, max: 29 });
    const mid = String(faker.number.int({ min: 100, max: 999 }));
    const end = String(faker.number.int({ min: 1000, max: 9999 }));
    const candidate = `+54 ${area} ${mid}-${end}`;
    const normalized = candidate.replace(/[\s-]/g, "");
    if (!usedPhones.has(normalized)) {
      usedPhones.add(normalized);
      return candidate;
    }
  }
}

const clients: SeedClient[] = Array.from({ length: 10 }, (_, i) => ({
  id: `cli-${i + 1}`,
  name: `${faker.helpers.arrayElement(FIRST_NAMES)} ${faker.helpers.arrayElement(LAST_NAMES)}`,
  phone: phone(),
}));

// ~120 citas en ~58 días: el mes anterior tiene historia para comparar.
// Pasadas: completadas (70 % efectivo, 30 % transferencia; alguna con descuento)
// o canceladas; ayer queda una sin cerrar; las futuras están pendientes.
const appointments: SeedAppointment[] = [];
const PAST_DAYS = 45;
const FUTURE_DAYS = 12;
let n = 0;
for (let dayOffset = -PAST_DAYS; dayOffset <= FUTURE_DAYS; dayOffset++) {
  if (dayOffset !== 0 && faker.number.int({ min: 0, max: 9 }) < 1) continue; // algún día sin turnos
  const perDay = dayOffset < 0 ? faker.number.int({ min: 1, max: 4 }) : dayOffset <= 7 ? faker.number.int({ min: 1, max: 3 }) : 1;
  const hours = faker.helpers.arrayElements([9, 10, 11, 12, 14, 15, 16, 17, 18], perDay).sort((a, b) => a - b);
  for (const hour of hours) {
    n++;
    const client = faker.helpers.arrayElement(clients);
    const service = faker.helpers.arrayElement(services.filter((sv) => sv.active));
    let status: SeedAppointment["status"] = "pending";
    if (dayOffset < 0) status = n % 7 === 0 ? "cancelled" : "completed";
    if (dayOffset === -1 && hour === hours[hours.length - 1]) status = "pending"; // sin cerrar
    const discounted = status === "completed" && n % 6 === 0;
    appointments.push({
      id: `apt-seed-${String(n).padStart(2, "0")}`,
      clientId: client.id,
      clientName: client.name,
      clientPhone: client.phone,
      serviceId: service.id,
      employeeId: faker.helpers.arrayElement(employees.filter((e) => e.active)).id,
      dayOffset,
      hour,
      status,
      listPrice: service.price,
      precioCobrado: discounted ? Math.round(service.price * 0.9) : service.price,
      paymentMethod: status === "completed" ? (faker.number.int({ min: 1, max: 10 }) <= 7 ? "cash" : "transfer") : undefined,
      notes: faker.datatype.boolean() ? faker.lorem.words({ min: 2, max: 6 }) : undefined,
    });
  }
}

const expenses: SeedExpense[] = [
  // variables (insumos), por rubro y empleada
  { id: "exp-1", concept: "Esmaltes y top coat", category: "Insumos uñas", amount: 18500, dayOffset: -38, serviceCategory: "UNAS", employeeId: "emp-1", kind: "variable", paymentMethod: "cash" },
  { id: "exp-2", concept: "Crema facial hidratante", category: "Insumos faciales", amount: 12300, dayOffset: -26, serviceCategory: "FACIALES", employeeId: "emp-2", kind: "variable", paymentMethod: "transfer" },
  { id: "exp-3", concept: "Cera depilatoria", category: "Insumos depilación", amount: 7600, dayOffset: -12, serviceCategory: "DEPILACION", employeeId: "emp-3", kind: "variable", paymentMethod: "cash" },
  { id: "exp-4", concept: "Tintura y oxidante", category: "Insumos cabello", amount: 15800, dayOffset: -8, serviceCategory: "PELO", employeeId: "emp-3", kind: "variable", paymentMethod: "cash" },
  { id: "exp-5", concept: "Limpieza del local", category: "Servicios", amount: 9000, dayOffset: -1, kind: "variable", paymentMethod: "cash" },
  { id: "exp-6", concept: "Algodón y descartables", category: "Insumos generales", amount: 4200, dayOffset: 0, kind: "variable", paymentMethod: "cash" },
  // fijos del mes anterior (se pueden repetir con "Repetir gastos fijos")
  { id: "exp-7", concept: "Alquiler del local", category: "Local", amount: 180000, dayOffset: -30, kind: "fixed", paymentMethod: "transfer" },
  { id: "exp-8", concept: "Luz", category: "Servicios", amount: 32000, dayOffset: -29, kind: "fixed", paymentMethod: "transfer" },
  { id: "exp-9", concept: "Internet", category: "Servicios", amount: 18000, dayOffset: -28, kind: "fixed", paymentMethod: "transfer" },
  // este mes ya se pagó Internet (al repetir los fijos no se duplica)
  { id: "exp-10", concept: "Internet", category: "Servicios", amount: 19500, dayOffset: -2, kind: "fixed", paymentMethod: "transfer" },
];

/** Comisión de una cita como la calcula la base: redondeo por cita al centavo. */
const commissionOf = (a: SeedAppointment) => Math.round(a.precioCobrado * 100 * (employees.find((e) => e.id === a.employeeId)?.commissionPct ?? 0) / 100) / 100;

// Quincena: a cada empleada se le pagó lo generado hasta hace 16 días (redondeado
// a miles hacia abajo). Lo posterior queda como saldo a pagar.
const commissionPayments: SeedCommissionPayment[] = employees.map((e, i) => {
  const earned = appointments
    .filter((a) => a.employeeId === e.id && a.status === "completed" && a.dayOffset <= -16)
    .reduce((t, a) => t + commissionOf(a), 0);
  return { id: `com-${i + 1}`, employeeId: e.id, amount: Math.max(1000, Math.floor(earned / 1000) * 1000), dayOffset: -15, paymentMethod: i === 0 ? "cash" : "transfer", notes: "Primera quincena" };
});

// Saldo inicial: primer arqueo antes de cualquier movimiento.
const balanceChecks: SeedBalanceCheck[] = [
  { id: "arq-1", account: "cash", counted: 30000, dayOffset: -PAST_DAYS - 1, notes: "Saldo inicial del cajón" },
  { id: "arq-2", account: "transfer", counted: 400000, dayOffset: -PAST_DAYS - 1, notes: "Saldo inicial de la cuenta" },
];

/**
 * Antes de escribir: cada registro debe pasar los MISMOS esquemas que valida la
 * API, y las citas deben ser coherentes con su clienta. Si algo falla, el
 * seeder aborta acá en vez de generar un seed que la base rechace al arrancar.
 */
function validateSeed(): void {
  const problems: string[] = [];
  const check = (label: string, schema: { safeParse: (v: unknown) => { success: boolean; error?: { issues: { message: string }[] } } }, rows: object[]) => {
    rows.forEach((row, i) => {
      const parsed = schema.safeParse(row);
      if (!parsed.success) problems.push(`${label}[${i}]: ${parsed.error?.issues.map((x) => x.message).join("; ")}`);
    });
  };
  check("servicio", createServiceSchema, services);
  check("empleada", createEmployeeSchema, employees);
  check("clienta", createClientSchema, clients);
  check("gasto", createExpenseSchema, expenses.map(({ dayOffset: _d, ...e }) => ({ ...e, date: "2026-01-01" })));
  check("cita", appointmentSchema, appointments.map(({ dayOffset: _d, hour, ...a }) => ({ ...a, dateTime: `2026-01-01T${String(hour).padStart(2, "0")}:00` })));
  check("pago de comisión", createCommissionPaymentSchema, commissionPayments.map(({ dayOffset: _d, ...p }) => ({ ...p, date: "2026-01-01" })));
  check("arqueo", createBalanceCheckSchema, balanceChecks.map(({ dayOffset: _d, id: _i, ...c }) => c));
  for (const a of appointments) {
    const client = clients.find((c) => c.id === a.clientId);
    if (!client || client.name !== a.clientName || client.phone !== a.clientPhone) problems.push(`${a.id}: no coincide con su clienta`);
    if (!services.some((sv) => sv.id === a.serviceId)) problems.push(`${a.id}: servicio inexistente`);
    if (!employees.some((e) => e.id === a.employeeId)) problems.push(`${a.id}: empleada inexistente`);
    if (a.hour < 9 || a.hour > 19) problems.push(`${a.id}: fuera del horario 9–20`);
    if ((a.status === "completed") !== (a.paymentMethod !== undefined)) problems.push(`${a.id}: medio de pago solo en completadas`);
  }
  for (const e of expenses) {
    if (e.employeeId && !employees.some((em) => em.id === e.employeeId)) problems.push(`${e.id}: empleada inexistente`);
  }
  if (problems.length) {
    console.error(`seed inválido:\n- ${problems.join("\n- ")}`);
    process.exit(1);
  }
}
validateSeed();

const outDir = join(dirname(fileURLToPath(import.meta.url)), "..", "data");
mkdirSync(outDir, { recursive: true });
const target = join(outDir, "seed.json");
writeFileSync(target, JSON.stringify({ services, employees, clients, appointments, expenses, commissionPayments, balanceChecks }, null, 2));
console.log(`seed.json generado en ${target} (${services.length} servicios, ${employees.length} empleadas, ${clients.length} clientas, ${appointments.length} citas, ${expenses.length} gastos, ${commissionPayments.length} pagos de comisión)`);
