import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { fakerES as faker } from "@faker-js/faker";
import {
  OVERLAP_WINDOW_MIN,
  appointmentSchema,
  createBalanceCheckSchema,
  createCashTransferSchema,
  createClientSchema,
  createCommissionPaymentSchema,
  createEmployeeSchema,
  createExpenseSchema,
  createServiceSchema,
} from "@belleza-clara/shared";

/**
 * Demo de Belleza Clara: ~2 meses de historia, hoy y 3 semanas por delante.
 *
 * Todas las fechas son `dayOffset` contra HOY (la API las expande al cargar),
 * así la demo siempre está viva. La semilla es fija: cada corrida produce
 * exactamente el mismo `seed.json`.
 *
 * Además de citas, gastos y comisiones, simula día por día la plata de Caja
 * (efectivo) y Cuenta (transferencias) para decidir retiros de la dueña y
 * depósitos en el banco, y verifica que ningún saldo quede negativo.
 */
faker.seed(20261229);

type Rubro = "PELO" | "UNAS" | "FACIALES" | "DEPILACION" | "MAQUILLAJE" | "CORPORAL";
type Method = "cash" | "transfer";

interface SeedService { id: string; name: string; price: number; category: Rubro; active: boolean }
interface SeedEmployee { id: string; name: string; specialty?: string; commissionPct: number; active: boolean }
interface SeedClient { id: string; name: string; phone: string }
interface SeedAppointment {
  id: string; clientId: string; clientName: string; clientPhone: string; serviceId: string; employeeId: string;
  dayOffset: number; hour: number; minute?: number; status: "pending" | "completed" | "cancelled";
  precioCobrado: number; listPrice: number; paymentMethod?: Method; notes?: string;
}
interface SeedExpense {
  id: string; concept: string; category: string; amount: number; dayOffset: number;
  serviceCategory?: Rubro; employeeId?: string; kind: "fixed" | "variable"; paymentMethod: Method;
}
interface SeedCommissionPayment { id: string; employeeId: string; amount: number; dayOffset: number; paymentMethod: Method; notes?: string }
interface SeedBalanceCheck { id: string; account: Method; counted?: number; difference?: number; dayOffset: number; notes?: string }
interface SeedCashTransfer { id: string; kind: "withdrawal" | "transfer"; from: Method; to?: Method; amount: number; dayOffset: number; notes?: string }

/** Historia y agenda: de PAST días atrás a FUTURE días adelante. */
const PAST = 60;
const FUTURE = 21;
const HOURS = [9, 10, 11, 12, 14, 15, 16, 17, 18];

// ------------------------------------------------------------- catálogo

const services: SeedService[] = ([
  { name: "Corte de damas", price: 9000, category: "PELO", active: true },
  { name: "Tinte global", price: 35000, category: "PELO", active: true },
  { name: "Manicura clásica", price: 8000, category: "UNAS", active: true },
  { name: "Uñas acrílicas", price: 24000, category: "UNAS", active: true },
  { name: "Limpieza facial profunda", price: 18000, category: "FACIALES", active: true },
  { name: "Depilación con cera (piernas)", price: 6500, category: "DEPILACION", active: true },
  { name: "Maquillaje social", price: 15000, category: "MAQUILLAJE", active: true },
  // se dejó de ofrecer cuando se fue Martina: queda en el historial
  { name: "Masaje descontracturante", price: 14000, category: "CORPORAL", active: false },
] satisfies Array<Omit<SeedService, "id">>).map((s, i) => ({ id: `srv-${i + 1}`, ...s }));

const employees: SeedEmployee[] = [
  { name: "Lucía Paredes", specialty: "Uñas acrílicas", commissionPct: 40, active: true },
  { name: "Sofía Ríos", specialty: "Maquillaje y faciales", commissionPct: 45, active: true },
  { name: "Valentina Gómez", specialty: "Depilación y cabello", commissionPct: 50, active: true },
  // trabajó hasta hace ~5 semanas: su historial y su liquidación siguen visibles
  { name: "Martina Sosa", specialty: "Masajes", commissionPct: 40, active: false },
].map((e, i) => ({ id: `emp-${i + 1}`, ...e }));

