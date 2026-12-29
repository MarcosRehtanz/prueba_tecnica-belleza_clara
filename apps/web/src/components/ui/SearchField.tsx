import { useEffect, useId, useRef, useState, type JSX } from "react";
import { Icon } from "../Icon.js";
import styles from "./SearchField.module.css";

const DEBOUNCE_MS = 300;

/**
 * Buscador de un listado paginado en el servidor. El texto vive en la URL
 * (`value`), pero se escribe recién cuando la persona deja de tipear: cada
 * tecla no dispara una consulta [4][5]. Si la URL cambia por otro lado
 * (atrás/adelante, "Limpiar"), el campo se sincroniza.
 */
export function SearchField({ value, onSearch, label, placeholder }: {
  value: string | undefined;
  onSearch: (q: string | undefined) => void;
  label: string;
  placeholder: string;
}): JSX.Element {
  const id = useId();
  const [text, setText] = useState(value ?? "");
  const lastSent = useRef(value ?? "");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const url = value ?? "";
    if (url === lastSent.current) return; // lo escribió este mismo campo
    lastSent.current = url;
    setText(url);
  }, [value]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  function change(next: string) {
    setText(next);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const q = next.trim();
      lastSent.current = q;
      onSearch(q || undefined);
    }, DEBOUNCE_MS);
  }

  return (
    <div className={styles.field}>
      <label htmlFor={id} className={styles.label}>{label}</label>
      <div className={styles.inputWrap}>
        <span className={styles.icon} aria-hidden="true"><Icon name="buscar" size={16} /></span>
        <input id={id} type="search" value={text} placeholder={placeholder} autoComplete="off" onChange={(e) => change(e.target.value)} />
      </div>
    </div>
  );
}
