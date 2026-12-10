import { useState, useMemo, useEffect } from "react";
import { createPortal } from "react-dom";
import { usePortalTarget } from "@/hooks/usePortalTarget";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, PieChart, Pie, Cell, ResponsiveContainer, LabelList } from "recharts";
import { Server, CheckCircle2, Cpu, Activity, Filter, Box, ArrowUp, ArrowDown, RotateCcw, Download, ChevronDown, Maximize, FileText, Search } from "lucide-react";


import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { ShareButton } from "@/components/ShareButton";
import { normalizeRegion } from "@/lib/data-utils";

interface OltRow {
  id: number;
  region: string | null;
  estado: string | null;
  cc_central: string | null;
  nombre_central: string | null;
  cantidad_olt: number | null;
  proveedor_original: string | null;
  modelo_original: string | null;
  tarjetas: number | null;
  puertos: number | null;
  tarjetas_insertadas: number | null;
  fecha_ultima_inserccion: string | null;
  fecha_instalacion_real_estimada: string | null;
  fecha_aceptacion_migracion: string | null;
  estatus_olt: string | null;
  avance: number | null;
  observaciones: string | null;
  plan_100: string | null;
  created_at: string;
}

const PIE_COLORS = [
  "hsl(199, 89%, 48%)", // Light Blue (same as GPON esfuerzo propio)
  "hsl(271, 91%, 65%)", // Purple
  "hsl(295, 70%, 50%)", // Fuchsia
  "hsl(199, 89%, 48%)", // Light Blue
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

// Reusable formatting
const getYearFromDates = (r: OltRow): string | null => {
  const rawMig = r.fecha_aceptacion_migracion || (r as any).fecha_de_aceptacion_migracion;
  if (rawMig) {
    const parsed = parseYearFromValue(rawMig);
    if (parsed) return parsed;
  }
  const rawInst = r.fecha_instalacion_real_estimada || (r as any).fecha_de_instalacion_real_estimada;
  if (rawInst) {
    const parsed = parseYearFromValue(rawInst);
    if (parsed) return parsed;
  }
  return null;
};

interface OltConstruccionProps {
  isSharedView?: boolean;
  initialFilters?: {
    region?: string;
    estado?: string;
    anio?: string;
  };
}

const OltConstruccion = ({ isSharedView = false, initialFilters }: OltConstruccionProps = {}) => {
  const [filterRegion, setFilterRegion] = useState<string>(initialFilters?.region || "all");
  const [filterEstado, setFilterEstado] = useState<string>(initialFilters?.estado || "all");
  const [filterAnio, setFilterAnio] = useState<string>(initialFilters?.anio || "all");
  const [filterPlan100, setFilterPlan100] = useState<boolean>(false);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [searchCentral, setSearchCentral] = useState("");

  const { data: rawData = [], isLoading } = useQuery({
    queryKey: ["avance_olt"],
    queryFn: async () => {
      const response = await fetch('/api/olt');
      if (!response.ok) throw new Error("Error obteniendo datos de OLT");
      const data = await response.json();
      return (data || []).map((r: any) => ({
        ...r,
        region: r.region ? normalizeRegion(r.region) : null,
        estado: r.estado ? String(r.estado).trim().toUpperCase() : null,
      })) as OltRow[];
    },
  });

  // Unique Filter Arrays
  const regiones = useMemo(() => Array.from(new Set(rawData.map(r => r.region).filter(Boolean))).sort(), [rawData]);
  const estados = useMemo(() => {
    const all = Array.from(new Set(rawData.map(r => r.estado).filter(Boolean))).sort();
    if (filterRegion === "all") return all;
    return all.filter(e => rawData.some(r => r.region === filterRegion && r.estado === e));
  }, [rawData, filterRegion]);

  // Reset state
  useEffect(() => {
    if (filterEstado !== "all" && !estados.includes(filterEstado)) {
      setFilterEstado("all");
    }
  }, [estados, filterEstado]);

  const handleResetFilters = () => {
    setFilterRegion("all");
    setFilterEstado("all");
    setFilterAnio("all");
    setFilterPlan100(false);
    setSearchCentral("");
  };




  const anios = useMemo(() => {
    return Array.from(new Set(rawData.map(getYearFromDates).filter(Boolean))).sort((a, b) => b!.localeCompare(a!));
  }, [rawData]);

  // Apply Filters
  const filtered = useMemo(() => {
    return rawData.filter((r) => {
      const estatus = String(r.estatus_olt || "").toLowerCase();
      const isConstruccion = ["en construcci", "en migraci"].some(s => estatus.includes(s));
      if (!isConstruccion) return false;

      if (filterRegion !== "all" && r.region !== filterRegion) return false;
      if (filterEstado !== "all" && r.estado !== filterEstado) return false;
      if (filterAnio !== "all" && getYearFromDates(r) !== filterAnio) return false;
      if (filterPlan100 && String(r.plan_100).toUpperCase() !== "SI") return false;
      return true;
    });
  }, [rawData, filterRegion, filterEstado, filterAnio, filterPlan100]);

  const filteredCentrales = useMemo(() => {
    return filtered.filter((r) => {
      if (searchCentral && !(r.nombre_central || "").toLowerCase().includes(searchCentral.toLowerCase())) return false;
      return true;
    }).map(r => ({
      ...r,
      nombre_central: r.nombre_central ? String(r.nombre_central).toUpperCase() : null,
      region: r.region ? String(r.region).toUpperCase() : null,
      estado: r.estado ? String(r.estado).toUpperCase() : null,
      proveedor_original: r.proveedor_original ? String(r.proveedor_original).toUpperCase() : null,
      modelo_original: r.modelo_original ? String(r.modelo_original).toUpperCase() : null,
      estatus_olt: r.estatus_olt ? String(r.estatus_olt).toUpperCase() : null,
    }));
  }, [filtered, searchCentral]);

  // KPI calculations
  const totalOlt = filtered.length;
  const totalCantidadOlt = useMemo(() => {
    const matched = rawData.filter((r) => {
      if (filterRegion !== "all" && r.region !== filterRegion) return false;
      if (filterEstado !== "all" && r.estado !== filterEstado) return false;
      if (filterAnio !== "all" && getYearFromDates(r) !== filterAnio) return false;
      return true;
    });
    return matched.reduce((sum, r) => sum + (Number(r.cantidad_olt) || 0), 0);
  }, [rawData, filterRegion, filterEstado, filterAnio]);
  const avgAvance = filtered.length > 0
    ? filtered.reduce((sum, r) => sum + (Number(r.avance) * 100 || 0), 0) / filtered.length
    : 0;

  const filteredNoRegion = useMemo(() => {
    return rawData.filter((r) => {
      const estatus = String(r.estatus_olt || "").toLowerCase();
      const isConstruccion = ["en construcci", "en migraci"].some(s => estatus.includes(s));
      if (!isConstruccion) return false;

      if (filterEstado !== "all" && r.estado !== filterEstado) return false;
      if (filterAnio !== "all" && getYearFromDates(r) !== filterAnio) return false;
      return true;
    });
  }, [rawData, filterEstado, filterAnio]);

  // Chart: Status by Region (Construction only) (Ignora filterRegion para interactividad de selección)
  const porRegionConstruccion = useMemo(() => {
    const regionsMap: Record<string, { region: string; cantidad: number }> = {};
    filteredNoRegion.forEach(r => {
      if (!r.region) return;
      if (!regionsMap[r.region]) regionsMap[r.region] = { region: r.region, cantidad: 0 };
      regionsMap[r.region].cantidad += 1;
    });
    return Object.values(regionsMap).sort((a, b) => b.cantidad - a.cantidad);
  }, [filteredNoRegion]);

  // Chart: Pie Supplier (Distribution by Provider - Construction Only)
  const porProveedor = useMemo(() => {
    const map: Record<string, number> = {};
    filtered.forEach(r => {
      let p = r.proveedor_original || "Sin Definir";
      if (p !== "Sin Definir") {
        p = p.trim().toUpperCase();
      }
      map[p] = (map[p] || 0) + 1;
    });
    const total = Object.values(map).reduce((a, b) => a + b, 0);
    return Object.entries(map)
      .filter(([, v]) => v > 0)
      .map(([name, value]) => ({ 
        name, 
        value, 
        percent: total > 0 ? ((value / total) * 100).toFixed(1) : "0" 
      }))
      .sort((a, b) => b.value - a.value);
  }, [filtered]);

  const CustomPieTooltip = ({ active, payload }: any) => {
    if (!active || !payload?.length) return null;
    const d = payload[0];
    return (
      <div className="rounded-lg border bg-background px-3 py-2 text-xs shadow-xl">
        <p className="font-medium">{d.name}</p>
        <p className="text-muted-foreground">{d.value.toLocaleString()} equipos ({d.payload.percent}%)</p>
      </div>
    );
  };


  // General Status Bar/Color logic
  const getStatusColor = (pct: number) => {
    if (pct >= 100) return "bg-fuchsia-500 text-fuchsia-700";
    if (pct >= 50) return "bg-amber-500 text-amber-700";
    return "bg-slate-300 text-slate-700";
  };

  const portalTarget = usePortalTarget("header-actions-portal");
  const headerActions = !isSharedView ? (
    <div className="flex items-center gap-1.5 ml-2" data-html2canvas-ignore="true">
      
      <ShareButton 
        viewName="olt-construccion" 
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
    <div id="report-content" className="-m-6 min-h-[calc(100vh-3.5rem)] p-6 bg-slate-50 dark:bg-gradient-to-br dark:from-slate-900 dark:via-slate-900 dark:to-slate-800">
      {portalTarget && createPortal(headerActions, portalTarget)}
      {/* Header & Filters */}
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between mb-6">
        <div data-html2canvas-ignore="true">
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
              Avance OLT - En Construcción
            </h1>
          </div>
          <p className="text-slate-600 dark:text-slate-400 mt-1">
            Supervisión y estatus de construcción y modernización de equipos OLT.
          </p>
        </div>
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 sm:gap-3 w-full md:w-auto mt-4 md:mt-0">
          {!isSharedView && (
            <>
              <div className="col-span-2 sm:col-span-1 flex items-center gap-1.5 text-xs text-muted-foreground mr-1">
                <Filter className="h-3.5 w-3.5" /> Filtros:
              </div>
              <Select value={filterRegion} onValueChange={(v) => { setFilterRegion(v); setFilterEstado("all"); }}>
                <SelectTrigger className="w-full sm:w-[160px] h-9 text-xs"><SelectValue placeholder="Todas las Regiones" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas las Regiones</SelectItem>
                  {regiones.map((r) => <SelectItem key={r as string} value={r as string}>{r}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={filterEstado} onValueChange={setFilterEstado}>
                <SelectTrigger className="w-full sm:w-[160px] h-9 text-xs"><SelectValue placeholder="Todos los Estados" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos los Estados</SelectItem>
                  {estados.map((e) => (
                    <SelectItem key={e as string} value={e as string}>{e}</SelectItem>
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
          {/* KPI Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
            <Card className="bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/50 shadow-lg overflow-hidden">
              <CardContent className="p-0">
                <div className="p-5 flex items-start justify-between">
                  <div>
                    <p className="text-slate-500 dark:text-slate-400 text-xs font-medium uppercase tracking-wider">OLTs en Construcción</p>
                    <p className="text-3xl font-bold text-slate-900 dark:text-white mt-1">{totalOlt}</p>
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
                    <p className="text-slate-500 dark:text-slate-400 text-xs font-medium uppercase tracking-wider">Total Cantidad Olt</p>
                    <p className="text-3xl font-bold text-slate-900 dark:text-white mt-1">{totalCantidadOlt.toLocaleString()}</p>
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
                    <p className="text-slate-500 dark:text-slate-400 text-xs font-medium uppercase tracking-wider">Avance Promedio</p>
                    <p className="text-3xl font-bold text-slate-900 dark:text-white mt-1">{avgAvance.toFixed(1)}%</p>
                  </div>
                  <div className="rounded-lg bg-purple-500/10 p-2.5">
                    <Activity className="h-5 w-5 text-purple-600 dark:text-purple-400" />
                  </div>
                </div>
                <div className="h-1 w-full bg-purple-500/30" />
              </CardContent>
            </Card>
          </div>

          {/* Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
            <Card className="lg:col-span-2 shadow-md flex flex-col">
              <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
                <CardTitle className="text-base font-bold flex items-center gap-2">
                  <Activity className="h-4 w-4 text-purple-600" />
                  OLT en Construcción por Región
                </CardTitle>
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
              <CardContent className="flex-1 flex flex-col justify-center">
                <ChartContainer config={{
                  cantidad: { label: "En Construcción", color: "#581c87" }
                }} className="h-[340px] w-full">
                  <BarChart 
                    data={porRegionConstruccion} 
                    margin={{ top: 20, right: 10, left: -20, bottom: 5 }}
                    onClick={(state) => {
                      if (state && state.activePayload && state.activePayload.length > 0) {
                        const clickedRegion = state.activePayload[0].payload.region;
                        setFilterRegion(prev => prev === clickedRegion ? "all" : clickedRegion);
                        setFilterEstado("all");
                      }
                    }}
                  >
                    <defs>
                      <linearGradient id="barGradientConst" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#7c3aed" stopOpacity={0.8}/>
                        <stop offset="100%" stopColor="#3b82f6" stopOpacity={0.9}/>
                      </linearGradient>
                      <linearGradient id="barGradientConstActive" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#d946ef" stopOpacity={0.9}/>
                        <stop offset="100%" stopColor="#7c3aed" stopOpacity={0.9}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(148,163,184,0.2)" />
                    <XAxis 
                      dataKey="region" 
                      tickLine={false} 
                      axisLine={false} 
                      tick={{ fontSize: 11, fill: "rgb(148,163,184)" }} 
                      interval={0}
                    />
                    <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "rgb(148,163,184)" }} />
                    <ChartTooltip content={<ChartTooltipContent />} />
                    <Bar dataKey="cantidad" radius={[4, 4, 0, 0]} cursor="pointer">
                      {porRegionConstruccion.map((entry, index) => {
                        const isSelected = filterRegion === entry.region;
                        const hasSelection = filterRegion !== "all";
                        return (
                          <Cell
                            key={`cell-${index}`}
                            fill={isSelected ? "url(#barGradientConstActive)" : "url(#barGradientConst)"}
                            opacity={hasSelection && !isSelected ? 0.4 : 1}
                            className="transition-all duration-300"
                          />
                        );
                      })}
                      <LabelList 
                        dataKey="cantidad" 
                        position="top" 
                        offset={10}
                        style={{ fill: "rgb(148,163,184)", fontSize: "11px", fontWeight: "600" }} 
                      />
                    </Bar>
                  </BarChart>
                </ChartContainer>
              </CardContent>
            </Card>

            <Card className="flex flex-col">
              <CardHeader className="pb-2">
                <CardTitle className="text-base font-semibold">Distribución por Proveedor</CardTitle>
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
                        />
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>


          <Card>
            <CardHeader className="pb-3 flex-shrink-0">
              <div className="flex items-center justify-between mb-2">
                <CardTitle className="text-base font-semibold">
                  Detalle por Central
                </CardTitle>
                <Badge variant="outline" className="font-normal">
                  {filteredCentrales.length} Registros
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
                    onClick={() => setFilterPlan100(prev => !prev)}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-md border h-9 px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                      filterPlan100
                        ? "bg-blue-50 border-blue-200 text-blue-700 dark:bg-blue-900/30 dark:border-blue-800 dark:text-blue-300"
                        : "bg-background border-border text-muted-foreground hover:bg-muted"
                    }`}
                    title="Filtrar por Plan 100"
                  >
                    Plan 100
                  </button>
                  <button
                    onClick={() => setSortDir(d => d === "desc" ? "asc" : "desc")}
                    className="inline-flex items-center justify-center gap-1 rounded-md border h-9 px-3 text-xs font-medium text-muted-foreground hover:bg-muted transition-colors whitespace-nowrap"
                    title={sortDir === "desc" ? "Ordenar ascendente" : "Ordenar descendente"}
                  >
                    {sortDir === "desc" ? <><ArrowDown className="h-3 w-3" /> Mayor a menor</> : <><ArrowUp className="h-3 w-3" /> Menor a mayor</>}
                  </button>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="space-y-3 max-h-[500px] overflow-y-auto pr-2 scrollbar-thin scrollbar-thumb-slate-300 dark:scrollbar-thumb-slate-600">
                {filteredCentrales.slice().sort((a, b) => {
                  const pctA = (Number(a.avance) * 100) || 0;
                  const pctB = (Number(b.avance) * 100) || 0;
                  return sortDir === "desc" ? pctB - pctA : pctA - pctB;
                }).map((olt) => {
                  const avPct = (Number(olt.avance) * 100) || 0;
                  const isReady = avPct >= 100;
                  return (
                    <div 
                      key={olt.id} 
                      className="group relative p-4 rounded-xl bg-white dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/50 hover:shadow-md hover:border-primary/40 transition-all duration-300 flex flex-col sm:flex-row sm:items-center gap-4 overflow-hidden"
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
                          <span className="text-base font-bold text-slate-900 dark:text-white group-hover:text-primary transition-colors">{olt.nombre_central || "Sin Nombre"}</span>
                          <Badge 
                            variant="outline" 
                            className="text-[10px] uppercase tracking-wider font-bold border-slate-300 dark:border-slate-600 bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200"
                          >
                            {olt.estado}
                          </Badge>
                          <span className="text-xs text-slate-700 dark:text-slate-300 font-semibold hidden md:inline-block">({olt.region})</span>
                          {String(olt.plan_100).toUpperCase() === "SI" && (
                            <Badge className="text-[10px] uppercase tracking-wider font-bold px-2 py-0 bg-blue-100/80 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300 border border-blue-200 dark:border-blue-800/60 shadow-none">PLAN 100</Badge>
                          )}
                        </div>
                        
                        <div className="flex items-center gap-2.5 text-sm text-slate-800 dark:text-slate-200">
                           <div className="flex items-center gap-1.5">
                             <Box className="h-3.5 w-3.5 text-purple-600 dark:text-purple-400" />
                             <span className="font-semibold text-xs">{olt.proveedor_original}</span>
                           </div>
                           <div className="w-1.5 h-1.5 rounded-full bg-slate-400 dark:bg-slate-500" />
                           <span className="text-xs text-slate-700 dark:text-slate-300 font-medium">{olt.modelo_original}</span>
                           <div className="w-1.5 h-1.5 rounded-full bg-slate-400 dark:bg-slate-500" />
                           <span className="text-xs text-slate-700 dark:text-slate-300 font-medium"><span className="text-slate-900 dark:text-slate-100 font-bold">OLTs:</span> {olt.cantidad_olt || 0}</span>
                        </div>
                      </div>

                      {/* Estatus y Progreso */}
                      <div className="w-full sm:w-[250px] shrink-0 mt-3 sm:mt-0 bg-slate-50 dark:bg-slate-900/60 p-3 rounded-lg border border-slate-200 dark:border-slate-800 group-hover:bg-primary/5 transition-colors duration-300">
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200 truncate max-w-[150px]" title={olt.estatus_olt || "En progreso"}>
                            {olt.estatus_olt || "En Progreso"}
                          </span>
                          <span className="text-sm font-extrabold text-blue-600 dark:text-blue-400">
                            {avPct}%
                          </span>
                        </div>
                        <Progress value={avPct} className="h-1.5 [&>div]:bg-blue-500 dark:[&>div]:bg-blue-400 bg-slate-200 dark:bg-slate-700" />
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
};

export default OltConstruccion;