/** Qué hace cada una (con alguna excepción, para que no sea perfecto). */
const SKILLS: Record<string, string[]> = {
  "emp-1": ["srv-3", "srv-4"],
  "emp-2": ["srv-5", "srv-7"],
  "emp-3": ["srv-1", "srv-2", "srv-6"],
  "emp-4": ["srv-8", "srv-5"],
};
/** Último día que trabajó Martina. */
const MARTINA_UNTIL = -35;

// -------------------------------------------------------------- clientas

const usedPhones = new Set<string>();
function phone(): string {
  for (;;) {
    const area = faker.helpers.arrayElement(["11", "11", "11", "221", "223", "341", "351"]);
    const local = area === "11" ? 8 : 7;
    const digits = String(faker.number.int({ min: 10 ** (local - 1), max: 10 ** local - 1 }));
    const candidate = `+54 ${area} ${digits.slice(0, local - 4)}-${digits.slice(local - 4)}`;
    const normalized = candidate.replace(/[\s-]/g, "");
    if (!usedPhones.has(normalized)) {
      usedPhones.add(normalized);
      return candidate;
    }
  }
}

/** Nombres y apellidos comunes en Argentina (faker en español los genera con doble apellido mexicano). */
const FIRST_NAMES = [
  "María", "Carla", "Ana", "Julieta", "Florencia", "Daniela", "Camila", "Luciana", "Paola", "Rocío", "Agustina", "Micaela",
  "Sol", "Martina", "Valeria", "Romina", "Lorena", "Natalia", "Gabriela", "Belén", "Milagros", "Antonella", "Josefina",
  "Victoria", "Lucía", "Pilar", "Celeste", "Melina", "Brenda", "Noelia", "Silvina", "Mariana", "Carolina", "Jimena",
];
const LAST_NAMES = [
  "González", "Rodríguez", "Fernández", "López", "Martínez", "García", "Pérez", "Romero", "Sosa", "Álvarez", "Torres",
  "Ruiz", "Ramírez", "Flores", "Acosta", "Benítez", "Medina", "Herrera", "Suárez", "Aguirre", "Giménez", "Gutiérrez",
  "Pereyra", "Rojas", "Molina", "Castro", "Ortiz", "Silva", "Núñez", "Luna", "Juárez", "Cabrera", "Ríos", "Ferreyra",
  "Godoy", "Morales", "Domínguez", "Moreno", "Peralta", "Vega", "Carrizo", "Quiroga", "Ledesma", "Duarte", "Vidal",
];
const usedNames = new Set<string>();
function clientName(): string {
  for (;;) {
    const name = `${faker.helpers.arrayElement(FIRST_NAMES)} ${faker.helpers.arrayElement(LAST_NAMES)}`;
    if (!usedNames.has(name)) {
      usedNames.add(name);
      return name;
    }
  }
}

const CLIENTS = 80;
const clients: SeedClient[] = Array.from({ length: CLIENTS }, (_, i) => ({ id: `cli-${i + 1}`, name: clientName(), phone: phone() }));
/**
 * Frecuencia realista: algunas vienen cada dos o tres semanas, muchas de vez
 * en cuando, y las últimas 3 se cargaron a mano y todavía no tienen citas.
 */
const clientPool = clients.slice(0, CLIENTS - 3).map((value, i) => ({ value, weight: 1 / Math.pow(i + 1, 0.4) }));

const NOTES = [
  "Alérgica al látex",
  "Prefiere turnos a la mañana",
  "Trae su propio esmalte",
  "Primera vez en el estudio",
  "Pidió diseño francés",
  "Piel sensible: usar productos suaves",
  "Retoque de raíz",
  "Viene con su hija",
  "Pagó una seña por transferencia",
  "Quiere probar un color nuevo",
  "Avisar por WhatsApp el día anterior",
];

// ----------------------------------------------------------------- citas

const appointments: SeedAppointment[] = [];
let seq = 0;

