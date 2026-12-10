import { useState, useMemo, useEffect, lazy, Suspense } from "react";
import { usePortalTarget } from "@/hooks/usePortalTarget";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Box } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { createPortal } from "react-dom";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuCheckboxItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from "recharts";
import { Server, Cable, Award, ArrowUp, ArrowDown, RotateCcw, ChevronDown, Maximize, FileText, Cpu, Filter, Search, Check, ArrowRight } from "lucide-react";


import { Button } from "@/components/ui/button";
import { ShareButton } from "@/components/ShareButton";
import { normalizeRegion } from "@/lib/data-utils";

const VenezuelaMap = lazy(() => import("@/components/VenezuelaMap"));

const PIE_COLORS = [
  "hsl(199, 89%, 48%)", // Light Blue (same as GPON esforzo propio)
  "hsl(271, 91%, 65%)", // Purple
  "hsl(295, 70%, 50%)", // Fuchsia
  "hsl(199, 89%, 48%)", // Light Blue
  "hsl(340, 70%, 50%)", // Pink/Fuchsia Dark
  "hsl(280, 65%, 55%)", // Deep Purple
  "hsl(230, 70%, 50%)", // Royal Blue
];

const CircularProgress = ({
  value,
  total,
  title,
  color,
  onClick,
  isActive = true,
}: {
  value: number;
  total: number;
  title: string;
  color: string;
  onClick?: () => void;
  isActive?: boolean;
}) => {
  const percentage = total > 0 ? Math.min(100, Math.round((value / total) * 100)) : 0;
  const radius = 70;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (percentage / 100) * circumference;

  return (
    <div
      onClick={onClick}
      className={`flex flex-col items-center justify-center p-2 transition-all duration-300 ${
        isActive ? "opacity-100" : "opacity-40"
      } ${onClick ? "cursor-pointer" : ""}`}
    >
      <div className="relative w-44 h-44 flex items-center justify-center">
        {/* Background circle */}
        <svg className="w-full h-full transform -rotate-90">
          <circle
            cx="88"
            cy="88"
            r={radius}
            stroke="currentColor"
            strokeWidth="12"
            fill="transparent"
            className="text-slate-100 dark:text-slate-800"
          />
          {/* Progress circle */}
          <circle
            cx="88"
            cy="88"
            r={radius}
            stroke={color}
            strokeWidth="12"
            fill="transparent"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            strokeLinecap="round"
            className="transition-all duration-1000 ease-out"
          />
        </svg>
        <div className="absolute flex flex-col items-center justify-center">
          <span className="text-3xl font-extrabold text-slate-900 dark:text-white" style={{ color }}>
            {percentage}%
          </span>
        </div>
      </div>
      <div className="mt-3 text-center">
        <p className="text-sm font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">{title}</p>
        <p className="text-xl font-extrabold text-slate-900 dark:text-slate-100 mt-1">
          {value.toLocaleString()} <span className="text-sm font-normal text-muted-foreground">equipos</span>
        </p>
      </div>
    </div>
  );
};

const parseYearFromValue = (val: any): string | null => {
  if (!val) return null;
  const d = String(val).trim();
  if (/^\d+$/.test(d)) {
    // Excel serial number
    const serial = parseInt(d, 10);
    if (serial > 30000 && serial < 60000) {
      const utc_days = Math.floor(serial - 25569);
      const date_info = new Date(utc_days * 86400 * 1000);
      if (!isNaN(date_info.getTime())) {
        return String(date_info.getFullYear());
      }
    }
  }
  // Try matching 4-digit year at the end (e.g. DD/MM/YYYY)
  const matchEnd = d.match(/(\d{4})$/);
  if (matchEnd) return matchEnd[1];
  
  // Try matching 4-digit year at the beginning (e.g. YYYY-MM-DD)
  const matchStart = d.match(/^(\d{4})/);
  if (matchStart) return matchStart[1];

  // Fallback regex match for any 4 digits
  const matchAny = d.match(/(\d{4})/);
  if (matchAny) return matchAny[1];

  return null;
};

const getStatusTheme = (status: string) => {
  return {
    badgeClass: "bg-slate-100 text-slate-900 border-slate-200/50 dark:bg-slate-800/80 dark:text-white dark:border-slate-700/50",
    dotClass: "bg-slate-500 dark:bg-slate-300",
    textColor: "text-purple-600 dark:text-purple-400",
    progressBg: "[&>div]:bg-purple-500"
  };
};

