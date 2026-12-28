import { useId, type JSX } from "react";
import styles from "./ChoiceGroup.module.css";

interface ChoiceGroupProps<T extends string> {
  /** Pregunta visible (leyenda del grupo). */
  legend: string;
  options: Array<{ value: T; label: string; hint?: string }>;
  value: T;
  onChange: (value: T) => void;
  name?: string;
  error?: string;
}

/**
 * Opciones excluyentes como radios nativos dentro de un `fieldset`: el lector
 * de pantalla anuncia la pregunta, las flechas cambian de opción y toda la
 * tarjeta es objetivo táctil. Se usa para el medio de pago y el tipo de gasto.
 */
export function ChoiceGroup<T extends string>({ legend, options, value, onChange, name, error }: ChoiceGroupProps<T>): JSX.Element {
  const autoName = useId();
  const errorId = useId();
  return (
    <fieldset className={styles.group} aria-describedby={error ? errorId : undefined}>
      <legend className={styles.legend}>{legend}</legend>
      <div className={styles.options}>
        {options.map((o) => (
          <label key={o.value} className={styles.option}>
            <input type="radio" name={name ?? autoName} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} />
            <span className={styles.text}>
              <span className={styles.label}>{o.label}</span>
              {o.hint && <span className={styles.hint}>{o.hint}</span>}
            </span>
          </label>
        ))}
      </div>
      {error && <p id={errorId} className={styles.error} role="alert">{error}</p>}
    </fieldset>
  );
}