function addAppointment(dayOffset: number, employeeId: string, hour: number, extra: Partial<SeedAppointment> = {}): SeedAppointment {
  const client = faker.helpers.weightedArrayElement(clientPool);
  const skills = SKILLS[employeeId] ?? [];
  const pool = faker.number.int({ min: 1, max: 10 }) <= 8 ? skills : services.filter((s) => s.active || employeeId === "emp-4").map((s) => s.id);
  const serviceId = faker.helpers.arrayElement(pool.filter((id) => employeeId === "emp-4" || services.find((s) => s.id === id)?.active));
  const service = services.find((s) => s.id === serviceId);
  if (!service) throw new Error(`servicio ${serviceId}`);
  seq++;
  const a: SeedAppointment = {
    id: `apt-seed-${String(seq).padStart(3, "0")}`,
    clientId: client.id, clientName: client.name, clientPhone: client.phone,
    serviceId, employeeId, dayOffset, hour, status: "pending",
    listPrice: service.price, precioCobrado: service.price,
    notes: faker.number.int({ min: 1, max: 10 }) <= 3 ? faker.helpers.arrayElement(NOTES) : undefined,
    ...extra,
  };
  appointments.push(a);
  return a;
}

for (let dayOffset = -PAST; dayOffset <= FUTURE; dayOffset++) {
  for (const employee of employees) {
    if (employee.id === "emp-4" && dayOffset > MARTINA_UNTIL) continue;
    // agenda: más llena en el pasado y la semana próxima, más vacía más adelante
    const count = dayOffset <= 0
      ? faker.helpers.weightedArrayElement([{ weight: 1, value: 0 }, { weight: 3, value: 1 }, { weight: 4, value: 2 }, { weight: 2, value: 3 }])
      : dayOffset <= 7
        ? faker.helpers.weightedArrayElement([{ weight: 2, value: 0 }, { weight: 4, value: 1 }, { weight: 3, value: 2 }])
        : faker.helpers.weightedArrayElement([{ weight: 5, value: 0 }, { weight: 4, value: 1 }]);
    for (const hour of faker.helpers.arrayElements(HOURS, count).sort((x, y) => x - y)) {
      const a = addAppointment(dayOffset, employee.id, hour);
      if (dayOffset < 0) {
        a.status = faker.number.int({ min: 1, max: 100 }) <= 8 ? "cancelled" : "completed";
      } else if (dayOffset === 0) {
        // hoy: la mañana ya se atendió; la tarde está por venir
        a.status = hour < 13 ? "completed" : "pending";
      }
      if (a.status === "completed") {
        if (faker.number.int({ min: 1, max: 10 }) === 1) a.precioCobrado = Math.round((a.listPrice * 0.9) / 500) * 500; // descuento
        a.paymentMethod = faker.number.int({ min: 1, max: 100 }) <= 65 ? "cash" : "transfer";
      }
    }
  }
}

// Casos para mostrar en la demo -------------------------------------------

// 1) Ayer quedó una cita sin cerrar (pendiente en el pasado).
const sinCerrar = appointments.filter((a) => a.dayOffset === -1 && a.status === "completed").at(-1);
if (sinCerrar) {
  sinCerrar.status = "pending";
  sinCerrar.paymentMethod = undefined;
  sinCerrar.precioCobrado = sinCerrar.listPrice;
  sinCerrar.notes = "Quedó sin cerrar: completala o cancelala";
}

// 2) Una cancelación que se reprogramó para la semana próxima.
const cancelada = appointments.find((a) => a.dayOffset === -4 && a.status === "completed");
if (cancelada) {
  cancelada.status = "cancelled";
  cancelada.paymentMethod = undefined;
  cancelada.precioCobrado = cancelada.listPrice;
  cancelada.notes = "Canceló por enfermedad: se reprogramó";
  const usadas = new Set(appointments.filter((a) => a.dayOffset === 4 && a.employeeId === cancelada.employeeId).map((a) => a.hour));
  const hora = HOURS.find((h) => !usadas.has(h)) ?? 18;
  seq++;
  appointments.push({ ...cancelada, id: `apt-seed-${String(seq).padStart(3, "0")}`, dayOffset: 4, hour: hora, status: "pending", notes: "Reprogramada (había cancelado hace 4 días)" });
}

// 3) Un turno superpuesto a propósito: la ficha y la edición muestran el aviso.
const base = appointments.find((a) => a.dayOffset === 3 && a.employeeId === "emp-1" && a.status === "pending")
  ?? addAppointment(3, "emp-1", 10);
addAppointment(3, "emp-1", base.hour, { minute: 15, notes: "Entra entre medio de otra clienta (manicura rápida)" });

appointments.sort((x, y) => x.dayOffset - y.dayOffset || x.hour - y.hour || (x.minute ?? 0) - (y.minute ?? 0));

