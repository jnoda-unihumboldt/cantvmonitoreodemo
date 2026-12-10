import { useState, useMemo, useEffect, lazy, Suspense, useRef } from "react";
import { usePortalTarget } from "@/hooks/usePortalTarget";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import { createPortal } from "react-dom";

import { Network, Cable, Filter, RotateCcw, MoreHorizontal, Download, ChevronDown, Maximize, FileText } from "lucide-react";


import { Button } from "@/components/ui/button";
import { OdnTable } from "@/components/OdnTable";
import { ShareButton } from "@/components/ShareButton";
import { normalizeRegion as normalizeRegionLocal } from "@/lib/data-utils";

const VenezuelaMap = lazy(() => import("@/components/VenezuelaMap"));

const MODALIDAD_MAP: Record<string, string> = {
  alianzas: "Alianzas",
  "esfuerzos propios": "Esfuerzos Propios",
};

function classifyModalidad(val: string | null): string {
  if (!val) return "Otras Modalidades";
  const low = val.toLowerCase().trim();
  if (low.includes("alianza")) return "Alianzas";
  if (low.includes("esfuerzo") || low.includes("propio"))
    return "Esfuerzos Propios";
  return "Otras Modalidades";
}

const PIE_COLORS = [
  "hsl(211, 85%, 35%)",
  "hsl(271, 91%, 65%)",
  "hsl(295, 70%, 50%)",
];

const MODALIDAD_COLORS: Record<string, string> = {
  Alianzas: "hsl(271, 91%, 65%)",
  "Esfuerzos Propios": "hsl(199, 89%, 48%)",
  "Otras Modalidades": "hsl(325, 90%, 60%)",
};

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
      className={`flex flex-col items-center justify-center p-2 cursor-pointer transition-all duration-300 ${
        isActive ? "opacity-100" : "opacity-40"
      }`}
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
        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">{title}</p>
        <p className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-1">
          {value.toLocaleString()} <span className="text-xs font-normal text-muted-foreground">puertos</span>
        </p>
      </div>
    </div>
  );
};

interface HistoricoGponProps {
  isSharedView?: boolean;
  initialFilters?: {
    region?: string;
    anio?: string;
    estado?: string;
    modalidad?: string;
  };
}

