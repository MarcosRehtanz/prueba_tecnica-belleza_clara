import "@tanstack/react-router";

// Estado de navegación tipado: las páginas hermanas de /agenda reciben `from`
// (href exacto de la agenda, con filtros y vista) para poder devolver al usuario. [4]
declare module "@tanstack/history" {
  interface HistoryState {
    from?: string;
  }
}
