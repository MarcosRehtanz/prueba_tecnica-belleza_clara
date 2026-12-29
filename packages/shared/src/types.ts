import { z } from "zod";
import {
  appointmentFiltersSchema,
  listedAppointmentSchema,
  appointmentSchema,
  appointmentStatusSchema,
  agendaViewSchema,
  appointmentSummarySchema,
  accountBalanceSchema,
  accountBalancesSchema,
  balanceCheckSchema,
  cashMovementSchema,
  cashTransferSchema,
  createCashTransferSchema,
  updateAppointmentSchema,
  clientWithStatsSchema,
  clientsQuerySchema,
  clientsSummarySchema,
  employeesQuerySchema,
  expensesQuerySchema,
  expensesSummarySchema,
  movementsQuerySchema,
  movementsSummarySchema,
  paymentsQuerySchema,
  servicesQuerySchema,
  cashSummarySchema,
  commissionLineSchema,
  commissionPaymentSchema,
  commissionReportSchema,
  createBalanceCheckSchema,
  createCommissionPaymentSchema,
  employeeSummarySchema,
  serviceSummarySchema,
  clientSchema,
  createAppointmentSchema,
  createClientSchema,
  createEmployeeSchema,
  createExpenseSchema,
  createServiceSchema,
  employeeSchema,
  expenseSchema,
  expenseCategorySchema,
  rubroSummarySchema,
  pagedAppointmentsSchema,
  serviceCategorySchema,
  serviceSchema,
  updateClientSchema,
  updateEmployeeSchema,
  updateExpenseSchema,
  updateServiceSchema,
  updateStatusSchema,
} from "./schemas.js";

export type Service = z.infer<typeof serviceSchema>;
export type CreateServiceInput = z.input<typeof createServiceSchema>;
export type UpdateServiceInput = z.input<typeof updateServiceSchema>;
export type ServiceCategory = z.infer<typeof serviceCategorySchema>;

export type Employee = z.infer<typeof employeeSchema>;
export type CreateEmployeeInput = z.input<typeof createEmployeeSchema>;
export type UpdateEmployeeInput = z.input<typeof updateEmployeeSchema>;

export type Client = z.infer<typeof clientSchema>;
export type CreateClientInput = z.input<typeof createClientSchema>;
export type UpdateClientInput = z.input<typeof updateClientSchema>;

export type Expense = z.infer<typeof expenseSchema>;
export type CreateExpenseInput = z.input<typeof createExpenseSchema>;
export type UpdateExpenseInput = z.input<typeof updateExpenseSchema>;
/** Gasto validado (salida de Zod): opcionales vacíos ya convertidos a undefined. */
export type ExpenseInput = z.output<typeof createExpenseSchema>;
export type ExpenseCategory = z.infer<typeof expenseCategorySchema>;
export type RubroSummary = z.infer<typeof rubroSummarySchema>;

export type Appointment = z.infer<typeof appointmentSchema>;
/** Fila de la lista de agenda con nombres de servicio/empleada anotados por la API. */
export type ListedAppointment = z.infer<typeof listedAppointmentSchema>;
export type AppointmentStatus = z.infer<typeof appointmentStatusSchema>;
export type CreateAppointmentInput = z.input<typeof createAppointmentSchema>;
export type UpdateStatusInput = z.input<typeof updateStatusSchema>;
export type UpdateStatusOutput = z.output<typeof updateStatusSchema>;
/** Filtros de `GET /api/appointments` ya coercidos desde los strings de la URL. */
export type AppointmentFilters = z.infer<typeof appointmentFiltersSchema>;
export type AgendaView = z.infer<typeof agendaViewSchema>;
/** Filtros tal como llegan desde el formulario/URL (strings sin coercir). */
export type AppointmentFiltersInput = z.input<typeof appointmentFiltersSchema>;
export type AppointmentSummary = z.infer<typeof appointmentSummarySchema>;
/** Envoltorio paginado de la lista de citas. */
export type PagedAppointments = z.infer<typeof pagedAppointmentsSchema>;

export type CashSummary = z.infer<typeof cashSummarySchema>;
export type EmployeeSummary = z.infer<typeof employeeSummarySchema>;
export type ServiceSummary = z.infer<typeof serviceSummarySchema>;

export type CommissionPayment = z.infer<typeof commissionPaymentSchema>;
export type CreateCommissionPaymentInput = z.input<typeof createCommissionPaymentSchema>;
/** Pago de comisión validado (salida de Zod). */
export type CommissionPaymentInput = z.output<typeof createCommissionPaymentSchema>;
export type CommissionLine = z.infer<typeof commissionLineSchema>;
export type CommissionReport = z.infer<typeof commissionReportSchema>;

export type BalanceCheck = z.infer<typeof balanceCheckSchema>;
export type CreateBalanceCheckInput = z.input<typeof createBalanceCheckSchema>;
export type BalanceCheckInput = z.output<typeof createBalanceCheckSchema>;
export type AccountBalance = z.infer<typeof accountBalanceSchema>;
export type AccountBalances = z.infer<typeof accountBalancesSchema>;
export type CashMovement = z.infer<typeof cashMovementSchema>;

/** Página de un listado: ítems + total del conjunto filtrado. */
export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  totalPages: number;
}
export type ClientWithStats = z.infer<typeof clientWithStatsSchema>;
export type ClientsSummary = z.infer<typeof clientsSummarySchema>;
export type ExpensesSummary = z.infer<typeof expensesSummarySchema>;
export type MovementsSummary = z.infer<typeof movementsSummarySchema>;
export type ClientsQuery = z.output<typeof clientsQuerySchema>;
export type ServicesQuery = z.output<typeof servicesQuerySchema>;
export type EmployeesQuery = z.output<typeof employeesQuerySchema>;
export type ExpensesQuery = z.output<typeof expensesQuerySchema>;
export type MovementsQuery = z.output<typeof movementsQuerySchema>;
export type PaymentsQuery = z.output<typeof paymentsQuerySchema>;
/** Página de gastos con los totales del filtro. */
export type ExpensesPage = Paged<Expense> & { summary: ExpensesSummary };
/** Página de movimientos con entradas/salidas por cuenta del período. */
export type MovementsPage = Paged<CashMovement> & { summary: MovementsSummary };

export type CashTransfer = z.infer<typeof cashTransferSchema>;
export type CreateCashTransferInput = z.input<typeof createCashTransferSchema>;
export type CashTransferInput = z.output<typeof createCashTransferSchema>;
export type UpdateAppointmentInput = z.input<typeof updateAppointmentSchema>;
export type UpdateAppointmentOutput = z.output<typeof updateAppointmentSchema>;
