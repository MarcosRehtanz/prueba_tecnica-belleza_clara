import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "@tanstack/react-router";
import { router } from "./router.js";
import { ToastProvider } from "./components/Toast.js";
import "./styles/base.css";

const rootEl = document.getElementById("root");
if (!rootEl) throw new Error("Falta el elemento #root en index.html");

createRoot(rootEl).render(
  <StrictMode>
    <ToastProvider>
      <RouterProvider router={router} />
    </ToastProvider>
  </StrictMode>,
);