// ---------------------------------------------------------------- gastos

const expenses: SeedExpense[] = [];
const addExpense = (e: Omit<SeedExpense, "id">) => expenses.push({ id: `exp-${expenses.length + 1}`, ...e });

// fijos: los dos meses anteriores completos; este mes solo se pagó Internet
// (así "Repetir gastos fijos" tiene algo para proponer)
const FIXED = [
  { concept: "Alquiler del local", category: "Local", amount: 180000, day: 2, paymentMethod: "transfer" as const },
  { concept: "Luz", category: "Servicios", amount: 32000, day: 5, paymentMethod: "transfer" as const },
  { concept: "Internet", category: "Servicios", amount: 18000, day: 6, paymentMethod: "transfer" as const },
  { concept: "Agua", category: "Servicios", amount: 9500, day: 7, paymentMethod: "cash" as const },
];
for (const monthStart of [-PAST, -30]) {
  for (const f of FIXED) addExpense({ concept: f.concept, category: f.category, amount: f.amount, dayOffset: monthStart + f.day, kind: "fixed", paymentMethod: f.paymentMethod });
}
addExpense({ concept: "Internet", category: "Servicios", amount: 19500, dayOffset: -2, kind: "fixed", paymentMethod: "transfer" });

// variables: insumos por rubro (y por empleada cuando son suyos) y limpieza semanal
const INSUMOS: Array<{ concept: string; category: string; rubro?: Rubro; employeeId?: string; min: number; max: number; method: Method }> = [
  { concept: "Esmaltes y top coat", category: "Insumos uñas", rubro: "UNAS", employeeId: "emp-1", min: 12000, max: 22000, method: "cash" },
  { concept: "Polvo acrílico y tips", category: "Insumos uñas", rubro: "UNAS", employeeId: "emp-1", min: 15000, max: 28000, method: "transfer" },
  { concept: "Crema facial hidratante", category: "Insumos faciales", rubro: "FACIALES", employeeId: "emp-2", min: 9000, max: 16000, method: "transfer" },
  { concept: "Bases y correctores", category: "Insumos maquillaje", rubro: "MAQUILLAJE", employeeId: "emp-2", min: 14000, max: 25000, method: "transfer" },
  { concept: "Cera depilatoria", category: "Insumos depilación", rubro: "DEPILACION", employeeId: "emp-3", min: 6000, max: 11000, method: "cash" },
  { concept: "Tintura y oxidante", category: "Insumos cabello", rubro: "PELO", employeeId: "emp-3", min: 12000, max: 20000, method: "cash" },
  { concept: "Algodón y descartables", category: "Insumos generales", min: 3000, max: 6000, method: "cash" },
  { concept: "Toallas y lavandería", category: "Servicios", min: 5000, max: 9000, method: "cash" },
];
for (let dayOffset = -PAST + 3; dayOffset <= 0; dayOffset += faker.number.int({ min: 2, max: 4 })) {
  const i = faker.helpers.arrayElement(INSUMOS);
  addExpense({
    concept: i.concept, category: i.category, serviceCategory: i.rubro, employeeId: i.employeeId,
    amount: Math.round(faker.number.int({ min: i.min, max: i.max }) / 100) * 100, dayOffset, kind: "variable", paymentMethod: i.method,
  });
}
for (let dayOffset = -PAST + 6; dayOffset <= 0; dayOffset += 7) {
  addExpense({ concept: "Limpieza del local", category: "Servicios", amount: 9000, dayOffset, kind: "variable", paymentMethod: "cash" });
}
expenses.sort((x, y) => x.dayOffset - y.dayOffset);

// ---------------------------------------------- comisiones, caja y cuenta

const commissionOf = (a: SeedAppointment) => {
  const pct = employees.find((e) => e.id === a.employeeId)?.commissionPct ?? 0;
  return Math.round(a.precioCobrado * 100 * pct / 100) / 100;
};

const commissionPayments: SeedCommissionPayment[] = [];
const cashTransfers: SeedCashTransfer[] = [];
const balanceChecks: SeedBalanceCheck[] = [
  { id: "arq-1", account: "cash", counted: 60000, dayOffset: -PAST - 1, notes: "Saldo inicial del cajón" },
  { id: "arq-2", account: "transfer", counted: 300000, dayOffset: -PAST - 1, notes: "Saldo inicial de la cuenta" },
];
/** Quincenas: se paga lo generado hasta el día anterior que todavía se debe. */
const PAYDAYS = [-45, -30, -15];
/** Un arqueo de mitad de mes encontró un faltante chico. */
const SHORTAGE = { dayOffset: -10, difference: -500 };

