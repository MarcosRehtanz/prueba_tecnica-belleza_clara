import { createRootRoute, createRoute, createRouter } from "@tanstack/react-router";
import { RootLayout } from "./routes/__root.js";
import { AgendaPage } from "./routes/agenda.js";
import { ServiciosPage } from "./routes/servicios.js";
import { EmpleadasPage } from "./routes/empleadas.js";
import { redirect } from "@tanstack/react-router";

// routeTree escrito a mano (code-based): sin paso de generación, menos magia.
const rootRoute = createRootRoute({ component: RootLayout });

const indexRoute = createRoute({ getParentRoute: () => rootRoute, path: "/", beforeLoad: () => { throw redirect({ to: "/agenda" }); } });
const agendaRoute = createRoute({ getParentRoute: () => rootRoute, path: "/agenda", component: AgendaPage });
const serviciosRoute = createRoute({ getParentRoute: () => rootRoute, path: "/servicios", component: ServiciosPage });
const empleadasRoute = createRoute({ getParentRoute: () => rootRoute, path: "/empleadas", component: EmpleadasPage });

const routeTree = rootRoute.addChildren([indexRoute, agendaRoute, serviciosRoute, empleadasRoute]);

export const router = createRouter({ routeTree });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
