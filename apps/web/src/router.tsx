import { createRootRoute, createRoute, createRouter, redirect } from "@tanstack/react-router";
import { RootLayout } from "./routes/__root.js";
import { AgendaPage } from "./routes/agenda.js";
import { ServiciosPage } from "./routes/servicios.js";
import { EmpleadasPage } from "./routes/empleadas.js";
import { ClientasPage } from "./routes/clientas.js";
import { CajaPage } from "./routes/caja.js";
import { AgendaNuevaPage } from "./routes/agenda.nueva.js";
import { AgendaCitaPage } from "./routes/agenda.cita.js";
import { agendaCitaSearchSchema, agendaNuevaSearchSchema, agendaSearchSchema } from "@belleza-clara/shared";

const rootRoute = createRootRoute({ component: RootLayout });

const indexRoute = createRoute({ getParentRoute: () => rootRoute, path: "/", beforeLoad: () => { throw redirect({ to: "/agenda", search: {} }); } });
const agendaRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/agenda",
  component: AgendaPage,
  // Filtros validados con Zod compartido [4]: una URL inválida no rompe la vista.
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
const serviciosRoute = createRoute({ getParentRoute: () => rootRoute, path: "/servicios", component: ServiciosPage });
const empleadasRoute = createRoute({ getParentRoute: () => rootRoute, path: "/empleadas", component: EmpleadasPage });
const clientasRoute = createRoute({ getParentRoute: () => rootRoute, path: "/clientas", component: ClientasPage });
const cajaRoute = createRoute({ getParentRoute: () => rootRoute, path: "/caja", component: CajaPage });

const routeTree = rootRoute.addChildren([indexRoute, agendaRoute, agendaNuevaRoute, agendaCitaRoute, serviciosRoute, empleadasRoute, clientasRoute, cajaRoute]);

export const router = createRouter({ routeTree });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

