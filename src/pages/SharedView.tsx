import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { AlertCircle, Loader2, ArrowLeft, Sun, Moon, RotateCcw } from "lucide-react";
import { useTheme } from "next-themes";
import HistoricoGpon from "./HistoricoGpon";
import Index from "./Index";
import GponActual from "./GponActual";
import PlanConstruido from "./PlanConstruido";
import OltResumen from "./OltResumen";
import OltConstruccion from "./OltConstruccion";
import OltCambioTecnologia from "./OltCambioTecnologia";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

const SharedView = () => {
  const { token } = useParams<{ token: string }>();
  const { theme, setTheme } = useTheme();
  const [config, setConfig] = useState<any>(null);
  const [activeFilters, setActiveFilters] = useState<any>(null);
  const [resetKey, setResetKey] = useState(0);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const fetchSharedView = async () => {
      try {
        const response = await fetch(`/api/shares/${token}`);
        if (!response.ok) {
          throw new Error("El enlace es inválido, ha expirado o no existe.");
        }
        const data = await response.json();
        setConfig(data);
        setActiveFilters(data.filters);
      } catch (err: any) {
        setError(err.message || "Error al cargar la vista compartida.");
      } finally {
        setIsLoading(false);
      }
    };

    fetchSharedView();
  }, [token]);

  if (isLoading) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="h-10 w-10 animate-spin text-primary" />
          <p className="text-muted-foreground font-medium animate-pulse">Cargando visualización de datos...</p>
        </div>
      </div>
    );
  }

  if (error || !config) {
    return (
      <div className="flex h-screen w-full flex-col items-center justify-center bg-slate-50 dark:bg-slate-950 p-6">
        <div className="max-w-md w-full">
          <Alert variant="destructive" className="bg-red-500/10 border-red-500/50">
            <AlertCircle className="h-5 w-5 text-red-500" />
            <AlertTitle className="text-red-600 dark:text-red-400 font-bold ml-2">Enlace no disponible</AlertTitle>
            <AlertDescription className="text-red-600/90 dark:text-red-400/90 ml-2 mt-2">
              {error}
            </AlertDescription>
          </Alert>
          <div className="mt-8 flex justify-center">
            <Link to="/">
              <Button variant="outline" className="gap-2">
                <ArrowLeft className="h-4 w-4" />
                Deseo iniciar sesión
              </Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const { view_name } = config;

  const handleResetFilters = () => {
    setActiveFilters({});
    setResetKey((prev) => prev + 1);
  };

  // We render the component wrapping in a div that occupies the full viewport,
  // since it's outside the DashboardLayout.
  const renderView = () => {
    const props = { isSharedView: true, initialFilters: activeFilters };
    switch (view_name) {
      case "historico-gpon":
        return <HistoricoGpon {...props} key={`historico-gpon-${resetKey}`} />;
      case "inicio":
        return <Index {...props} key={`inicio-${resetKey}`} />;
      case "gpon-actual":
        return <GponActual {...props} key={`gpon-actual-${resetKey}`} />;
      case "plan-construido":
        return <PlanConstruido {...props} key={`plan-construido-${resetKey}`} />;
      case "olt-resumen":
        return <OltResumen {...props} key={`olt-resumen-${resetKey}`} />;
      case "olt-construccion":
        return <OltConstruccion {...props} key={`olt-construccion-${resetKey}`} />;
      case "olt-cambio-tecnologia":
        return <OltCambioTecnologia {...props} key={`olt-cambio-tecnologia-${resetKey}`} />;
      default:
        return (
           <div className="p-8 text-center bg-white dark:bg-slate-900 rounded-lg shadow mt-10">
              <h2 className="text-xl font-bold mb-2">Vista no soportada</h2>
              <p className="text-muted-foreground">La vista solicitada no está configurada para vista pública.</p>
           </div>
        );
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 overflow-x-hidden">
      {/* Opcional: Una pequeña barra superior para informar que es una vista de solo lectura */}
      <div className="bg-slate-900 text-white text-xs py-2 px-4 flex justify-between items-center opacity-80 z-50 relative">
         <span className="font-semibold flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            Visualización de Datos - Modo Solo Lectura
         </span>
         <div className="flex items-center gap-4">
           <span className="text-slate-400 hidden md:inline-block">No requieres inicio de sesión para ver este panel</span>
           <button
             onClick={handleResetFilters}
             className="flex items-center gap-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 px-3 py-1.5 rounded-lg transition-all text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-slate-500 hover:text-white shadow-sm"
             aria-label="Restablecer filtros"
           >
             <RotateCcw className="h-3.5 w-3.5 text-purple-400" />
             <span>Restablecer Filtros</span>
           </button>
           <button
             onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
             className="flex items-center gap-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 px-3 py-1.5 rounded-lg transition-all text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-slate-500 hover:text-white shadow-sm"
             aria-label="Alternar tema"
           >
             {theme === "dark" ? (
               <>
                 <Sun className="h-4 w-4 text-amber-400 animate-pulse" />
                 <span>Modo Claro</span>
               </>
             ) : (
               <>
                 <Moon className="h-4 w-4 text-indigo-300" />
                 <span>Modo Oscuro</span>
               </>
             )}
           </button>
         </div>
      </div>
      
      {/* Contenedor principal de la gráfica */}
      <div className="w-full">
         {renderView()}
      </div>
    </div>
  );
};

export default SharedView;
