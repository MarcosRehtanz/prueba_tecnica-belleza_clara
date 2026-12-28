import { createRootRoute, createRoute, createRouter, redirect } from "@tanstack/react-router";
import { RootLayout } from "./routes/__root.js";
import { AgendaPage } from "./routes/agenda.js";
import { ServiciosPage } from "./routes/servicios.js";
import { EmpleadasPage } from "./routes/empleadas.js";
import { ClientasPage } from "./routes/clientas.js";
import { CajaPage } from "./routes/caja.js";

const rootRoute = createRootRoute({ component: RootLayout });

const indexRoute = createRoute({ getParentRoute: () => rootRoute, path: "/", beforeLoad: () => { throw redirect({ to: "/agenda" }); } });
const agendaRoute = createRoute({ getParentRoute: () => rootRoute, path: "/agenda", component: AgendaPage });
const serviciosRoute = createRoute({ getParentRoute: () => rootRoute, path: "/servicios", component: ServiciosPage });
const empleadasRoute = createRoute({ getParentRoute: () => rootRoute, path: "/empleadas", component: EmpleadasPage });
const clientasRoute = createRoute({ getParentRoute: () => rootRoute, path: "/clientas", component: ClientasPage });
const cajaRoute = createRoute({ getParentRoute: () => rootRoute, path: "/caja", component: CajaPage });

const routeTree = rootRoute.addChildren([indexRoute, agendaRoute, serviciosRoute, empleadasRoute, clientasRoute, cajaRoute]);

export const router = createRouter({ routeTree });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
