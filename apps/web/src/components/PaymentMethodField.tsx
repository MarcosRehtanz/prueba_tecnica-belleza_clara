import type { JSX } from "react";
import { ACCOUNT_LABELS, PAYMENT_METHODS, PAYMENT_METHOD_LABELS, type PaymentMethod } from "@belleza-clara/shared";
import { ChoiceGroup } from "./ChoiceGroup.js";

/** ¿Cómo se pagó? Efectivo (Caja) o transferencia (Cuenta). `direction` ajusta la ayuda. */
export function PaymentMethodField({ legend, value, onChange, direction = "in", error }: {
  legend: string;
  value: PaymentMethod;
  onChange: (value: PaymentMethod) => void;
  direction?: "in" | "out";
  error?: string;
}): JSX.Element {
  const verb = direction === "in" ? "Entra a" : "Sale de";
  return (
    <ChoiceGroup
      legend={legend}
      value={value}
      onChange={onChange}
      error={error}
      options={PAYMENT_METHODS.map((m) => ({ value: m, label: PAYMENT_METHOD_LABELS[m], hint: `${verb} ${ACCOUNT_LABELS[m]}` }))}
    />
  );
}