const round2 = (n: number) => Math.round(n * 100) / 100;
const paid = new Map<string, number>();
const balance = { cash: 60000, transfer: 300000 };
const lowest = { cash: Infinity, transfer: Infinity };

// Mismo criterio que la API (`balanceAt`): todo lo fechado en el día cuenta ese día.
for (let d = -PAST; d <= 0; d++) {
  for (const a of appointments) if (a.dayOffset === d && a.status === "completed" && a.paymentMethod) balance[a.paymentMethod] += a.precioCobrado;
  for (const e of expenses) if (e.dayOffset === d) balance[e.paymentMethod] -= e.amount;

  if (PAYDAYS.includes(d)) {
    for (const e of employees) {
      const earned = appointments.filter((a) => a.employeeId === e.id && a.status === "completed" && a.dayOffset < d).reduce((t, a) => t + commissionOf(a), 0);
      const owed = earned - (paid.get(e.id) ?? 0);
      // quincena: redondeado a miles; la liquidación final de una empleada que se fue, exacta
      const amount = e.active ? Math.floor(owed / 1000) * 1000 : round2(owed);
      if (amount < (e.active ? 1000 : 0.01)) continue;
      // Lucía cobra en efectivo si en el cajón alcanza (y queda cambio); el resto, por transferencia
      const method: Method = e.id === "emp-1" && balance.cash - amount >= 20000 ? "cash" : "transfer";
      commissionPayments.push({ id: `com-${commissionPayments.length + 1}`, employeeId: e.id, amount, dayOffset: d, paymentMethod: method, notes: e.active ? "Quincena" : "Liquidación final" });
      paid.set(e.id, (paid.get(e.id) ?? 0) + amount);
      balance[method] -= amount;
    }
  }

  if (d === SHORTAGE.dayOffset) {
    balanceChecks.push({ id: "arq-3", account: "cash", difference: SHORTAGE.difference, dayOffset: d, notes: "Faltaban $ 500: vuelto mal dado" });
    balance.cash += SHORTAGE.difference;
  }

  // la dueña retira los lunes de la demo (cada 7 días) si hay con qué
  if ((d + PAST) % 7 === 6 && balance.cash >= 90000) {
    cashTransfers.push({ id: `mov-${cashTransfers.length + 1}`, kind: "withdrawal", from: "cash", amount: 50000, dayOffset: d, notes: "Retiro semanal" });
    balance.cash -= 50000;
  }
  // cada quincena la dueña también se transfiere su ganancia desde la Cuenta
  if (PAYDAYS.includes(d) && balance.transfer > 700000) {
    const amount = Math.floor((balance.transfer - 400000) / 50000) * 50000;
    cashTransfers.push({ id: `mov-${cashTransfers.length + 1}`, kind: "withdrawal", from: "transfer", amount, dayOffset: d, notes: "Retiro quincenal de la dueña" });
    balance.transfer -= amount;
  }
  // con mucho efectivo en el cajón, deposita en el banco y deja cambio
  if (balance.cash > 150000) {
    const amount = Math.floor((balance.cash - 60000) / 10000) * 10000;
    cashTransfers.push({ id: `mov-${cashTransfers.length + 1}`, kind: "transfer", from: "cash", to: "transfer", amount, dayOffset: d, notes: "Depósito en el banco" });
    balance.cash -= amount;
    balance.transfer += amount;
  }
  lowest.cash = Math.min(lowest.cash, balance.cash);
  lowest.transfer = Math.min(lowest.transfer, balance.transfer);
}

// ------------------------------------------------------------- validación

