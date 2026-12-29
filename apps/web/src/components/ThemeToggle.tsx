import type { JSX } from "react";
import { useTheme, type ThemePreference } from "../hooks/useTheme.js";
import { Icon, type IconName } from "./Icon.js";
import styles from "./ThemeToggle.module.css";

const OPTIONS: Array<{ value: ThemePreference; label: string; icon: IconName }> = [
  { value: "light", label: "Claro", icon: "sol" },
  { value: "dark", label: "Oscuro", icon: "luna" },
  { value: "system", label: "Sistema", icon: "pantalla" },
];

/**
 * Selector de tema: tres opciones excluyentes (botones con `aria-pressed`, como
 * el conmutador de vistas). Va al pie del menú lateral (escritorio) y dentro
 * del menú deslizable (tablet y celular).
 */
export function ThemeToggle({ className = "" }: { className?: string }): JSX.Element {
  const { preference, setPreference } = useTheme();
  return (
    <div className={`${styles.toggle} ${className}`} role="group" aria-label="Tema de la pantalla">
      {OPTIONS.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={preference === o.value}
          aria-label={`Tema ${o.label.toLowerCase()}`}
          title={`Tema ${o.label.toLowerCase()}`}
          onClick={() => setPreference(o.value)}
        >
          <Icon name={o.icon} size={16} />
          <span className={styles.label} aria-hidden="true">{o.label}</span>
        </button>
      ))}
    </div>
  );
}
