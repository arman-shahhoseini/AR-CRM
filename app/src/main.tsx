import "@/lib/logger";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { ThemeProvider } from "next-themes";
import "./index.css";
import { TRPCProvider } from "@/providers/trpc";
import { CurrencyProvider } from "@/lib/i18n";
import { XpToastHost } from "@/lib/celebrations";
import { Toaster } from "@/components/ui/sonner";
import { PwaManager } from "@/components/PwaManager";
import App from "./App.tsx";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false} themes={["light", "dark"]}>
      <BrowserRouter>
        <TRPCProvider>
          <CurrencyProvider>
            <App />
            <Toaster position="top-center" dir="rtl" closeButton richColors={false} />
            <XpToastHost />
            <PwaManager />
          </CurrencyProvider>
        </TRPCProvider>
      </BrowserRouter>
    </ThemeProvider>
  </StrictMode>,
);
