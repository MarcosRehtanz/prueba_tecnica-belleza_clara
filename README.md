# Belleza Clara — Mini-ERP para estudios de estética

MVP para gestionar la agenda de un estudio de estética: servicios, empleadas, citas y resumen de caja.

> 🚧 En desarrollo. Diseño en [`docs/PLAN_TECNICO.md`](docs/PLAN_TECNICO.md) y avance en [`docs/ROADMAP.md`](docs/ROADMAP.md).

## Problema

Los estudios de estética chicos suelen llevar la agenda en papel o en WhatsApp: se pisan turnos, no se sabe qué empleada atiende cada cita y cerrar la caja del día lleva tiempo.

## MVP

- Alta y listado de **servicios** y **empleadas**.
- **Agenda de citas:** crear, cambiar estado (pendiente / completada / cancelada), buscar y filtrar.
- **Resumen de caja** con los ingresos de las citas completadas.

Queda para después del MVP: portal público de reservas, login y roles de empleadas, e inventario de insumos.

## Stack

pnpm workspaces · React + Vite · Node.js + Express · TypeScript estricto · Zod compartido · Playwright

## Cómo correrlo

_Pendiente._ Requisitos: Node.js `^20.19.0`, `^22.13.0` o `>=24` (ESLint 10 lo exige) y pnpm.

```bash
pnpm install
pnpm dev        # API en :3001 y web en :5173
pnpm test:e2e   # pruebas end-to-end
```

## Núcleo obligatorio → código

_Pendiente: tabla con cada punto y el archivo donde se resuelve._

## Cómo provocar el fallo de la actualización optimista

_Pendiente._

## Uso de IA

Registro completo de herramientas y correcciones en [`docs/USO_DE_IA.md`](docs/USO_DE_IA.md). _Ejemplo destacado: pendiente._
