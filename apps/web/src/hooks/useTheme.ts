import { useCallback, useEffect, useSyncExternalStore } from "react";

/** Elección de tema: claro, oscuro o el del sistema operativo. */
export type ThemePreference = "light" | "dark" | "system";

const KEY = "bc-theme";
const EVENT = "bc-theme-change";
const media = () => window.matchMedia("(prefers-color-scheme: dark)");

function read(): ThemePreference {
  try {
    const v = localStorage.getItem(KEY);
    return v === "light" || v === "dark" ? v : "system";
  } catch {
    return "system";
  }
}

/** Pone `data-theme` en <html> (lo mismo que hace el script de index.html al cargar). */
function apply(pref: ThemePreference): void {
  const dark = pref === "dark" || (pref === "system" && media().matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange); // otra pestaña cambió el tema
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/**
 * Tema de la app. La elección se guarda en el navegador; con "Sistema" sigue
 * la preferencia del sistema operativo y se actualiza si cambia (p. ej. el
 * modo oscuro automático de noche).
 */
export function useTheme(): { preference: ThemePreference; setPreference: (p: ThemePreference) => void } {
  const preference = useSyncExternalStore(subscribe, read, () => "system" as const);

  useEffect(() => {
    apply(preference);
    if (preference !== "system") return;
    const mq = media();
    const onSystemChange = () => apply("system");
    mq.addEventListener("change", onSystemChange);
    return () => mq.removeEventListener("change", onSystemChange);
  }, [preference]);

  const setPreference = useCallback((p: ThemePreference) => {
    try {
      if (p === "system") localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, p);
    } catch {
      /* sin almacenamiento (modo privado estricto): vale solo para esta visita */
    }
    apply(p);
    window.dispatchEvent(new Event(EVENT));
  }, []);

  return { preference, setPreference };
}
