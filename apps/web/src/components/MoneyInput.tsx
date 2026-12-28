import { useEffect, useRef, useState, type JSX } from "react";
import { formatAmount, maskMoneyInput } from "../utils/money.js";

interface MoneyInputProps {
  id: string;
  /** `NaN`/`undefined` = campo vacío. */
  value: number | undefined;
  invalid: boolean;
  describedBy?: string;
  onValueChange: (value: number) => void;
}

const isAmount = (v: number | undefined): v is number => typeof v === "number" && Number.isFinite(v);

/**
 * Input de moneda con máscara es-AR ($1.000,50). Muestra separador de miles
 * mientras se tipea y reporta el número al formulario. Mantiene una cadena
 * local para no interferir con el cursor ni perder la coma a mitad de edición,
 * pero se RE-SINCRONIZA cuando el valor cambia desde afuera (p. ej. el precio
 * que se precarga al elegir un servicio): antes el campo quedaba vacío mientras
 * el formulario guardaba el precio del catálogo.
 */
export function MoneyInput({ id, value, invalid, describedBy, onValueChange }: MoneyInputProps): JSX.Element {
  const [text, setText] = useState(() => (isAmount(value) ? formatAmount(value) : ""));
  // Último número que reportó ESTE input: si `value` llega distinto, vino de afuera.
  const lastReported = useRef<number | undefined>(value);

  useEffect(() => {
    const same = value === lastReported.current || (!isAmount(value) && !isAmount(lastReported.current));
    if (same) return;
    lastReported.current = value;
    setText(isAmount(value) ? formatAmount(value) : "");
  }, [value]);

  function handleChange(raw: string) {
    const { masked, numeric } = maskMoneyInput(raw);
    setText(masked);
    lastReported.current = numeric;
    onValueChange(numeric);
  }

  return (
    <input
      id={id}
      inputMode="decimal"
      autoComplete="off"
      placeholder="0,00"
      aria-invalid={invalid}
      aria-describedby={describedBy}
      value={text}
      onChange={(e) => handleChange(e.target.value)}
    />
  );
}
