/* eslint-disable @typescript-eslint/no-explicit-any */
import { useState, useMemo, useEffect, lazy, Suspense } from "react";
import { usePortalTarget } from "@/hooks/usePortalTarget";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
  PieChart, Pie, Cell,
  LineChart, Line, ResponsiveContainer, Tooltip
} from "recharts";
import { createPortal } from "react-dom";

import { ArrowRightLeft, Cpu, Cable, Filter, CheckCircle2, ArrowUp, ArrowDown, RotateCcw, Download, ChevronDown, Maximize, FileText, Box, Search, Server, ArrowRight } from "lucide-react";


import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ShareButton } from "@/components/ShareButton";
import { normalizeRegion } from "@/lib/data-utils";

const VenezuelaMap = lazy(() => import("@/components/VenezuelaMap"));

const PIE_COLORS = [
  "hsl(211, 100%, 50%)", // Blue
  "hsl(271, 91%, 65%)", // Purple
  "hsl(295, 70%, 50%)", // Fuchsia
  "hsl(199, 89%, 48%)", // Light Blue
  "hsl(280, 65%, 55%)", // Deep Purple
  "hsl(350, 75%, 60%)", // Pink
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

// Helpers
const isMigrated = (r: any): boolean => {
  const estatus = String(r.estatus_olt || "").toLowerCase();
  const tieneActual = !!(r.proveedor_actual || r.modelo_actual);
  return estatus.includes("reubicado") || tieneActual;
};

const getYear = (r: any): string | null => {
  const d = r.fecha_aceptacion_migracion;
  if (!d) return null;
  const m = String(d).match(/(\d{4})/);
  return m ? m[1] : null;
};

const getMonthYear = (r: any): string | null => {
  const d = r.fecha_aceptacion_migracion;
  if (!d) return null;
  const s = String(d);
  return s.length >= 7 ? s.substring(0, 7) : null;
};

const normProv = (p: string | null | undefined): string => {
  if (!p) return "Sin Proveedor";
  return String(p).trim().toUpperCase();
};

interface OltCambioTecnologiaProps {
  isSharedView?: boolean;
  initialFilters?: {
    region?: string;
    estado?: string;
  };
}

const OltCambioTecnologia = ({ isSharedView = false, initialFilters }: OltCambioTecnologiaProps = {}) => {
  const [filterRegion, setFilterRegion] = useState<string>(initialFilters?.region || "all");
  const [filterEstado, setFilterEstado] = useState<string>(initialFilters?.estado || "all");
  const [filterProveedor, setFilterProveedor] = useState<string>("all");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [mapResetKey, setMapResetKey] = useState<number>(0);
  const [searchCentral, setSearchCentral] = useState("");
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});

  const { data: rawData = [], isLoading } = useQuery({
    queryKey: ["avance_olt_migracion"],
    queryFn: async () => {
      const res = await fetch("/api/olt");
      if (!res.ok) throw new Error("Error obteniendo datos OLT");
      const data = await res.json();
      return (data || []).map((r: any) => ({
        ...r,
        region: r.region ? normalizeRegion(r.region) : null,
        estado: r.estado ? String(r.estado).trim().toUpperCase() : null,
      }));
    },
  });

  // Only migrated OLTs and normalize region/estado
  const migradas = useMemo(() => rawData.filter(isMigrated).map((r: any) => ({
    ...r,
    region: r.region ? normalizeRegion(r.region) : null,
    estado: r.estado ? String(r.estado).trim().toUpperCase() : null,
  })), [rawData]);

  const regiones = useMemo(
    () => Array.from(new Set(migradas.map((r: any) => r.region).filter(Boolean))).sort() as string[],
    [migradas]
  );
  const estados = useMemo(() => {
    const all = Array.from(new Set(migradas.map((r: any) => r.estado).filter(Boolean))).sort() as string[];
    if (filterRegion === "all") return all;
    return all.filter((e: string) => 
      migradas.some((r: any) => r.region === filterRegion && r.estado === e)
    );
  }, [migradas, filterRegion]);

  // Reset state selection if it's no longer valid for the selected region
  useEffect(() => {
    if (filterEstado !== "all" && !estados.includes(filterEstado)) {
      setFilterEstado("all");
    }
  }, [estados, filterEstado]);

  const handleResetFilters = () => {
    setFilterRegion("all");
    setFilterEstado("all");
    setFilterProveedor("all");
    setMapResetKey((prev) => prev + 1);
  };




  const filtered = useMemo(() => migradas.filter((r: any) => {
    if (filterRegion !== "all" && r.region !== filterRegion) return false;
    if (filterEstado !== "all" && r.estado !== filterEstado) return false;
    if (filterProveedor !== "all" && normProv(r.proveedor_original) !== filterProveedor) return false;
    return true;
  }), [migradas, filterRegion, filterEstado, filterProveedor]);

  // KPIs
  const totalMigradas = filtered.length;
  const totalPuertos = filtered.reduce((s: number, r: any) => s + (Number(r.puertos) || 0), 0);
  const totalTarjetas = filtered.reduce((s: number, r: any) => s + (Number(r.tarjetas) || 0), 0);

  // Chart: By Region (Ignora el filtro de region propio para permitir interactividad de selección)
  const porRegion = useMemo(() => {
    const map: Record<string, number> = {};
    const sourceData = filterEstado !== "all" 
      ? migradas.filter((r: any) => r.estado === filterEstado)
      : migradas;
    sourceData.forEach((r: any) => {
      if (r.region) map[r.region] = (map[r.region] || 0) + 1;
    });
    return Object.entries(map).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
  }, [migradas, filterEstado]);

  // Chart/Map: By Estado
  const porEstado = useMemo(() => {
    const map: Record<string, number> = {};
    rawData.forEach((r: any) => {
      // Ignore filterEstado here so the map shows all states (filtered only by Region if active)
      if (filterRegion !== "all" && r.region !== filterRegion) return;
      if (isMigrated(r) && r.estado) {
        map[r.estado] = (map[r.estado] || 0) + 1;
      }
    });
    return Object.entries(map).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
  }, [rawData, filterRegion]);

  // Chart: By Proveedor (pie)
  const porProveedor = useMemo(() => {
    const map: Record<string, number> = {};
    const sourceData = migradas.filter((r: any) => {
      if (filterRegion !== "all" && r.region !== filterRegion) return false;
      if (filterEstado !== "all" && r.estado !== filterEstado) return false;
      return true;
    });
    sourceData.forEach((r: any) => {
      const p = normProv(r.proveedor_original);
      map[p] = (map[p] || 0) + 1;
    });
    const total = Object.values(map).reduce((a, b) => a + b, 0);
    return Object.entries(map)
      .filter(([, v]) => v > 0)
      .map(([name, value]) => ({ name, value, pct: total > 0 ? ((value / total) * 100).toFixed(1) : "0" }))
      .sort((a, b) => b.value - a.value);
  }, [migradas, filterRegion, filterEstado]);

  // Chart: Timeline
  const timeline = useMemo(() => {
    const map: Record<string, number> = {};
    filtered.forEach((r: any) => {
      const my = getMonthYear(r);
      if (my) map[my] = (map[my] || 0) + 1;
    });
    return Object.entries(map).sort((a, b) => a[0].localeCompare(b[0])).map(([mes, cantidad]) => ({ mes, cantidad }));
  }, [filtered]);

  // Card items: top centrales
  const topCentrales = useMemo(() => {
    return filtered.filter((r: any) => {
      const key = String(r.nombre_central || "Sin Nombre");
      if (searchCentral && !key.toLowerCase().includes(searchCentral.toLowerCase())) return false;
      return true;
    }).map((r: any) => ({
      nombre: String(r.nombre_central || "Sin Nombre").toUpperCase(),
      region: String(r.region || "").toUpperCase(),
      estado: String(r.estado || "").toUpperCase(),
      proveedor_original: normProv(r.proveedor_original).toUpperCase(),
      modelo_original: String(r.modelo_original || "").toUpperCase(),
      proveedor_actual: r.proveedor_actual ? String(r.proveedor_actual).toUpperCase() : null,
      modelo_actual: r.modelo_actual ? String(r.modelo_actual).toUpperCase() : null,
      puertos: Number(r.puertos) || 0,
      tarjetas: Number(r.tarjetas) || 0,
      fecha: r.fecha_aceptacion_migracion || "",
      id: r.id || Math.random().toString() // in case we need a unique key
    }));
  }, [filtered, searchCentral]);

  const groupedCentrales = useMemo(() => {
    const groups = new Map<string, any[]>();
    topCentrales.forEach(c => {
      const key = c.nombre;
      if (!groups.has(key)) {
        groups.set(key, []);
      }
      groups.get(key)!.push(c);
    });

    return Array.from(groups.values()).map(group => {
      const first = group[0];
      const totalPuertos = group.reduce((s, c) => s + c.puertos, 0);
      const totalTarjetas = group.reduce((s, c) => s + c.tarjetas, 0);
      return {
        key: first.nombre,
        first,
        items: group,
        totalPuertos,
        totalTarjetas,
        count: group.length
      };
    }).sort((a, b) => {
      return sortDir === "desc" ? b.totalPuertos - a.totalPuertos : a.totalPuertos - b.totalPuertos;
    });
  }, [topCentrales, sortDir]);

  const CustomPieTooltip = ({ active, payload }: any) => {
    if (!active || !payload?.length) return null;
    const d = payload[0];
    return (
      <div className="rounded-lg border bg-background px-3 py-2 text-xs shadow-xl">
        <p className="font-medium">{d.name}</p>
        <p className="text-muted-foreground">{d.value} OLTs ({d.payload.pct}%)</p>
      </div>
    );
  };

  const portalTarget = usePortalTarget("header-actions-portal");
  const headerActions = !isSharedView ? (
    <div className="flex items-center gap-1.5 ml-2" data-html2canvas-ignore="true">
      
      <ShareButton 
        viewName="olt-cambio-tecnologia" 
        filters={{
          region: filterRegion,
          estado: filterEstado
        }} 
        className="h-9 px-3 text-xs gap-1.5 bg-white/10 text-white hover:bg-white/20 border border-white/20 shadow-sm transition-colors"
      />
    </div>
  ) : null;

  return (
    <div id="report-content" className="-m-6 min-h-[calc(100vh-3.5rem)] p-6 bg-slate-50 dark:bg-gradient-to-br dark:from-slate-900 dark:via-slate-900 dark:to-slate-800">
      {portalTarget && createPortal(headerActions, portalTarget)}
      {/* Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between mb-6">
        <div data-html2canvas-ignore="true">
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
              OLT Cambio de Tecnología
            </h1>
          </div>
          <p className="text-slate-600 dark:text-slate-400 mt-1">
            Equipos OLT reubicados por cambio de tecnología.
          </p>
        </div>
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 sm:gap-3 w-full md:w-auto mt-4 md:mt-0">
          {!isSharedView && (
            <>
              <div className="col-span-2 sm:col-span-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                <Filter className="h-3.5 w-3.5" /> Filtros:
              </div>
              <Select value={filterRegion} onValueChange={(v) => { setFilterRegion(v); setFilterEstado("all"); }}>
                <SelectTrigger className="w-full sm:w-[160px] h-9 text-xs"><SelectValue placeholder="Todas las Regiones" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas las Regiones</SelectItem>
                  {regiones.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={filterEstado} onValueChange={setFilterEstado}>
                <SelectTrigger className="w-full sm:w-[160px] h-9 text-xs"><SelectValue placeholder="Todos los Estados" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos los Estados</SelectItem>
                  {estados.map((e) => (
                    <SelectItem key={e} value={e}>{e}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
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
              {filterProveedor !== "all" && (
                <div className="col-span-2 sm:col-span-1 flex items-center gap-1.5 bg-amber-500/10 text-amber-600 dark:text-amber-400 px-3 h-9 rounded-md text-xs font-semibold border border-amber-500/20 shadow-sm">
                  <span>Proveedor: {filterProveedor}</span>
                  <button 
                    onClick={() => setFilterProveedor("all")} 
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

      {isLoading ? (
        <div className="flex items-center justify-center py-24">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
        </div>
      ) : (
        <>
          {/* KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
            <Card className="bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/50 shadow-lg overflow-hidden">
              <CardContent className="p-0">
                <div className="p-5 flex items-start justify-between">
                  <div>
                    <p className="text-slate-500 dark:text-slate-400 text-xs font-medium uppercase tracking-wider">Total OLTs Cambio Tecnología</p>
                    <p className="text-3xl font-bold text-slate-900 dark:text-white mt-1">{totalMigradas}</p>
                  </div>
                  <div className="rounded-lg bg-fuchsia-500/10 p-2.5">
                    <CheckCircle2 className="h-5 w-5 text-fuchsia-600 dark:text-fuchsia-400" />
                  </div>
                </div>
                <div className="h-1 w-full bg-fuchsia-500/30" />
              </CardContent>
            </Card>
            <Card className="bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/50 shadow-lg overflow-hidden">
              <CardContent className="p-0">
                <div className="p-5 flex items-start justify-between">
                  <div>
                    <p className="text-slate-500 dark:text-slate-400 text-xs font-medium uppercase tracking-wider">Puertos Migrados</p>
                    <p className="text-3xl font-bold text-slate-900 dark:text-white mt-1">{totalPuertos.toLocaleString()}</p>
                  </div>
                  <div className="rounded-lg bg-blue-500/10 p-2.5">
                    <Cable className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                  </div>
                </div>
                <div className="h-1 w-full bg-blue-500/30" />
              </CardContent>
            </Card>
          </div>

          {/* Charts Row 1: Map + Detalle por Central */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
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
                      onStateClick={(stateName: string) => {
                        setFilterEstado((prev) => prev === stateName ? "all" : stateName);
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
                  <Badge variant="outline" className="font-normal">
                    {topCentrales.length} Equipos ({groupedCentrales.length} Centrales)
                  </Badge>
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
                    <button
                      onClick={() => setSortDir(d => d === "desc" ? "asc" : "desc")}
                      className="inline-flex items-center justify-center gap-1 rounded-md border h-9 px-3 text-xs font-medium text-muted-foreground hover:bg-muted transition-colors whitespace-nowrap"
                      title="Ordenar"
                    >
                      {sortDir === "desc" ? <ArrowDown className="h-4 w-4" /> : <ArrowUp className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="flex-1 p-4 pt-0 overflow-hidden">
                <div className="space-y-3 h-[420px] overflow-y-auto pr-2 scrollbar-thin scrollbar-thumb-slate-300 dark:scrollbar-thumb-slate-600">
                  {groupedCentrales.map((group, i) => {
                    const c = group.first;
                    const isExpanded = expandedGroups[group.key];
                    const hasMultiple = group.count > 1;

                    return (
                      <div key={group.key || i} className="flex flex-col gap-2">
                        {/* Group Header / Main Item */}
                        <div 
                          className={`group relative p-4 rounded-xl bg-white dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/50 hover:shadow-md hover:border-primary/40 transition-all duration-300 flex flex-col sm:flex-row sm:items-center gap-4 overflow-hidden ${hasMultiple ? "cursor-pointer" : ""}`}
                          onClick={() => {
                            if (hasMultiple) {
                              setExpandedGroups(prev => ({ ...prev, [group.key]: !prev[group.key] }));
                            }
                          }}
                        >
                          {/* Left color bar */}
                          <div className="absolute left-0 top-0 bottom-0 w-1 bg-gradient-to-b from-primary/60 to-purple-500/60 opacity-0 group-hover:opacity-100 transition-opacity" />
                          
                          {/* Icon */}
                          <div className="hidden sm:flex h-10 w-10 rounded-full bg-primary/10 items-center justify-center shrink-0 group-hover:scale-110 transition-transform duration-300">
                            <Server className="h-5 w-5 text-primary" />
                          </div>

                          {/* Titulo y Geo */}
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap mb-1.5">
                              <span className="text-base font-bold text-slate-900 dark:text-white group-hover:text-primary transition-colors">{c.nombre || "Sin Nombre"}</span>
                              <Badge 
                                variant="outline" 
                                className="text-[10px] uppercase tracking-wider font-bold border-slate-300 dark:border-slate-600 bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 ml-1"
                              >
                                {c.estado}
                              </Badge>
                              <span className="text-xs text-slate-700 dark:text-slate-300 font-semibold hidden md:inline-block">({c.region})</span>
                            </div>
                            
                            <div className="flex flex-wrap items-center gap-2 mt-1.5">
                              {!hasMultiple && (
                                <div className="flex items-center text-[10px] font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800/50 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700/50">
                                  <Box className="w-3 h-3 mr-1.5 text-slate-400 dark:text-slate-500" />
                                  <span className="font-semibold text-slate-700 dark:text-slate-200">{c.proveedor_original} {c.modelo_original}</span>
                                  {(c.proveedor_actual || c.modelo_actual) && (
                                    <>
                                      <ArrowRight className="h-3 w-3 mx-1.5 text-slate-400 dark:text-slate-500" />
                                      <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                                        {c.proveedor_actual} {c.modelo_actual}
                                      </span>
                                    </>
                                  )}
                                </div>
                              )}
                              {hasMultiple && (
                                <div className="text-[11px] flex items-center gap-1.5 text-muted-foreground font-medium mt-0.5">
                                  <span className="flex items-center gap-1"><Box className="w-3 h-3" /> Múltiples equipos agrupados</span>
                                  <span className="text-primary font-bold ml-1">{isExpanded ? "(Click para ocultar detalles)" : "(Click para expandir detalles)"}</span>
                                </div>
                              )}
                            </div>
                          </div>

                          {/* Info extra */}
                          <div className="flex items-center gap-4 sm:justify-end shrink-0 mt-3 sm:mt-0 bg-slate-50 dark:bg-slate-900/60 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 group-hover:bg-primary/5 transition-colors duration-300">
                             <div className="text-center px-1">
                               <span className="text-base font-extrabold text-primary block leading-none">{group.count}</span>
                               <span className="text-[10px] text-slate-600 dark:text-slate-300 font-bold uppercase tracking-wider mt-1 block">Equipos</span>
                             </div>
                             <div className="w-px h-6 bg-slate-300 dark:bg-slate-700" />
                             <div className="text-center px-1">
                               <span className="text-base font-extrabold text-blue-600 dark:text-blue-400 block leading-none">{group.totalPuertos.toLocaleString()}</span>
                               <span className="text-[10px] text-slate-600 dark:text-slate-300 font-bold uppercase tracking-wider mt-1 block">Puertos</span>
                             </div>
                             <div className="w-px h-6 bg-slate-300 dark:bg-slate-700" />
                             <div className="text-center px-1">
                               <span className="text-base font-extrabold text-fuchsia-600 dark:text-fuchsia-400 block leading-none">{group.totalTarjetas.toLocaleString()}</span>
                               <span className="text-[10px] text-slate-600 dark:text-slate-300 font-bold uppercase tracking-wider mt-1 block">Tarjetas</span>
                             </div>
                             {hasMultiple && (
                               <div className="ml-2 pl-2 border-l border-slate-300 dark:border-slate-700 flex items-center justify-center">
                                 <div className={`p-1 rounded-md transition-colors ${isExpanded ? 'bg-primary text-white' : 'bg-primary/10 text-primary group-hover:bg-primary/20'}`}>
                                   <ChevronDown className={`h-4 w-4 transition-transform ${isExpanded ? "rotate-180" : ""}`} />
                                 </div>
                               </div>
                             )}
                          </div>
                        </div>
                        
                        {/* Expanded Items */}
                        {isExpanded && hasMultiple && (
                          <div className="ml-4 sm:ml-12 pl-4 border-l-2 border-primary/20 space-y-2 flex flex-col mt-1">
                            {group.items.map((item, idx) => (
                              <div key={item.id || idx} className="bg-white dark:bg-slate-800/30 p-3 rounded-lg border border-slate-200 dark:border-slate-700/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm hover:border-primary/30 transition-colors">
                                <div className="flex items-center text-[10px] font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800/50 px-2 py-1 rounded border border-slate-200 dark:border-slate-700/50 flex-wrap">
                                  <Box className="w-3.5 h-3.5 mr-1.5 text-slate-400 dark:text-slate-500 shrink-0" />
                                  <span className="font-semibold text-slate-700 dark:text-slate-200">{item.proveedor_original} {item.modelo_original}</span>
                                  {(item.proveedor_actual || item.modelo_actual) && (
                                    <>
                                      <ArrowRight className="h-3.5 w-3.5 mx-2 text-slate-400 dark:text-slate-500 shrink-0" />
                                      <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                                        {item.proveedor_actual} {item.modelo_actual}
                                      </span>
                                    </>
                                  )}
                                </div>
                                <div className="flex items-center gap-3 bg-slate-50 dark:bg-slate-900/40 px-3 py-1.5 rounded-md shrink-0">
                                  <div className="text-center">
                                    <span className="text-sm font-bold text-blue-600 dark:text-blue-400">{item.puertos.toLocaleString()}</span>
                                    <span className="text-[9px] text-slate-500 ml-1 font-semibold uppercase">Puertos</span>
                                  </div>
                                  <div className="w-px h-4 bg-slate-300 dark:bg-slate-700" />
                                  <div className="text-center">
                                    <span className="text-sm font-bold text-fuchsia-600 dark:text-fuchsia-400">{item.tarjetas.toLocaleString()}</span>
                                    <span className="text-[9px] text-slate-500 ml-1 font-semibold uppercase">Tarjetas</span>
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Charts Row 2: Region + Proveedor */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
            <Card className="lg:col-span-1 flex flex-col">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-base font-semibold">OLTs por Región</CardTitle>
                {filterRegion !== "all" && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => { setFilterRegion("all"); setFilterEstado("all"); }}
                    className="h-7 px-2 text-xs gap-1 bg-purple-500/10 text-purple-600 dark:text-purple-400 hover:bg-purple-500/20 border-none shadow-sm transition-colors"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Reset
                  </Button>
                )}
              </CardHeader>
              <CardContent className="flex-1 flex flex-col justify-center min-h-[340px]">
                <ChartContainer config={{ value: { label: "OLTs", color: "hsl(211, 100%, 50%)" } }} className="h-[300px] w-full">
                  <BarChart 
                    data={porRegion} 
                    margin={{ top: 20, right: 10, left: -20, bottom: 5 }}
                    onClick={(state) => {
                      if (state && state.activePayload && state.activePayload.length > 0) {
                        const clickedRegion = state.activePayload[0].payload.name;
                        setFilterRegion(prev => prev === clickedRegion ? "all" : clickedRegion);
                        setFilterEstado("all");
                      }
                    }}
                  >
                    <defs>
                      <linearGradient id="barGradientMigracion" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#7c3aed" stopOpacity={0.8}/>
                        <stop offset="100%" stopColor="#3b82f6" stopOpacity={0.9}/>
                      </linearGradient>
                      <linearGradient id="barGradientMigracionActive" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#d946ef" stopOpacity={0.9}/>
                        <stop offset="100%" stopColor="#7c3aed" stopOpacity={0.9}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-border/50" />
                    <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 11 }} className="fill-muted-foreground" interval={0} />
                    <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11 }} className="fill-muted-foreground" />
                    <ChartTooltip content={<ChartTooltipContent />} />
                    <Bar dataKey="value" radius={[4, 4, 0, 0]} cursor="pointer">
                      {porRegion.map((entry, index) => {
                        const isSelected = filterRegion === entry.name;
                        const hasSelection = filterRegion !== "all";
                        return (
                          <Cell 
                            key={`cell-${index}`} 
                            fill={isSelected ? "url(#barGradientMigracionActive)" : "url(#barGradientMigracion)"}
                            opacity={hasSelection && !isSelected ? 0.4 : 1}
                            className="transition-all duration-300"
                          />
                        );
                      })}
                    </Bar>
                  </BarChart>
                </ChartContainer>
              </CardContent>
            </Card>

            <Card className="lg:col-span-1 flex flex-col">
              <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
                <CardTitle className="text-base font-semibold">Distribución por Proveedor</CardTitle>
                {filterProveedor !== "all" && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setFilterProveedor("all")}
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
                      const total = porProveedor.reduce((sum, d) => sum + Number(d.value), 0);
                      const color = PIE_COLORS[i % PIE_COLORS.length];
                      const isItemActive = filterProveedor === "all" || filterProveedor === item.name;
                      return (
                        <CircularProgress
                          key={item.name}
                          value={item.value}
                          total={total}
                          title={item.name}
                          color={color}
                          onClick={() => setFilterProveedor(prev => prev === item.name ? "all" : item.name)}
                          isActive={isItemActive}
                        />
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Row 3: Timeline */}
          {timeline.length > 0 && (
            <Card className="mb-6">
              <CardHeader className="pb-2"><CardTitle className="text-base font-semibold">Línea de Tiempo de Cambios</CardTitle></CardHeader>
              <CardContent>
                <ChartContainer config={{ cantidad: { label: "OLTs", color: "hsl(var(--primary))" } }} className="h-[220px] w-full">
                  <LineChart data={timeline} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="mes" tickLine={false} axisLine={false} tick={{ fontSize: 11 }} />
                    <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11 }} />
                    <ChartTooltip content={<ChartTooltipContent />} />
                    <Line type="monotone" dataKey="cantidad" stroke="var(--color-cantidad)" strokeWidth={3} dot={{ r: 4 }} activeDot={{ r: 6 }} />
                  </LineChart>
                </ChartContainer>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  );
};

export default OltCambioTecnologia;