const getStatusBadge = (status: string) => {
  const theme = getStatusTheme(status);
  return (
    <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold tracking-wider border ${theme.badgeClass}`}>
      <span className={`w-1.5 h-1.5 rounded-full animate-pulse ${theme.dotClass}`}></span>
      {status || "PENDIENTE"}
    </span>
  );
};

interface OltResumenProps {
  isSharedView?: boolean;
  initialFilters?: {
    region?: string;
    estado?: string;
    anio?: string;
  };
}

const OltResumen = ({ isSharedView = false, initialFilters }: OltResumenProps = {}) => {
  const [filterRegion, setFilterRegion] = useState<string>(initialFilters?.region || "all");
  const [filterEstado, setFilterEstado] = useState<string>(initialFilters?.estado || "all");
  const [filterAnio, setFilterAnio] = useState<string>(initialFilters?.anio || "all");
  const [filterEstatus, setFilterEstatus] = useState<string[]>([]);
  const [filterPlan100, setFilterPlan100] = useState<boolean>(false);
  const [filterProveedor, setFilterProveedor] = useState<string | null>(null);
  const [chartFilterRegion, setChartFilterRegion] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [mapResetKey, setMapResetKey] = useState<number>(0);
  const [searchCentral, setSearchCentral] = useState("");

  const { data: rawData = [], isLoading } = useQuery({
    queryKey: ["avance_olt"],
    queryFn: async () => {
      const response = await fetch("/api/olt");
      if (!response.ok) throw new Error("Error al obtener datos de OLT");
      return await response.json();
    },
  });

  // Extract year and normalize region/estado
  const withYear = useMemo(() => rawData.map((r: any) => {
    const rawInst = r.fecha_de_instalacion_real_estimada || r.fecha_instalacion_real_estimada;
    const anio = parseYearFromValue(rawInst);
    const region = r.region ? normalizeRegion(r.region) : null;
    const estado = r.estado ? String(r.estado).trim().toUpperCase() : null;
    const estatus_olt = r.estatus_olt ? String(r.estatus_olt).trim().toUpperCase() : null;
    return { ...r, anio, region, estado, estatus_olt };
  }), [rawData]);

  const regiones = useMemo(() => [...new Set(withYear.map((r: any) => r.region).filter(Boolean))].sort() as string[], [withYear]);
  const anios = useMemo(() => [...new Set(withYear.map((r: any) => r.anio).filter(Boolean))].sort() as string[], [withYear]);
  const estadosForFilter = useMemo(() => {
    const all = [...new Set(withYear.map((r: any) => r.estado).filter(Boolean))].sort() as string[];
    if (filterRegion === "all") return all;
    return all.filter((e: string) => 
      withYear.some((r: any) => r.region === filterRegion && r.estado === e)
    );
  }, [withYear, filterRegion]);

  const estatusList = useMemo(() => {
    return [...new Set(withYear.map((r: any) => r.estatus_olt).filter(Boolean))].sort() as string[];
  }, [withYear]);

  // Auto reset selection
  useEffect(() => {
    if (filterEstado !== "all" && !estadosForFilter.includes(filterEstado)) {
      setFilterEstado("all");
    }
  }, [estadosForFilter, filterEstado]);

  const handleResetFilters = () => {
    setFilterRegion("all");
    setFilterEstado("all");
    setFilterAnio("all");
    setFilterEstatus([]);
    setFilterPlan100(false);
    setFilterProveedor(null);
    setChartFilterRegion(null);
    setSearchCentral("");
    setMapResetKey((prev) => prev + 1);
    resetPage();
  };

  const hasCentralFilters = searchCentral !== "" || filterEstatus.length > 0 || filterPlan100;

  const handleResetCentralFilters = () => {
    setSearchCentral("");
    setFilterEstatus([]);
    setFilterPlan100(false);
  };




  // Apply dropdown filters only (ignores chart click filter)
  const filteredNoChart = useMemo(() => {
    return withYear.filter((r: any) => {
      if (filterRegion !== "all" && r.region !== filterRegion) return false;
      if (filterEstado !== "all" && r.estado !== filterEstado) return false;
      if (filterAnio !== "all" && r.anio !== filterAnio) return false;
      return true;
    });
  }, [withYear, filterRegion, filterEstado, filterAnio]);

  const filteredNoChartAll = useMemo(() => {
    return filteredNoChart.filter((r: any) => {
      if (filterProveedor) {
        const raw = r.proveedor_original || "Sin Proveedor";
        const prov = raw === "Sin Proveedor" ? raw : String(raw).trim().toUpperCase();
        if (prov !== filterProveedor) return false;
      }
      return true;
    });
  }, [filteredNoChart, filterProveedor]);

  const filtered = useMemo(() => {
    return filteredNoChart.filter((r: any) => {
      if (chartFilterRegion && r.region !== chartFilterRegion) return false;
      return true;
    });
  }, [filteredNoChart, chartFilterRegion]);

  const filteredAll = useMemo(() => {
    return filtered.filter((r: any) => {
      if (filterProveedor) {
        const raw = r.proveedor_original || "Sin Proveedor";
        const prov = raw === "Sin Proveedor" ? raw : String(raw).trim().toUpperCase();
        if (prov !== filterProveedor) return false;
      }
      return true;
    });
  }, [filtered, filterProveedor]);

  const filteredCentrales = useMemo(() => {
    return filteredAll.filter((r: any) => {
      if (searchCentral && !(r.nombre_central || "").toLowerCase().includes(searchCentral.toLowerCase())) return false;
      if (filterEstatus.length > 0 && (!r.estatus_olt || !filterEstatus.includes(r.estatus_olt))) return false;
      if (filterPlan100 && String(r.plan_100).toUpperCase() !== "SI") return false;
      return true;
    }).map((r: any) => ({
      ...r,
      nombre_central: r.nombre_central ? String(r.nombre_central).toUpperCase() : null,
      region: r.region ? String(r.region).toUpperCase() : null,
      estado: r.estado ? String(r.estado).toUpperCase() : null,
      proveedor_original: r.proveedor_original ? String(r.proveedor_original).toUpperCase() : null,
      modelo_original: r.modelo_original ? String(r.modelo_original).toUpperCase() : null,
      proveedor_actual: r.proveedor_actual ? String(r.proveedor_actual).toUpperCase() : null,
      modelo_actual: r.modelo_actual ? String(r.modelo_actual).toUpperCase() : null,
      estatus_olt: r.estatus_olt ? String(r.estatus_olt).toUpperCase() : null,
    }));
  }, [filteredAll, searchCentral, filterEstatus, filterPlan100]);

  // KPIs
  const totalOlt = useMemo(() => filteredCentrales.reduce((s: number, r: any) => s + (Number(r.cantidad_olt) || 0), 0), [filteredCentrales]);
  const totalPuertos = useMemo(() => filteredCentrales.reduce((s: number, r: any) => s + (Number(r.puertos) || 0), 0), [filteredCentrales]);
  const totalPlan100 = useMemo(() => filteredCentrales.filter((r: any) => String(r.plan_100).toUpperCase() === "SI").reduce((s: number, r: any) => s + (Number(r.cantidad_olt) || 0), 0), [filteredCentrales]);

  // OLT por Región (Ignora el filtro de gráfico propio para permitir interactividad de selección)
  const porRegion = useMemo(() => {
    const map: Record<string, number> = {};
    filteredNoChartAll.forEach((r: any) => { if (r.region) map[r.region] = (map[r.region] || 0) + (Number(r.cantidad_olt) || 0); });
    return Object.entries(map).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
  }, [filteredNoChartAll]);

  // OLT por Estado
  const porEstado = useMemo(() => {
    const map: Record<string, number> = {};
    withYear.forEach((r: any) => {
      // Ignore filterEstado here so the map always shows all states filtered by other criteria
      if (filterRegion !== "all" && r.region !== filterRegion) return;
      if (filterAnio !== "all" && r.anio !== filterAnio) return;
      if (chartFilterRegion && r.region !== chartFilterRegion) return;
      if (filterProveedor && r.proveedor_original !== filterProveedor) return;

      if (r.estado) map[r.estado] = (map[r.estado] || 0) + (Number(r.cantidad_olt) || 0);
    });
    return Object.entries(map).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
  }, [withYear, filterRegion, filterAnio, chartFilterRegion, filterProveedor]);

  // Distribución por Proveedor
  const porProveedor = useMemo(() => {
    const map: Record<string, number> = {};
    filtered.forEach((r: any) => {
      const raw = r.proveedor_original || "Sin Proveedor";
      const prov = raw === "Sin Proveedor" ? raw : String(raw).trim().toUpperCase();
      map[prov] = (map[prov] || 0) + (Number(r.cantidad_olt) || 0);
    });
    const total = Object.values(map).reduce((a, b) => a + b, 0);
    return Object.entries(map)
      .filter(([, v]) => v > 0)
      .map(([name, value]) => ({ name, value, percent: total > 0 ? ((value / total) * 100).toFixed(1) : "0" }))
      .sort((a, b) => b.value - a.value);
  }, [filtered]);

  // no-op kept for compatibility with reset calls
  const resetPage = () => {};

  // Click handler for region bar chart
  const handleRegionClick = (data: any) => {
    if (data?.activeLabel) {
      setChartFilterRegion(prev => prev === data.activeLabel ? null : data.activeLabel);
      resetPage();
    }
  };

  const clearChartFilter = () => { setChartFilterRegion(null); resetPage(); };

  const CustomBarTooltip = ({ active, payload, label }: any) => {
    if (!active || !payload?.length) return null;
    const total = totalOlt || 1;
    return (
      <div className="rounded-lg border bg-background px-3 py-2 text-xs shadow-xl">
        <p className="font-medium">{label}</p>
        <p className="text-muted-foreground">
          {payload[0].value.toLocaleString()} OLT ({((payload[0].value / total) * 100).toFixed(1)}%)
        </p>
      </div>
    );
  };

  const CustomPieTooltip = ({ active, payload }: any) => {
    if (!active || !payload?.length) return null;
    const d = payload[0];
    return (
      <div className="rounded-lg border bg-background px-3 py-2 text-xs shadow-xl">
        <p className="font-medium">{d.name}</p>
        <p className="text-muted-foreground">{d.value.toLocaleString()} OLT ({d.payload.percent}%)</p>
      </div>
    );
  };

  const portalTarget = usePortalTarget("header-actions-portal");

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }
  const headerActions = !isSharedView ? (
    <div className="flex items-center gap-1.5 ml-2" data-html2canvas-ignore="true">
      
      <ShareButton 
        viewName="olt-resumen" 
        filters={{
          region: filterRegion,
          estado: filterEstado,
          anio: filterAnio
        }} 
        className="h-9 px-3 text-xs gap-1.5 bg-white/10 text-white hover:bg-white/20 border border-white/20 shadow-sm transition-colors"
      />
    </div>
  ) : null;

  return (
    <div id="report-content" className="space-y-6 bg-slate-50 dark:bg-gradient-to-br dark:from-slate-900 dark:via-slate-900 dark:to-slate-800 p-6 -m-6 min-h-[calc(100vh-3.5rem)]">
      {portalTarget && createPortal(headerActions, portalTarget)}
      {/* Title + Filters */}
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div data-html2canvas-ignore="true">
          <h1 className="text-2xl font-bold text-foreground">OLT Resumen</h1>
          <p className="text-sm text-muted-foreground">Estadísticas completas de la infraestructura de OLT con todos sus estatus.</p>
        </div>
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 sm:gap-3 w-full md:w-auto mt-4 md:mt-0">
          {!isSharedView && (
            <>
              <div className="col-span-2 sm:col-span-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                <Filter className="h-3.5 w-3.5" />
                Filtros:
              </div>
              <Select value={filterRegion} onValueChange={(v) => { setFilterRegion(v); setFilterEstado("all"); resetPage(); setChartFilterRegion(null); }}>
                <SelectTrigger className="w-full sm:w-[160px] h-9 text-xs"><SelectValue placeholder="Región" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas las Regiones</SelectItem>
                  {regiones.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={filterEstado} onValueChange={(v) => { setFilterEstado(v); resetPage(); }}>
                <SelectTrigger className="w-full sm:w-[160px] h-9 text-xs"><SelectValue placeholder="Estado" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos los Estados</SelectItem>
                  {estadosForFilter.map((e) => (
                    <SelectItem key={e} value={e}>{e}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={filterAnio} onValueChange={(v) => { setFilterAnio(v); resetPage(); }}>
                <SelectTrigger className="w-full sm:w-[140px] h-9 text-xs"><SelectValue placeholder="Año" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos los Años</SelectItem>
                  {anios.map((a) => <SelectItem key={a} value={a}>{a}</SelectItem>)}
                </SelectContent>
              </Select>
              {chartFilterRegion && (
                <div className="col-span-2 sm:col-span-1 flex items-center gap-1.5 bg-amber-500/10 text-amber-600 dark:text-amber-400 px-3 h-9 rounded-md text-xs font-semibold border border-amber-500/20 shadow-sm">
                  <span>Región: {chartFilterRegion}</span>
                  <button 
                    onClick={clearChartFilter} 
                    className="ml-1 hover:text-amber-800 dark:hover:text-amber-200 transition-colors font-bold text-sm"
                  >
                    ×
                  </button>
                </div>
              )}
              {filterAnio !== "all" && (
                <div className="col-span-2 sm:col-span-1 flex items-center gap-1.5 bg-amber-500/10 text-amber-600 dark:text-amber-400 px-3 h-9 rounded-md text-xs font-semibold border border-amber-500/20 shadow-sm">
                  <span>Año: {filterAnio}</span>
                  <button 
                    onClick={() => { setFilterAnio("all"); resetPage(); }} 
                    className="ml-1 hover:text-amber-800 dark:hover:text-amber-200 transition-colors font-bold text-sm"
                  >
                    ×
                  </button>
                </div>
              )}
              {filterEstado !== "all" && (
                <div className="col-span-2 sm:col-span-1 flex items-center gap-1.5 bg-amber-500/10 text-amber-600 dark:text-amber-400 px-3 h-9 rounded-md text-xs font-semibold border border-amber-500/20 shadow-sm">
                  <span>Estado: {filterEstado}</span>
                  <button 
                    onClick={() => { setFilterEstado("all"); resetPage(); }} 
                    className="ml-1 hover:text-amber-800 dark:hover:text-amber-200 transition-colors font-bold text-sm"
                  >
                    ×
                  </button>
                </div>
              )}
              <Button
                variant="ghost"
                size="sm"
                onClick={handleResetFilters}
                className="col-span-2 sm:col-span-1 h-9 px-3 text-xs flex items-center justify-center sm:justify-start gap-1.5 sm:ml-auto bg-purple-500/10 text-purple-600 dark:text-purple-400 hover:bg-purple-500/20 border-none shadow-sm transition-colors"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Restablecer
              </Button>
            </>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/50 shadow-lg overflow-hidden">
          <CardContent className="p-0">
            <div className="p-5 flex items-start justify-between">
              <div>
                <p className="text-slate-500 dark:text-slate-400 text-xs font-medium uppercase tracking-wider">Total Cantidad OLT</p>
                <p className="text-3xl font-bold text-slate-900 dark:text-white mt-1">{totalOlt.toLocaleString()}</p>
              </div>
              <div className="rounded-lg bg-blue-500/10 p-2.5">
                <Server className="h-5 w-5 text-blue-600 dark:text-blue-400" />
              </div>
            </div>
            <div className="h-1 w-full bg-blue-500/30" />
          </CardContent>
        </Card>
        <Card className="bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/50 shadow-lg overflow-hidden">
          <CardContent className="p-0">
            <div className="p-5 flex items-start justify-between">
              <div>
                <p className="text-slate-500 dark:text-slate-400 text-xs font-medium uppercase tracking-wider">Total Puertos Ópticos</p>
                <p className="text-3xl font-bold text-slate-900 dark:text-white mt-1">{totalPuertos.toLocaleString()}</p>
              </div>
              <div className="rounded-lg bg-fuchsia-500/10 p-2.5">
                <Cable className="h-5 w-5 text-fuchsia-600 dark:text-fuchsia-400" />
              </div>
            </div>
            <div className="h-1 w-full bg-fuchsia-500/30" />
          </CardContent>
        </Card>
        <Card className="bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/50 shadow-lg overflow-hidden">
          <CardContent className="p-0">
            <div className="p-5 flex items-start justify-between">
              <div>
                <p className="text-slate-500 dark:text-slate-400 text-xs font-medium uppercase tracking-wider">Total Plan 100</p>
                <p className="text-3xl font-bold text-slate-900 dark:text-white mt-1">{totalPlan100.toLocaleString()}</p>
              </div>
              <div className="rounded-lg bg-purple-500/10 p-2.5">
                <Award className="h-5 w-5 text-purple-600 dark:text-purple-400" />
              </div>
            </div>
            <div className="h-1 w-full bg-purple-500/30" />
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Interactive Map */}
        <Card className="border-border bg-card overflow-hidden lg:col-span-1 flex flex-col">
          <CardHeader className="pb-3 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-lg font-semibold text-foreground flex items-center gap-2">
              Cantidad de OLT por Estado
            </CardTitle>
            {filterEstado !== "all" && (
              <Button
                variant="ghost"
                size="sm"
                onClick={handleResetFilters}
                className="h-7 px-2 text-xs gap-1 bg-purple-500/10 text-purple-600 dark:text-purple-400 hover:bg-purple-500/20 border-none shadow-sm transition-colors"
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </Button>
            )}
          </CardHeader>
          <CardContent className="h-[490px] p-0 relative">
            {porEstado.length === 0 ? (
              <div className="flex items-center justify-center h-full">
                <p className="text-sm text-muted-foreground">Sin datos disponibles</p>
              </div>
            ) : (
              <Suspense fallback={
                <div className="flex items-center justify-center h-full">
                  <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary" />
                </div>
              }>
                <VenezuelaMap
                  data={porEstado}
                  resetKey={mapResetKey}
                  selectedState={filterEstado !== "all" ? filterEstado : undefined}
                  tooltipSuffix="equipos OLT"
                  onStateClick={(stateName: string) => {
                    setFilterEstado((prev) => prev === stateName ? "all" : stateName);
                    resetPage();
                  }}
                />
              </Suspense>
            )}
          </CardContent>
        </Card>

        {/* Detalle por Central */}
        <Card className="border-border bg-card lg:col-span-1 flex flex-col">
          <CardHeader className="pb-3 flex-shrink-0">
            <div className="flex items-center justify-between mb-2">
              <CardTitle className="text-lg font-semibold text-foreground flex items-center gap-2">
                <Server className="h-5 w-5 text-primary" />
                Detalle por Central
              </CardTitle>
              <div className="flex items-center gap-2">
                {hasCentralFilters && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleResetCentralFilters}
                    className="h-7 px-2 text-xs gap-1 bg-purple-500/10 text-purple-600 dark:text-purple-400 hover:bg-purple-500/20 border-none shadow-sm transition-colors"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Reset
                  </Button>
                )}
                <Badge variant="outline" className="font-normal">
                  {filteredCentrales.length} Registros
                </Badge>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row items-center gap-2">
              <div className="relative flex-1 w-full">
                <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                <input
                  type="text"
                  value={searchCentral}
                  onChange={e => setSearchCentral(e.target.value)}
                  placeholder="Buscar central..."
                  className="w-full pl-7 pr-3 py-1.5 h-9 text-xs rounded-md border bg-muted/50 focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" className="h-9 w-full sm:w-[140px] text-xs gap-1.5 justify-between font-normal bg-background border-border text-slate-700 dark:text-slate-200 hover:bg-muted hover:text-slate-900 dark:hover:text-slate-50">
                      <span className="truncate">
                        {filterEstatus.length === 0 || filterEstatus.length === estatusList.length
                          ? "Estatus"
                          : filterEstatus.length === 1
                          ? filterEstatus[0]
                          : `${filterEstatus.length} Estatus`}
                      </span>
                      <ChevronDown className="h-4 w-4 opacity-50 shrink-0" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-56 max-h-80 overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <DropdownMenuLabel className="text-xs">Filtrar por Estatus</DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onClick={(event) => {
                        event.preventDefault();
                        const allSelected = filterEstatus.length === estatusList.length;
                        if (allSelected) {
                          setFilterEstatus([]);
                        } else {
                          setFilterEstatus([...estatusList]);
                        }
                      }}
                      className="text-xs font-medium cursor-pointer flex items-center gap-2 pl-2"
                    >
                      <div className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border transition-colors ${
                        filterEstatus.length === estatusList.length
                          ? "bg-primary border-primary text-primary-foreground"
                          : "border-slate-300 dark:border-slate-700"
                      }`}>
                        {filterEstatus.length === estatusList.length && <Check className="h-3 w-3" />}
                      </div>
                      Seleccionar todo
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    {estatusList.map((e) => {
                      const isChecked = filterEstatus.includes(e);
                      return (
                        <DropdownMenuItem
                          key={e}
                          onClick={(event) => {
                            event.preventDefault();
                            setFilterEstatus((prev) =>
                              prev.includes(e) ? prev.filter((x) => x !== e) : [...prev, e]
                            );
                          }}
                          className="text-xs cursor-pointer flex items-center gap-2 pl-2"
                        >
                          <div className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border transition-colors ${
                            isChecked
                              ? "bg-primary border-primary text-primary-foreground"
                              : "border-slate-300 dark:border-slate-700"
                          }`}>
                            {isChecked && <Check className="h-3 w-3" />}
                          </div>
                          <span>{e}</span>
                        </DropdownMenuItem>
                      );
                    })}
                  </DropdownMenuContent>
                </DropdownMenu>
                <button
                  onClick={() => setFilterPlan100(prev => !prev)}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-md border h-9 px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                    filterPlan100
                      ? "bg-blue-50 border-blue-200 text-blue-700 dark:bg-blue-900/30 dark:border-blue-800 dark:text-blue-300"
                      : "bg-background border-border text-slate-700 dark:text-slate-200 hover:bg-muted hover:text-slate-900 dark:hover:text-slate-50"
                  }`}
                  title="Filtrar por Plan 100"
                >
                  Plan 100
                </button>
                <button
                  onClick={() => setSortDir(d => d === "desc" ? "asc" : "desc")}
                  className="inline-flex items-center justify-center gap-1 rounded-md border h-9 px-3 text-xs font-medium bg-background border-border text-slate-700 dark:text-slate-200 hover:bg-muted hover:text-slate-900 dark:hover:text-slate-50 transition-colors whitespace-nowrap"
                  title="Ordenar"
                >
                  {sortDir === "desc" ? <ArrowDown className="h-4 w-4" /> : <ArrowUp className="h-4 w-4" />}
                </button>
              </div>
            </div>
          </CardHeader>
          <CardContent className="flex-1 p-4 pt-0 overflow-hidden">
            <div className="space-y-3 h-[420px] overflow-y-auto pr-1">
              {filteredCentrales.slice().sort((a: any, b: any) => {
                const pctA = (Number(a.avance) * 100) || 0;
                const pctB = (Number(b.avance) * 100) || 0;
                return sortDir === "desc" ? pctB - pctA : pctA - pctB;
              }).map((olt: any) => {
                const avPct = (Number(olt.avance) * 100) || 0;
                const isReady = avPct >= 100;
                const tarjetas = Number(olt.tarjetas) || 0;
                const tarjetasInsertadas = Number(olt.tarjetas_insertadas) || 0;
                const statusStr = String(olt.estatus_olt || "").toUpperCase();
                const theme = getStatusTheme(statusStr);
                const isUnder100 = avPct < 100;
                const textColor = isUnder100 ? "text-blue-600 dark:text-blue-400" : theme.textColor;
                const progressColor = isUnder100 ? "[&>div]:bg-blue-600 dark:[&>div]:bg-blue-400" : theme.progressBg;

                return (
                  <div key={olt.id} className="group relative p-3.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700/50 hover:shadow-md hover:border-slate-200 dark:hover:border-slate-700 transition-all flex flex-col gap-3">
                    <div className="flex justify-between items-start gap-2">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-baseline gap-1.5 flex-wrap">
                          <h4 className="font-bold text-slate-900 dark:text-slate-100 text-sm truncate" title={olt.nombre_central || "Sin Nombre"}>
                            {olt.nombre_central || "Sin Nombre"}
                          </h4>
                          <span className="text-xs text-slate-500 dark:text-slate-400/80 font-medium shrink-0">
                            ({olt.estado} • {olt.region})
                          </span>
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-2">
                          <div className="flex items-center text-[10px] font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800/50 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700/50 w-fit">
                            <Box className="w-3 h-3 mr-1.5 text-slate-400 dark:text-slate-500" />
                            <span className="font-semibold text-slate-700 dark:text-slate-200">{olt.proveedor_original} {olt.modelo_original}</span>
                            {(olt.proveedor_actual || olt.modelo_actual) && (
                              <>
                                <ArrowRight className="h-3 w-3 mx-1.5 text-slate-400 dark:text-slate-500" />
                                <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                                  {olt.proveedor_actual} {olt.modelo_actual}
                                </span>
                              </>
                            )}
                          </div>
                          
                          {String(olt.plan_100).toUpperCase() === "SI" && (
                            <span className="text-[9px] font-extrabold text-blue-600 dark:text-blue-400 tracking-wider uppercase bg-blue-50 dark:bg-blue-950/30 px-1.5 py-0.5 rounded border border-blue-100/50 dark:border-blue-900/30">
                              PLAN 100
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex-shrink-0">
                        {getStatusBadge(olt.estatus_olt || "EN PROGRESO")}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 dark:bg-slate-900/50 p-2 rounded-lg relative">
                      <div className="flex flex-col">
                        <span className="text-slate-500 dark:text-slate-400 text-[10px] uppercase font-semibold flex items-center gap-1">
                          Equipos OLT
                        </span>
                        <span className="font-medium text-slate-900 dark:text-slate-100 mt-0.5">{olt.cantidad_olt || 0}</span>
                      </div>
                      <div className="flex flex-col">
                        <span className="text-slate-500 dark:text-slate-400 text-[10px] uppercase font-semibold">Tarjetas / Insertadas</span>
                        <div className="flex items-center gap-1 text-slate-900 dark:text-slate-100 font-medium mt-0.5">
                          <Cpu className="h-3 w-3 text-emerald-500" />
                          <span>{tarjetas}</span>
                          <span className="text-slate-400">/</span>
                          <span className="text-emerald-600 dark:text-emerald-400">{tarjetasInsertadas}</span>
                        </div>
                      </div>
                    </div>

                    <div className="mt-auto pt-1">
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                          Progreso de Instalación
                        </span>
                        <span className={`text-xs font-extrabold ${textColor}`}>
                          {avPct}%
                        </span>
                      </div>
                      <Progress value={avPct} className={`h-1.5 ${progressColor}`} />
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Row 2: Bar Región (1/2) + Pie Proveedor (1/2) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Cantidad OLT por Región */}
        <Card className="lg:col-span-1 flex flex-col">
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-base">Cantidad OLT por Región</CardTitle>
            {chartFilterRegion && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setChartFilterRegion(null)}
                className="h-7 px-2 text-xs gap-1 bg-purple-500/10 text-purple-600 dark:text-purple-400 hover:bg-purple-500/20 border-none shadow-sm transition-colors"
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </Button>
            )}
          </CardHeader>
          <CardContent className="flex-1 flex flex-col justify-center min-h-[340px]">
            {porRegion.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-8">Sin datos</p>
            ) : (
              <div style={{ height: 300 }} className="w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={porRegion} margin={{ left: 10, right: 30, top: 20, bottom: 20 }} onClick={handleRegionClick}>
                    <defs>
                      <linearGradient id="barGradientConstruidas" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#7c3aed" stopOpacity={0.8}/>
                        <stop offset="100%" stopColor="#3b82f6" stopOpacity={0.9}/>
                      </linearGradient>
                      <linearGradient id="barGradientConstruidasActive" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#d946ef" stopOpacity={0.9}/>
                        <stop offset="100%" stopColor="#7c3aed" stopOpacity={0.9}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-border/50" />
                    <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 11 }} className="fill-muted-foreground" interval={0} />
                    <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11 }} className="fill-muted-foreground" />
                    <Tooltip content={<CustomBarTooltip />} />
                    <Bar dataKey="value" radius={[4, 4, 0, 0]} cursor="pointer">
                      {porRegion.map((entry, index) => {
                        const isSelected = chartFilterRegion === entry.name;
                        const hasSelection = chartFilterRegion !== null;
                        return (
                          <Cell
                            key={`cell-${index}`}
                            fill={isSelected ? "url(#barGradientConstruidasActive)" : "url(#barGradientConstruidas)"}
                            opacity={hasSelection && !isSelected ? 0.4 : 1}
                            className="transition-all duration-300"
                          />
                        );
                      })}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Distribución por Proveedor */}
        <Card className="lg:col-span-1 flex flex-col">
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-base">Distribución por Proveedor</CardTitle>
            {filterProveedor && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setFilterProveedor(null)}
                className="h-7 px-2 text-xs gap-1 bg-purple-500/10 text-purple-600 dark:text-purple-400 hover:bg-purple-500/20 border-none shadow-sm transition-colors"
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </Button>
            )}
          </CardHeader>
          <CardContent className="flex-1 flex flex-col justify-center min-h-[340px]">
            {porProveedor.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-8">Sin datos</p>
            ) : (
              <div className="flex flex-row flex-wrap items-center justify-evenly gap-6 w-full py-4">
                {porProveedor.map((item, i) => {
                  const total = porProveedor.reduce((sum, d) => sum + d.value, 0);
                  const color = PIE_COLORS[i % PIE_COLORS.length];
                  return (
                    <CircularProgress
                      key={item.name}
                      value={item.value}
                      total={total}
                      title={item.name}
                      color={color}
                      isActive={filterProveedor === null || filterProveedor === item.name}
                      onClick={() => setFilterProveedor(prev => prev === item.name ? null : item.name)}
                    />
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default OltResumen;
