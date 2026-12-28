import { useSyncExternalStore } from "react";

/**
 * Herramienta de demostración del punto [3]: fuerza el fallo del cambio de
 * estado para ver la reversión optimista. Se guarda SOLO en la pestaña
 * (sessionStorage): cerrar la pestaña la apaga, así no queda prendida para la
 * usuaria. Mientras está activa, toda la app muestra una franja de aviso.
 */
const KEY = "belleza-clara.simulateError";
const EVENT = "belleza-clara:simulate-error";

function read(): boolean {
  try {
    return sessionStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

export function setSimulateError(on: boolean): void {
  try {
    sessionStorage.setItem(KEY, on ? "1" : "0");
  } catch {
    /* sin almacenamiento: queda apagada */
  }
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(EVENT, onChange);
  return () => window.removeEventListener(EVENT, onChange);
}

/** Estado actual de la simulación, reactivo en toda la app. */
export function useSimulateError(): boolean {
  return useSyncExternalStore(subscribe, read, () => false);
}

/** Sufijo de la URL del PATCH cuando la simulación está activa. */
export const simulateQuery = (on: boolean) => (on ? "?simulateError=true" : "");
