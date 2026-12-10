import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import Login from "./pages/Login";
import NotFound from "./pages/NotFound";
import DashboardLayout from "./components/DashboardLayout";
import Index from "./pages/Index";
import HistoricoGpon from "./pages/HistoricoGpon";
import PlanConstruido from "./pages/PlanConstruido";
import GponActual from "./pages/GponActual";
import OltResumen from "./pages/OltResumen";
import OltConstruccion from "./pages/OltConstruccion";
import OltCambioTecnologia from "./pages/OltCambioTecnologia";
import Empleados from "./pages/Empleados";
import DataUpload from "./pages/DataUpload";
import SharedView from "./pages/SharedView";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Login />} />
          <Route path="/share/:token" element={<SharedView />} />
          <Route element={<DashboardLayout />}>
            <Route path="/dashboard" element={<Index />} />
            <Route path="/historico-gpon" element={<HistoricoGpon />} />
            <Route path="/gpon-actual" element={<GponActual />} />
            <Route path="/plan-construido" element={<PlanConstruido />} />
            <Route path="/olt-resumen" element={<OltResumen />} />
            <Route path="/olt-construccion" element={<OltConstruccion />} />
            <Route path="/olt-cambio-tecnologia" element={<OltCambioTecnologia />} />
            <Route path="/empleados" element={<Empleados />} />
            <Route path="/carga-datos" element={<DataUpload />} />
          </Route>
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
