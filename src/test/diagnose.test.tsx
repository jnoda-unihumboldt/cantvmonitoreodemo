import { describe, it, expect, vi } from "vitest";
import { render } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter } from "react-router-dom";
import React from "react";
import HistoricoGpon from "../pages/HistoricoGpon";
import OltResumen from "../pages/OltResumen";
import GponActual from "../pages/GponActual";

// Mock VenezuelaMap to avoid react-simple-maps/d3-zoom JSDOM incompatibility
vi.mock("@/components/VenezuelaMap", () => ({
  default: () => <div data-testid="venezuela-map">Venezuela Map Mock</div>
}));

// Mock ResizeObserver
global.ResizeObserver = vi.fn().mockImplementation(() => ({
  observe: vi.fn(),
  unobserve: vi.fn(),
  disconnect: vi.fn(),
}));

// Mock fetch
global.fetch = vi.fn().mockImplementation((url) => {
  if (url === "/api/gpon" || url === "/api/olt" || url === "/api/poa") {
    return Promise.resolve({
      ok: true,
      json: () => Promise.resolve([
        {
          region: "CAPITAL",
          central: "GUATIRE",
          anio_entrega: 2021,
          estado: "MIRANDA",
          puertos_certificados: 256,
          odn: "LOS PINOS-GUATIRE",
          sub_modalidad: "Esfuerzo Propio",
          mes: "JUNIO",
          mes_2: null,
          fecha_de_publicacion_de_ggpm_informa: null
        }
      ]),
    });
  }
  return Promise.reject(new Error("unknown url: " + url));
});

describe("Diagnose rendering", () => {
  const createQueryClient = () => new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

  it("renders HistoricoGpon without crashing", async () => {
    const queryClient = createQueryClient();
    const { container } = render(
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <HistoricoGpon />
        </BrowserRouter>
      </QueryClientProvider>
    );
    // Wait for the query to settle and update the UI
    await new Promise((resolve) => setTimeout(resolve, 200));
    console.log("HistoricoGpon rendered HTML length:", container.innerHTML.length);
    expect(container.innerHTML.length).toBeGreaterThan(0);
  });

  it("renders OltResumen without crashing", async () => {
    const queryClient = createQueryClient();
    const { container } = render(
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <OltResumen />
        </BrowserRouter>
      </QueryClientProvider>
    );
    await new Promise((resolve) => setTimeout(resolve, 200));
    console.log("OltResumen rendered HTML length:", container.innerHTML.length);
    expect(container.innerHTML.length).toBeGreaterThan(0);
  });

  it("renders GponActual without crashing", async () => {
    const queryClient = createQueryClient();
    const { container } = render(
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <GponActual />
        </BrowserRouter>
      </QueryClientProvider>
    );
    await new Promise((resolve) => setTimeout(resolve, 200));
    console.log("GponActual rendered HTML length:", container.innerHTML.length);
    expect(container.innerHTML.length).toBeGreaterThan(0);
  });
});