/**
 * Antes de escribir: cada registro pasa los MISMOS esquemas que valida la API,
 * y se verifican las reglas que un esquema solo no ve. Si algo falla, el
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
  check("cita", appointmentSchema, appointments.map(({ dayOffset: _d, hour, minute, ...a }) => ({ ...a, dateTime: `2026-01-01T${String(hour).padStart(2, "0")}:${String(minute ?? 0).padStart(2, "0")}` })));
  check("pago de comisión", createCommissionPaymentSchema, commissionPayments.map(({ dayOffset: _d, ...p }) => ({ ...p, date: "2026-01-01" })));
  check("movimiento", createCashTransferSchema, cashTransfers.map(({ dayOffset: _d, id: _i, ...t }) => ({ ...t, date: "2026-01-01" })));
  check("arqueo", createBalanceCheckSchema, balanceChecks.filter((c) => c.counted !== undefined).map(({ dayOffset: _d, id: _i, difference: _x, ...c }) => c));

  for (const a of appointments) {
    const client = clients.find((c) => c.id === a.clientId);
    if (!client || client.name !== a.clientName || client.phone !== a.clientPhone) problems.push(`${a.id}: no coincide con su clienta`);
    if (!services.some((s) => s.id === a.serviceId)) problems.push(`${a.id}: servicio inexistente`);
    if (!employees.some((e) => e.id === a.employeeId)) problems.push(`${a.id}: empleada inexistente`);
    if ((a.status === "completed") !== (a.paymentMethod !== undefined)) problems.push(`${a.id}: medio de pago solo en completadas`);
    // regla F17: solo se completa una cita de hoy o anterior
    if (a.status === "completed" && a.dayOffset > 0) problems.push(`${a.id}: completada en el futuro`);
    if (a.status === "pending" && a.dayOffset < -2) problems.push(`${a.id}: pendiente muy vieja`);
    if (a.employeeId === "emp-4" && a.dayOffset > MARTINA_UNTIL) problems.push(`${a.id}: Martina ya no trabaja`);
  }
  // superposiciones: solo la que se agregó a propósito
  const minutes = (a: SeedAppointment) => a.dayOffset * 1440 + a.hour * 60 + (a.minute ?? 0);
  const active = appointments.filter((a) => a.status !== "cancelled");
  const overlaps = active.flatMap((a, i) => active.slice(i + 1).filter((b) => b.employeeId === a.employeeId && Math.abs(minutes(a) - minutes(b)) < OVERLAP_WINDOW_MIN).map((b) => `${a.id}/${b.id}`));
  if (overlaps.length !== 1) problems.push(`se esperaba 1 superposición de ejemplo y hay ${overlaps.length}: ${overlaps.join(", ")}`);
  for (const e of expenses) {
    if (e.employeeId && !employees.some((em) => em.id === e.employeeId)) problems.push(`${e.id}: empleada inexistente`);
  }
  if (lowest.cash < 0 || lowest.transfer < 0) problems.push(`un saldo quedó negativo algún día: Caja ${round2(lowest.cash)}, Cuenta ${round2(lowest.transfer)}`);
  if (problems.length) {
    console.error(`seed inválido:\n- ${problems.join("\n- ")}`);
    process.exit(1);
  }
}
validateSeed();

const outDir = join(dirname(fileURLToPath(import.meta.url)), "..", "data");
mkdirSync(outDir, { recursive: true });
const target = join(outDir, "seed.json");
writeFileSync(target, JSON.stringify({ services, employees, clients, appointments, expenses, commissionPayments, balanceChecks, cashTransfers }, null, 2));

const byStatus = (s: SeedAppointment["status"]) => appointments.filter((a) => a.status === s).length;
console.log(`seed.json generado en ${target}`);
console.log(`  ${services.length} servicios · ${employees.length} empleadas · ${clients.length} clientas`);
console.log(`  ${appointments.length} citas (${appointments.filter((a) => a.dayOffset < 0).length} pasadas, ${appointments.filter((a) => a.dayOffset === 0).length} hoy, ${appointments.filter((a) => a.dayOffset > 0).length} futuras) · ${byStatus("completed")} completadas, ${byStatus("cancelled")} canceladas, ${byStatus("pending")} pendientes`);
console.log(`  ${expenses.length} gastos · ${commissionPayments.length} pagos de comisión · ${cashTransfers.length} retiros/depósitos · ${balanceChecks.length} arqueos`);
console.log(`  saldos de hoy: Caja $ ${round2(balance.cash)} · Cuenta $ ${round2(balance.transfer)} (mínimos: Caja $ ${round2(lowest.cash)}, Cuenta $ ${round2(lowest.transfer)})`);
