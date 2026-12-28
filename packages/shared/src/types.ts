import { z } from "zod";
import {
  appointmentFiltersSchema,
  listedAppointmentSchema,
  appointmentSchema,
  appointmentStatusSchema,
  agendaViewSchema,
  appointmentSummarySchema,
  cashSummarySchema,
  clientSchema,
  createAppointmentSchema,
  createClientSchema,
  createEmployeeSchema,
  createExpenseSchema,
  createServiceSchema,
  employeeSchema,
  expenseSchema,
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

export type Appointment = z.infer<typeof appointmentSchema>;
/** Fila de la lista de agenda con nombres de servicio/empleada anotados por la API. */
export type ListedAppointment = z.infer<typeof listedAppointmentSchema>;
export type AppointmentStatus = z.infer<typeof appointmentStatusSchema>;
export type CreateAppointmentInput = z.input<typeof createAppointmentSchema>;
export type UpdateStatusInput = z.input<typeof updateStatusSchema>;
/** Filtros de `GET /api/appointments` ya coercidos desde los strings de la URL. */
export type AppointmentFilters = z.infer<typeof appointmentFiltersSchema>;
export type AgendaView = z.infer<typeof agendaViewSchema>;
/** Filtros tal como llegan desde el formulario/URL (strings sin coercir). */
export type AppointmentFiltersInput = z.input<typeof appointmentFiltersSchema>;
export type AppointmentSummary = z.infer<typeof appointmentSummarySchema>;
/** Envoltorio paginado de la lista de citas. */
export type PagedAppointments = z.infer<typeof pagedAppointmentsSchema>;

export type CashSummary = z.infer<typeof cashSummarySchema>;
