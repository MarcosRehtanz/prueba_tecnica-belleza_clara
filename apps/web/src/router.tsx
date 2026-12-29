import { createRootRoute, createRoute, createRouter, lazyRouteComponent, redirect } from "@tanstack/react-router";
import { RootLayout, NotFoundPage, RouteErrorPage } from "./routes/__root.js";
import { AgendaPage } from "./routes/agenda.js";
import { AgendaNuevaPage } from "./routes/agenda.nueva.js";
import {
  agendaCitaSearchSchema, agendaNuevaSearchSchema, agendaSearchSchema, cajaSearchSchema, clientasSearchSchema, empleadasSearchSchema, serviciosSearchSchema,
} from "@belleza-clara/shared";

/*
 * Carga diferida por pantalla: la Agenda (pantalla de inicio) viaja en el
 * paquete principal; el resto se descarga recién cuando se abre (antes todo
 * iba en un único archivo de ~570 KB).
 */
const ServiciosPage = lazyRouteComponent(() => import("./routes/servicios.js"), "ServiciosPage");
const EmpleadasPage = lazyRouteComponent(() => import("./routes/empleadas.js"), "EmpleadasPage");
const ClientasPage = lazyRouteComponent(() => import("./routes/clientas.js"), "ClientasPage");
const ClientaFichaPage = lazyRouteComponent(() => import("./routes/clientas.ficha.js"), "ClientaFichaPage");
const AgendaCitaPage = lazyRouteComponent(() => import("./routes/agenda.cita.js"), "AgendaCitaPage");
const CajaLayout = lazyRouteComponent(() => import("./routes/caja.js"), "CajaLayout");
const CajaResumenPage = lazyRouteComponent(() => import("./routes/caja.js"), "CajaResumenPage");
const CajaCuentasPage = lazyRouteComponent(() => import("./routes/caja.cuentas.js"), "CajaCuentasPage");
const CajaGastosPage = lazyRouteComponent(() => import("./routes/caja.gastos.js"), "CajaGastosPage");
const CajaComisionesPage = lazyRouteComponent(() => import("./routes/caja.comisiones.js"), "CajaComisionesPage");

const rootRoute = createRootRoute({
  component: RootLayout,
  // Páginas propias en español en vez del "Not Found"/"Something went wrong!"
  // genéricos de la librería (que además mostraban el error crudo en JSON).
  notFoundComponent: NotFoundPage,
  errorComponent: RouteErrorPage,
});

const indexRoute = createRoute({ getParentRoute: () => rootRoute, path: "/", beforeLoad: () => { throw redirect({ to: "/agenda", search: {} }); } });
const agendaRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/agenda",
  component: AgendaPage,
  // Filtros validados con Zod compartido [4]: cada campo inválido se descarta
  // (`catch` en el schema), así una URL manipulada abre la agenda igual.
  validateSearch: (search) => agendaSearchSchema.parse(search),
});
const agendaNuevaRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/agenda/nueva",
  component: AgendaNuevaPage,
  validateSearch: (search) => agendaNuevaSearchSchema.parse(search),
});
const agendaCitaRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/agenda/cita/$id",
  component: AgendaCitaPage,
  validateSearch: (search) => agendaCitaSearchSchema.parse(search),
});
// Listados paginados en el servidor: búsqueda y página en la URL [4].
const serviciosRoute = createRoute({ getParentRoute: () => rootRoute, path: "/servicios", component: ServiciosPage, validateSearch: (search) => serviciosSearchSchema.parse(search) });
const empleadasRoute = createRoute({ getParentRoute: () => rootRoute, path: "/empleadas", component: EmpleadasPage, validateSearch: (search) => empleadasSearchSchema.parse(search) });
const clientaFichaRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/clientas/$id",
  component: ClientaFichaPage,
  validateSearch: (search) => empleadasSearchSchema.parse(search), // solo `page` (historial)
});
const clientasRoute = createRoute({ getParentRoute: () => rootRoute, path: "/clientas", component: ClientasPage, validateSearch: (search) => clientasSearchSchema.parse(search) });
// Caja: el período vive en la URL (validado con Zod, valores inválidos se
// descartan) y lo comparten sus cuatro pestañas.
const cajaRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/caja",
  component: CajaLayout,
  validateSearch: (search) => cajaSearchSchema.parse(search),
});
const cajaTabs = [
  createRoute({ getParentRoute: () => cajaRoute, path: "/", component: CajaResumenPage }),
  createRoute({ getParentRoute: () => cajaRoute, path: "cuentas", component: CajaCuentasPage }),
  createRoute({ getParentRoute: () => cajaRoute, path: "gastos", component: CajaGastosPage }),
  createRoute({ getParentRoute: () => cajaRoute, path: "comisiones", component: CajaComisionesPage }),
];

// Catálogo del sistema de diseño: solo en desarrollo. Con `import.meta.env.DEV`
// en false el build elimina este bloque y el import dinámico: el código de
// /estilos no viaja a producción.
const devRoutes = import.meta.env.DEV
  ? [createRoute({ getParentRoute: () => rootRoute, path: "/estilos", component: lazyRouteComponent(() => import("./routes/estilos.js"), "EstilosPage") })]
  : [];

const routeTree = rootRoute.addChildren([
  indexRoute, agendaRoute, agendaNuevaRoute, agendaCitaRoute, serviciosRoute, empleadasRoute, clientasRoute, clientaFichaRoute, cajaRoute.addChildren(cajaTabs),
  ...devRoutes,
]);

export const router = createRouter({ routeTree, defaultNotFoundComponent: NotFoundPage, defaultErrorComponent: RouteErrorPage });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