const HistoricoGpon = ({ isSharedView = false, initialFilters }: HistoricoGponProps = {}) => {
  const [filterRegion, setFilterRegion] = useState<string>(initialFilters?.region || "all");
  const [filterAnio, setFilterAnio] = useState<string>(initialFilters?.anio || "all");
  const [filterEstado, setFilterEstado] = useState<string>(initialFilters?.estado || "all");
  const [filterModalidad, setFilterModalidad] = useState<string>(initialFilters?.modalidad || "all");
  const [mapResetKey, setMapResetKey] = useState<number>(0);
  const rowRefs = useRef<Record<string, HTMLTableRowElement | null>>({});

  const { data: rawData = [], isLoading } = useQuery({
    queryKey: ["gpon_historico"],
    queryFn: async () => {
      const response = await fetch("/api/gpon");
      if (!response.ok) {
        throw new Error("Error al obtener datos históricos del servidor");
      }
      const data = await response.json();
      return (data || []).map((r: any) => ({
        ...r,
        region: r.region ? normalizeRegionLocal(r.region) : null,
        estado: r.estado ? String(r.estado).trim().toUpperCase() : null,
      }));
    },
  });

  // Unique values for filters
  const regiones = useMemo(
    () =>
      [...new Set(rawData.map((r: any) => r.region).filter(Boolean))].sort(),
    [rawData],
  );
  const anios = useMemo(
    () =>
      [
        ...new Set(rawData.map((r: any) => r.anio_entrega).filter(Boolean)),
      ].sort() as number[],
    [rawData],
  );

  const estados = useMemo(() => {
    const all = [
      ...new Set(rawData.map((r: any) => r.estado).filter(Boolean)),
    ].sort();
    if (filterRegion === "all") return all;
    return all.filter((e: string) =>
      rawData.some((r: any) => r.region === filterRegion && r.estado === e),
    );
  }, [rawData, filterRegion]);

  // Reset state filter if selected state is not in the new filtered list
  useEffect(() => {
    if (filterEstado !== "all" && !estados.includes(filterEstado)) {
      setFilterEstado("all");
    }
  }, [estados, filterEstado]);

  const handleResetFilters = () => {
    setFilterRegion("all");
    setFilterAnio("all");
    setFilterEstado("all");
    setFilterModalidad("all");
    setMapResetKey((prev) => prev + 1);
  };




  // Filtered data (applied to table and KPIs)
  const filtered = useMemo(() => {
    return rawData.filter((r: any) => {
      if (filterRegion !== "all" && r.region !== filterRegion) return false;
      if (filterAnio !== "all" && String(r.anio_entrega) !== filterAnio)
        return false;
      if (filterEstado !== "all" && r.estado !== filterEstado) return false;
      if (
        filterModalidad !== "all" &&
        classifyModalidad(r.sub_modalidad) !== filterModalidad
      )
        return false;
      return true;
    });
  }, [rawData, filterRegion, filterAnio, filterEstado, filterModalidad]);

  // Data for the ODN Table (ignores the year filter as requested)
  const filteredForTable = useMemo(() => {
    return rawData.filter((r: any) => {
      if (filterRegion !== "all" && r.region !== filterRegion) return false;
      if (filterEstado !== "all" && r.estado !== filterEstado) return false;
      if (
        filterModalidad !== "all" &&
        classifyModalidad(r.sub_modalidad) !== filterModalidad
      )
        return false;
      return true;
    });
  }, [rawData, filterRegion, filterEstado, filterModalidad]);

  // KPIs
  const totalPuertos = useMemo(
    () => {
      if (!Array.isArray(filtered)) return 0;
      return filtered.reduce(
        (sum: number, r: any) => sum + (Number(r.puertos_certificados) || 0),
        0,
      );
    },
    [filtered],
  );
  const totalODN = useMemo(
    () => {
      if (!Array.isArray(filtered)) return 0;
      return new Set(filtered.map((r: any) => r.odn).filter(Boolean)).size;
    },
    [filtered],
  );

  // Puertos por Región (ignores filterRegion to allow other bars to remain clickable)
  const porRegion = useMemo(() => {
    const map: Record<string, number> = {};
    if (!Array.isArray(rawData)) return [];
    rawData.forEach((r: any) => {
      if (filterAnio !== "all" && String(r.anio_entrega) !== filterAnio) return;
      if (filterEstado !== "all" && r.estado !== filterEstado) return;
      if (
        filterModalidad !== "all" &&
        classifyModalidad(r.sub_modalidad) !== filterModalidad
      )
        return;
      if (r.region)
        map[r.region] = (map[r.region] || 0) + (Number(r.puertos_certificados) || 0);
    });
    return Object.entries(map)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  }, [rawData, filterAnio, filterEstado, filterModalidad]);

  // Puertos por Estado (ignores filterEstado to allow other states to remain clickable and colored)
  const porEstado = useMemo(() => {
    const map: Record<string, number> = {};
    if (!Array.isArray(rawData)) return [];
    rawData.forEach((r: any) => {
      if (filterAnio !== "all" && String(r.anio_entrega) !== filterAnio) return;
      if (filterRegion !== "all" && r.region !== filterRegion) return;
      if (
        filterModalidad !== "all" &&
        classifyModalidad(r.sub_modalidad) !== filterModalidad
      )
        return;
      if (r.estado)
        map[r.estado] = (map[r.estado] || 0) + (Number(r.puertos_certificados) || 0);
    });
    return Object.entries(map)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  }, [rawData, filterAnio, filterRegion, filterModalidad]);

  // Distribución por Modalidad (ignores filterModalidad to remain clickable)
  const porModalidad = useMemo(() => {
    const map: Record<string, number> = {
      Alianzas: 0,
      "Esfuerzos Propios": 0,
      "Otras Modalidades": 0,
    };
    rawData.forEach((r: any) => {
      if (filterAnio !== "all" && String(r.anio_entrega) !== filterAnio) return;
      if (filterRegion !== "all" && r.region !== filterRegion) return;
      if (filterEstado !== "all" && r.estado !== filterEstado) return;
      const cat = classifyModalidad(r.sub_modalidad);
      map[cat] = (map[cat] || 0) + (r.puertos_certificados || 0);
    });
    const total = Object.values(map).reduce((a, b) => a + b, 0);
    return Object.entries(map)
      .filter(([, v]) => v > 0)
      .map(([name, value]) => ({
        name,
        value,
        percent: total > 0 ? ((value / total) * 100).toFixed(1) : "0",
      }));
  }, [rawData, filterAnio, filterRegion, filterEstado]);

  const CustomPieTooltip = ({ active, payload }: any) => {
    if (!active || !payload?.length) return null;
    const d = payload[0];
    return (
      <div className="rounded-lg border bg-background px-3 py-2 text-xs shadow-xl">
        <p className="font-medium">{d.name}</p>
        <p className="text-muted-foreground">
          {d.value.toLocaleString()} puertos ({d.payload.percent}%)
        </p>
      </div>
    );
  };

  const CustomBarTooltip = ({ active, payload, label }: any) => {
    if (!active || !payload?.length) return null;
    const total = totalPuertos || 1;
    return (
      <div className="rounded-lg border bg-background px-3 py-2 text-xs shadow-xl">
        <p className="font-medium">{label}</p>
        <p className="text-muted-foreground">
          {payload[0].value.toLocaleString()} puertos (
          {((payload[0].value / total) * 100).toFixed(1)}%)
        </p>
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
        viewName="historico-gpon" 
        filters={{
          region: filterRegion,
          anio: filterAnio,
          estado: filterEstado,
          modalidad: filterModalidad
        }} 
        className="h-9 px-3 text-xs gap-1.5 bg-white/10 text-white hover:bg-white/20 border border-white/20 shadow-sm transition-colors"
      />
    </div>
  ) : null;

  return (
    <div id="report-content" className="-m-6 min-h-[calc(100vh-3.5rem)] p-6 bg-slate-50 dark:bg-gradient-to-br dark:from-slate-900 dark:via-slate-900 dark:to-slate-800">
      {portalTarget && createPortal(headerActions, portalTarget)}
      {/* Title + Filters */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
        <div data-html2canvas-ignore="true">
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
              Histórico (GPON)
            </h1>
            {filterAnio !== "all" && (
              <div className="bg-purple-500/10 text-purple-600 dark:text-purple-400 px-2 py-0.5 rounded text-xs font-medium">
                Año {filterAnio}
              </div>
            )}
          </div>
          <p className="text-slate-600 dark:text-slate-400 mt-1">
            Resultados acumulados y distribución geográfica de la red GPON.
          </p>
        </div>
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 sm:gap-3 w-full md:w-auto mt-4 md:mt-0">
          {!isSharedView && (
            <>
              <div className="col-span-2 sm:col-span-1 flex items-center gap-1.5 text-xs text-muted-foreground mr-1">
                <Filter className="h-3.5 w-3.5" />
                Filtros:
              </div>
              <Select value={filterRegion} onValueChange={setFilterRegion}>
                <SelectTrigger className="w-full sm:w-[150px] h-9 text-xs">
                  <SelectValue placeholder="Región" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas las Regiones</SelectItem>
                  {regiones.map((r: string) => (
                    <SelectItem key={r} value={r}>
                      {r}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={filterAnio} onValueChange={setFilterAnio}>
                <SelectTrigger className="w-full sm:w-[130px] h-9 text-xs">
                  <SelectValue placeholder="Año" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos los Años</SelectItem>
                  {anios.map((a: number) => (
                    <SelectItem key={a} value={String(a)}>
                      {a}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={filterEstado} onValueChange={setFilterEstado}>
                <SelectTrigger className="w-full sm:w-[150px] h-9 text-xs">
                  <SelectValue placeholder="Estado" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos los Estados</SelectItem>
                  {estados.map((e: string) => (
                    <SelectItem key={e} value={e}>
                      {e}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {filterRegion !== "all" && (
                <div className="col-span-2 sm:col-span-1 flex items-center gap-1.5 bg-amber-500/10 text-amber-600 dark:text-amber-400 px-3 h-9 rounded-md text-xs font-semibold border border-amber-500/20 shadow-sm">
                  <span>Región: {filterRegion}</span>
                  <button 
                    onClick={() => { setFilterRegion("all"); setFilterEstado("all"); }} 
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
                    onClick={() => setFilterEstado("all")} 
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
                className="h-9 px-3 text-xs gap-1.5 bg-purple-500/10 text-purple-600 dark:text-purple-400 hover:bg-purple-500/20 border-none shadow-sm transition-colors"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Restablecer
              </Button>
            </>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-8">
        <Card className="bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/50 shadow-lg overflow-hidden">
          <CardContent className="p-5 flex flex-col justify-between h-full">
            <div>
              <div className="flex items-start justify-between">
                <div className="rounded-lg p-2.5 bg-blue-500/10 text-blue-600 dark:text-blue-400">
                  <Cable className="h-5 w-5" />
                </div>
              </div>
              <p className="text-slate-500 dark:text-slate-400 text-xs font-medium uppercase tracking-wider mt-4">Total Acumulado</p>
              <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">{totalPuertos.toLocaleString()}</p>
              <p className="text-[10px] text-muted-foreground mt-0.5">puertos certificados</p>
            </div>
            <div className="mt-3">
              <div className="h-1 w-12 rounded-full bg-blue-500/30" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/50 shadow-lg overflow-hidden">
          <CardContent className="p-5 flex flex-col justify-between h-full">
            <div>
              <div className="flex items-start justify-between">
                <div className="rounded-lg p-2.5 bg-purple-500/10 text-purple-600 dark:text-purple-400">
                  <Network className="h-5 w-5" />
                </div>
              </div>
              <p className="text-slate-500 dark:text-slate-400 text-xs font-medium uppercase tracking-wider mt-4">Total de ODN</p>
              <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">{totalODN.toLocaleString()}</p>
              <p className="text-[10px] text-muted-foreground mt-0.5">redes ópticas registradas</p>
            </div>
            <div className="mt-3">
              <div className="h-1 w-12 rounded-full bg-purple-500/30" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Puertos por Región - Horizontal Bars */}
        <Card className="overflow-hidden">
          <CardContent className="p-0 relative">
            <div className="p-4 flex items-center justify-between absolute top-0 left-0 w-full z-10 pointer-events-none">
              <h3 className="text-sm font-semibold text-foreground/60 uppercase tracking-wider">
                Puertos por Región
              </h3>
              {filterRegion !== "all" && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setFilterRegion("all")}
                  className="h-7 px-2 text-xs gap-1 bg-purple-500/10 text-purple-600 dark:text-purple-400 hover:bg-purple-500/20 border-none shadow-sm transition-colors pointer-events-auto"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset
                </Button>
              )}
            </div>
            {porRegion.length === 0 ? (
              <div
                style={{ height: 400 }}
                className="flex items-center justify-center p-6"
              >
                <p className="text-sm text-muted-foreground">
                  Sin datos disponibles
                </p>
              </div>
            ) : (
              <div style={{ height: 400, paddingTop: "48px" }}>
                <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={porRegion}
                      layout="vertical"
                      margin={{ left: 0, right: 40, top: 10, bottom: 20 }}
                      onClick={(state) => {
                        if (
                          state &&
                          state.activePayload &&
                          state.activePayload.length > 0
                        ) {
                          const data = state.activePayload[0].payload;
                          if (data && data.name) {
                            setFilterRegion((prev) =>
                              prev === data.name ? "all" : data.name,
                            );
                          }
                        }
                      }}
                      style={{ cursor: "pointer" }}
                    >
                      <defs>
                        <linearGradient id="barGradientHistorico" x1="0" y1="0" x2="1" y2="0">
                          <stop offset="0%" stopColor="#7c3aed" stopOpacity={0.8}/>
                          <stop offset="100%" stopColor="#3b82f6" stopOpacity={0.9}/>
                        </linearGradient>
                        <linearGradient id="barGradientHistoricoActive" x1="0" y1="0" x2="1" y2="0">
                          <stop offset="0%" stopColor="#d946ef" stopOpacity={0.9}/>
                          <stop offset="100%" stopColor="#7c3aed" stopOpacity={0.9}/>
                        </linearGradient>
                      </defs>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        horizontal={false}
                        className="stroke-border/20"
                      />
                      <XAxis type="number" hide />
                      <YAxis
                        dataKey="name"
                        type="category"
                        width={110}
                        tick={{ fontSize: 10 }}
                        axisLine={false}
                        tickLine={false}
                        className="fill-foreground/80 font-medium cursor-pointer"
                      />
                      <Tooltip
                        content={<CustomBarTooltip />}
                        cursor={{ fill: "hsl(var(--muted))", opacity: 0.4 }}
                      />
                      <Bar dataKey="value" radius={[0, 4, 4, 0]} barSize={36}>
                        {porRegion.map((entry: any, index: number) => {
                          const isSelected = filterRegion === entry.name;
                          const hasSelection = filterRegion !== "all";
                          return (
                            <Cell
                              key={`cell-${index}`}
                              fill={isSelected ? "url(#barGradientHistoricoActive)" : "url(#barGradientHistorico)"}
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

        {/* Mapa Interactivo - Puertos por Estado */}
        <Card className="overflow-hidden">
          <CardContent className="p-0 relative">
            <div className="p-4 flex items-center justify-between absolute top-0 left-0 w-full z-10 pointer-events-none">
              <h3 className="text-sm font-semibold text-foreground/60 uppercase tracking-wider">
                Puertos por Estado
              </h3>
              {filterEstado !== "all" && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setFilterEstado("all");
                    setMapResetKey((prev) => prev + 1);
                  }}
                  className="h-7 px-2 text-xs gap-1 bg-purple-500/10 text-purple-600 dark:text-purple-400 hover:bg-purple-500/20 pointer-events-auto backdrop-blur-sm border-none shadow-sm transition-colors"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset
                </Button>
              )}
            </div>
            {porEstado.length === 0 ? (
              <div
                style={{ height: 400 }}
                className="flex items-center justify-center p-6"
              >
                <p className="text-sm text-muted-foreground">
                  Sin datos disponibles
                </p>
              </div>
            ) : (
              <div style={{ height: 400, paddingTop: "40px" }}>
                <Suspense
                  fallback={
                    <div className="flex items-center justify-center h-full">
                      <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary" />
                    </div>
                  }
                >
                  <VenezuelaMap
                    data={porEstado}
                    resetKey={mapResetKey}
                    selectedState={
                      filterEstado !== "all" ? filterEstado : undefined
                    }
                    onStateClick={(stateName) => {
                      setFilterEstado((prev) =>
                        prev === stateName ? "all" : stateName,
                      );
                    }}
                  />
                </Suspense>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Distribución por Modalidad + Puertos por Estado Table */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mt-6">
        {/* Pie Chart - Distribución por Modalidad */}
        <Card className="flex flex-col">
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-base">
              Distribución por Modalidad
            </CardTitle>
            {filterModalidad !== "all" && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setFilterModalidad("all")}
                className="h-7 px-2 text-xs gap-1 bg-purple-500/10 text-purple-600 dark:text-purple-400 hover:bg-purple-500/20 border-none shadow-sm transition-colors"
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </Button>
            )}
          </CardHeader>
          <CardContent className="flex-1 flex flex-col justify-center min-h-[300px]">
            {porModalidad.length === 0 ? (
              <div
                className="flex-1 flex items-center justify-center p-6"
              >
                <p className="text-sm text-muted-foreground">
                  Sin datos disponibles
                </p>
              </div>
            ) : (
              <div className="flex flex-row flex-wrap items-center justify-evenly gap-6 w-full py-4">
                {porModalidad.map((item) => {
                  const isActive =
                    filterModalidad === "all" ||
                    filterModalidad === item.name;
                  const total = porModalidad.reduce((sum, d) => sum + d.value, 0);
                  const color = MODALIDAD_COLORS[item.name] || "hsl(271, 91%, 65%)";
                  return (
                    <CircularProgress
                      key={item.name}
                      value={item.value}
                      total={total}
                      title={item.name}
                      color={color}
                      isActive={isActive}
                      onClick={() =>
                        setFilterModalidad((prev) =>
                          prev === item.name ? "all" : item.name,
                        )
                      }
                    />
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Tabla Puertos por Estado */}
        <Card>
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-base">
              Puertos Certificados por Estado
            </CardTitle>
            {filterEstado !== "all" && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setFilterEstado("all");
                  setMapResetKey((prev) => prev + 1);
                }}
                className="h-7 px-2 text-xs gap-1 bg-purple-500/10 text-purple-600 dark:text-purple-400 hover:bg-purple-500/20 shadow-sm border-none transition-colors"
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </Button>
            )}
          </CardHeader>
          <CardContent>
            {porEstado.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-8">
                Sin datos disponibles
              </p>
            ) : (
              <div className="overflow-auto max-h-[320px] rounded-lg border border-border/50">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-muted/80 backdrop-blur-sm">
                    <tr>
                      <th className="text-left py-2 px-3 font-semibold text-muted-foreground">
                        #
                      </th>
                      <th className="text-left py-2 px-3 font-semibold text-muted-foreground">
                        Estado
                      </th>
                      <th className="text-right py-2 px-3 font-semibold text-muted-foreground">
                        Puertos
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {porEstado.map((item, i) => (
                      <tr
                        key={item.name}
                        ref={(el) => {
                          rowRefs.current[item.name] = el;
                        }}
                        onClick={() =>
                          setFilterEstado(
                            filterEstado === item.name ? "all" : item.name,
                          )
                        }
                        className={`border-t border-border/30 cursor-pointer transition-all duration-200 ${
                          filterEstado === item.name
                            ? "bg-primary/25 border-l-4 border-l-primary shadow-sm"
                            : "hover:bg-muted/30 border-l-4 border-l-transparent"
                        }`}
                      >
                        <td className="py-2.5 px-3 text-muted-foreground font-medium">
                          {i + 1}
                        </td>
                        <td className="py-2.5 px-3 text-foreground font-semibold">
                          {item.name}
                        </td>
                        <td className="py-2.5 px-3 text-right font-bold text-foreground">
                          {item.value.toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="sticky bottom-0 bg-muted/80 backdrop-blur-sm border-t border-border">
                    <tr>
                      <td className="py-2 px-3"></td>
                      <td className="py-2 px-3 font-bold text-foreground">
                        Total
                      </td>
                      <td className="py-2 px-3 text-right font-bold text-primary">
                        {porEstado
                          .reduce((sum, d) => sum + d.value, 0)
                          .toLocaleString()}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="mt-6">
        <OdnTable data={filteredForTable} />
      </div>
    </div>
  );
};

export default HistoricoGpon;
