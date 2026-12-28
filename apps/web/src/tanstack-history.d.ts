import "@tanstack/react-router";

// Estado de navegación tipado: `from` puede viajar también en history.state si
// alguna navegación lo necesita (hoy el retorno usa search params [4]).
declare module "@tanstack/history" {
  interface HistoryState {
    from?: string;
  }
}
