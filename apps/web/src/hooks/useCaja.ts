import { createContext, useContext } from "react";
import type { ResolvedPeriod } from "../utils/period.js";

export interface CajaContextValue {
  /** Período elegido (URL) y el anterior con el que se compara. */
  period: ResolvedPeriod;
  /** Cambia cada vez que algo se guardó: las pestañas recargan sus datos. */
  reloadKey: number;
  refresh: () => void;
}

export const CajaContext = createContext<CajaContextValue | null>(null);

/** Período y recarga compartidos por las pestañas de Caja. */
export function useCaja(): CajaContextValue {
  const value = useContext(CajaContext);
  if (!value) throw new Error("useCaja fuera de la pantalla Caja");
  return value;
}
