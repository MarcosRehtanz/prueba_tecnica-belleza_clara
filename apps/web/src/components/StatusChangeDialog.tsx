import { useState, type JSX } from "react";
import type { PaymentMethod } from "@belleza-clara/shared";
import { ConfirmDialog } from "./ConfirmDialog.js";
import { PaymentMethodField } from "./PaymentMethodField.js";
import { formatDateTime } from "../utils/calendar.js";
import { formatMoney } from "../utils/money.js";

/**
 * Confirmación de completar / cancelar una cita (Agenda y ficha). Al completar
 * se elige cómo pagó la clienta: efectivo → Caja, transferencia → Cuenta.
 */
export function StatusChangeDialog({ appointment, status, onConfirm, onCancel }: {
  appointment: { clientName: string; dateTime: string; precioCobrado: number };
  status: "completed" | "cancelled";
  onConfirm: (paymentMethod: PaymentMethod | undefined) => void;
  onCancel: () => void;
}): JSX.Element {
  // Efectivo por defecto: es lo más común en el estudio.
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const when = formatDateTime(appointment.dateTime);
  if (status === "cancelled") {
    return (
      <ConfirmDialog
        title="Cancelar cita"
        tone="danger"
        message={`¿Cancelar la cita de ${appointment.clientName} (${when})?`}
        confirmLabel="Cancelar la cita"
        onCancel={onCancel}
        onConfirm={() => onConfirm(undefined)}
      />
    );
  }
  return (
    <ConfirmDialog
      title="Completar cita"
      message={`¿Marcar la cita de ${appointment.clientName} (${when}) como completada? Se cobran ${formatMoney(appointment.precioCobrado)}.`}
      confirmLabel="Confirmar"
      onCancel={onCancel}
      onConfirm={() => onConfirm(method)}
    >
      <PaymentMethodField legend="¿Cómo pagó?" value={method} onChange={setMethod} />
    </ConfirmDialog>
  );
}
