import { useState, type JSX } from "react";
import { formatAmount, maskMoneyInput } from "../utils/money.js";

interface MoneyInputProps {
  id: string;
  value: number;
  invalid: boolean;
  describedBy?: string;
  onValueChange: (value: number) => void;
}

/**
 * Input de moneda con máscara es-AR ($1.000,50). Muestra separador de miles
 * mientras se tipea y reporta el número al formulario. Mantiene una cadena
 * local para no interferir con el cursor ni perder la coma a mitad de edición.
 */
export function MoneyInput({ id, value, invalid, describedBy, onValueChange }: MoneyInputProps): JSX.Element {
  // Texto visible: arranca formateado desde el valor inicial.
  const [text, setText] = useState(() => (value ? formatAmount(value) : ""));

  function handleChange(raw: string) {
    const { masked, numeric } = maskMoneyInput(raw);
    setText(masked);
    onValueChange(numeric);
  }

  return (
    <div aria-hidden={false}>
      <input
        id={id}
        inputMode="decimal"
        autoComplete="off"
        aria-invalid={invalid}
        aria-describedby={describedBy}
        value={text}
        onChange={(e) => handleChange(e.target.value)}
      />
    </div>
  );
}
