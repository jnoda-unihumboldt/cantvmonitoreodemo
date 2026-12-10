import { useState, useMemo, useEffect, lazy, Suspense, useRef } from "react";
import { usePortalTarget } from "@/hooks/usePortalTarget";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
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

import { Network, Cable, Filter, RotateCcw, MoreHorizontal, CalendarDays, Download, ChevronDown, Maximize, FileText } from "lucide-react";


import { Button } from "@/components/ui/button";
import { OdnTable } from "@/components/OdnTable";
import { ShareButton } from "@/components/ShareButton";
import { getLatestYear, parseNumber, normalizeRegion as normalizeRegionLocal, normalizeStr, gponMesNombre, parseSafeDate, MESES } from "@/lib/data-utils";
import { getISOWeek } from "date-fns";
import { cn } from "@/lib/utils";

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

interface GponActualProps {
  isSharedView?: boolean;
  initialFilters?: {
    region?: string;
    estado?: string;
    mes?: string;
    modalidad?: string;
  };
}

const GponActual = ({ isSharedView = false, initialFilters }: GponActualProps = {}) => {
  const [filterRegion, setFilterRegion] = useState<string>(initialFilters?.region || "all");
  const [filterEstado, setFilterEstado] = useState<string>(initialFilters?.estado || "all");
  const [filterMes, setFilterMes] = useState<string>(initialFilters?.mes || "all");
  const [filterModalidad, setFilterModalidad] = useState<string>(initialFilters?.modalidad || "all");
  const [selectedWeekMonth, setSelectedWeekMonth] = useState<string>("0");
  const [selectedWeek, setSelectedWeek] = useState<string | null>(null);
  const [mapResetKey, setMapResetKey] = useState<number>(0);
  const rowRefs = useRef<Record<string, HTMLTableRowElement | null>>({});

  // Reset selected week when main filters change
  useEffect(() => {
    setSelectedWeek(null);
  }, [filterRegion, filterEstado, filterMes, filterModalidad, selectedWeekMonth]);

  // Sync selectedWeekMonth when filterMes changes from the top filters
  useEffect(() => {
    if (filterMes !== "all") {
      const idx = MESES.indexOf(filterMes);
      if (idx !== -1) {
        setSelectedWeekMonth(String(idx));
      }
    }
  }, [filterMes]);

  const { data: rawData = [], isLoading } = useQuery({
    queryKey: ["gpon_historico"],
    queryFn: async () => {
      const response = await fetch("/api/gpon");
      if (!response.ok) {
        throw new Error("Error al obtener datos históricos del servidor");
      }
      return await response.json();
    },
  });

  const currentYear = useMemo(() => getLatestYear(rawData), [rawData]);

  // Unique values for filters (based on currentYear data)
  const gponDataCurrentYear = useMemo(() => {
    return rawData
      .filter((r: any) => {
        const rowYear = parseNumber(r.anio_entrega || r.ano_entrega);
        return rowYear === currentYear;
      })
      .map((r: any) => ({
        ...r,
        region: r.region ? normalizeRegionLocal(r.region) : null,
        estado: r.estado ? String(r.estado).trim().toUpperCase() : null,
      }));
  }, [rawData, currentYear]);

  const regiones = useMemo(
    () =>
      [...new Set(gponDataCurrentYear.map((r: any) => r.region).filter(Boolean))].sort(),
    [gponDataCurrentYear],
  );

  const estados = useMemo(() => {
    const all = [
      ...new Set(gponDataCurrentYear.map((r: any) => r.estado).filter(Boolean)),
    ].sort();
    if (filterRegion === "all") return all;
    return all.filter((e: string) =>
      gponDataCurrentYear.some((r: any) => r.region === filterRegion && r.estado === e),
    );
  }, [gponDataCurrentYear, filterRegion]);

  // Reset state filter if selected state is not in the new filtered list
  useEffect(() => {
    if (filterEstado !== "all" && !estados.includes(filterEstado)) {
      setFilterEstado("all");
    }
  }, [estados, filterEstado]);

  const handleResetFilters = () => {
    setFilterRegion("all");
    setFilterEstado("all");
    setFilterMes("all");
    setFilterModalidad("all");
    setSelectedWeek(null);
    setMapResetKey((prev) => prev + 1);

    // Reset selectedWeekMonth to the latest month with data
    let latestMonthIdx = -1;
    gponDataCurrentYear.forEach((row: any) => {
      const ports = parseNumber(row.puertos_certificados);
      if (ports > 0) {
        const mesName = gponMesNombre(row);
        if (mesName) {
          const idx = MESES.indexOf(mesName);
          if (idx > latestMonthIdx) latestMonthIdx = idx;
        }
      }
    });
    if (latestMonthIdx !== -1) {
      setSelectedWeekMonth(String(latestMonthIdx));
    }
  };




  // Filtered data (applied to table and KPIs)
  const filtered = useMemo(() => {
    return gponDataCurrentYear.filter((r: any) => {
      if (filterRegion !== "all" && r.region !== filterRegion) return false;
      if (filterEstado !== "all" && r.estado !== filterEstado) return false;
      if (filterMes !== "all" && gponMesNombre(r) !== filterMes) return false;
      if (
        filterModalidad !== "all" &&
        classifyModalidad(r.sub_modalidad) !== filterModalidad
      )
        return false;
      if (selectedWeek) {
        const selWeekNum = parseInt(selectedWeek.replace("S", ""), 10);
        const d = parseSafeDate(r.fecha_de_publicacion_de_ggpm_informa);
        if (!d || getISOWeek(d) !== selWeekNum) return false;
      }
      return true;
    });
  }, [gponDataCurrentYear, filterRegion, filterEstado, filterMes, filterModalidad, selectedWeek]);

  // Data for the ODN Table (ignores the year filter as requested) - changed to respect currentYear
  const filteredForTable = useMemo(() => {
    return gponDataCurrentYear.filter((r: any) => {
      if (filterRegion !== "all" && r.region !== filterRegion) return false;
      if (filterEstado !== "all" && r.estado !== filterEstado) return false;
      if (filterMes !== "all" && gponMesNombre(r) !== filterMes) return false;
      if (
        filterModalidad !== "all" &&
        classifyModalidad(r.sub_modalidad) !== filterModalidad
      )
        return false;
      if (selectedWeek) {
        const selWeekNum = parseInt(selectedWeek.replace("S", ""), 10);
        const d = parseSafeDate(r.fecha_de_publicacion_de_ggpm_informa);
        if (!d || getISOWeek(d) !== selWeekNum) return false;
      }
      return true;
    });
  }, [gponDataCurrentYear, filterRegion, filterEstado, filterMes, filterModalidad, selectedWeek]);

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
    if (!Array.isArray(gponDataCurrentYear)) return [];
    gponDataCurrentYear.forEach((r: any) => {
      if (filterEstado !== "all" && r.estado !== filterEstado) return;
      if (filterMes !== "all" && gponMesNombre(r) !== filterMes) return;
      if (
        filterModalidad !== "all" &&
        classifyModalidad(r.sub_modalidad) !== filterModalidad
      )
        return;
      if (selectedWeek) {
        const selWeekNum = parseInt(selectedWeek.replace("S", ""), 10);
        const d = parseSafeDate(r.fecha_de_publicacion_de_ggpm_informa);
        if (!d || getISOWeek(d) !== selWeekNum) return;
      }
      if (r.region)
        map[r.region] = (map[r.region] || 0) + (Number(r.puertos_certificados) || 0);
    });
    return Object.entries(map)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  }, [gponDataCurrentYear, filterEstado, filterMes, filterModalidad, selectedWeek]);

  // Puertos por Estado (ignores filterEstado to allow other states to remain clickable and colored)
  const porEstado = useMemo(() => {
    const map: Record<string, number> = {};
    if (!Array.isArray(gponDataCurrentYear)) return [];
    gponDataCurrentYear.forEach((r: any) => {
      if (filterRegion !== "all" && r.region !== filterRegion) return;
      if (filterMes !== "all" && gponMesNombre(r) !== filterMes) return;
      if (
        filterModalidad !== "all" &&
        classifyModalidad(r.sub_modalidad) !== filterModalidad
      )
        return;
      if (selectedWeek) {
        const selWeekNum = parseInt(selectedWeek.replace("S", ""), 10);
        const d = parseSafeDate(r.fecha_de_publicacion_de_ggpm_informa);
        if (!d || getISOWeek(d) !== selWeekNum) return;
      }
      if (r.estado)
        map[r.estado] = (map[r.estado] || 0) + (Number(r.puertos_certificados) || 0);
    });
    return Object.entries(map)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  }, [gponDataCurrentYear, filterRegion, filterMes, filterModalidad, selectedWeek]);

  // Distribución por Modalidad (ignores filterModalidad to remain clickable)
  const porModalidad = useMemo(() => {
    const map: Record<string, number> = {
      Alianzas: 0,
      "Esfuerzos Propios": 0,
      "Otras Modalidades": 0,
    };
    gponDataCurrentYear.forEach((r: any) => {
      if (filterRegion !== "all" && r.region !== filterRegion) return;
      if (filterEstado !== "all" && r.estado !== filterEstado) return;
      if (filterMes !== "all" && gponMesNombre(r) !== filterMes) return;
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
  }, [gponDataCurrentYear, filterRegion, filterEstado, filterMes]);

  // Effect: Auto-select latest month with data on load
  const [hasInitializedAutoMonth, setHasInitializedAutoMonth] = useState(false);
  useEffect(() => {
    if (gponDataCurrentYear.length > 0 && !hasInitializedAutoMonth) {
      // Find latest month index with certified ports > 0
      let latestMonthIdx = -1;
      gponDataCurrentYear.forEach((row: any) => {
        const ports = parseNumber(row.puertos_certificados);
        if (ports > 0) {
          const mesName = gponMesNombre(row);
          if (mesName) {
            const idx = MESES.indexOf(mesName);
            if (idx > latestMonthIdx) latestMonthIdx = idx;
          }
        }
      });
      if (latestMonthIdx !== -1) {
        setSelectedWeekMonth(String(latestMonthIdx));
        setFilterMes(MESES[latestMonthIdx]);
        setHasInitializedAutoMonth(true);
      }
    }
  }, [gponDataCurrentYear, hasInitializedAutoMonth]);

  // Weekly summary data
  const weeklyData = useMemo(() => {
    // 1. Initial source data for weekly: Ignore ONLY the global selectedWeekMonth
    const weeklySource = gponDataCurrentYear.filter((r: any) => {
      if (filterRegion !== "all" && r.region !== filterRegion) return false;
      if (filterEstado !== "all" && r.estado !== filterEstado) return false;
      if (filterModalidad !== "all" && classifyModalidad(r.sub_modalidad) !== filterModalidad) return false;
      return true;
    });

    // 2. Init all 52 weeks with month info based on its Thursday
    const weeks: { week: string; puertos: number; monthIdx: number }[] = [];
    for (let w = 1; w <= 52; w++) {
      const jan4 = new Date(Date.UTC(currentYear, 0, 4));
      const dayOffset = (w - 1) * 7;
      const thursdayOfWeek = new Date(jan4.getTime() + dayOffset * 86400000);
      thursdayOfWeek.setUTCDate(thursdayOfWeek.getUTCDate() + (4 - (thursdayOfWeek.getUTCDay() || 7)));

      weeks.push({ week: `S${w}`, puertos: 0, monthIdx: thursdayOfWeek.getUTCMonth() });
    }

    weeklySource.forEach((row: any) => {
      const ports = parseNumber(row.puertos_certificados);
      if (ports === 0) return;

      const d = parseSafeDate(row.fecha_de_publicacion_de_ggpm_informa);
      if (d && d.getUTCFullYear() === currentYear) {
        const weekNum = getISOWeek(d);
        if (weekNum >= 1 && weekNum <= 52) {
          weeks[weekNum - 1].puertos += ports;
        }
      }
    });

    // 3. Filter by selected month and relabel
    const mIdx = parseInt(selectedWeekMonth, 10);
    const filteredWeeks = weeks.filter(w => w.monthIdx === mIdx);
    return filteredWeeks.map((w, i) => ({ ...w, week: `Semana ${i + 1}`, originalWeekName: w.week }));
  }, [gponDataCurrentYear, filterRegion, filterEstado, filterModalidad, selectedWeekMonth, currentYear]);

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
        viewName="gpon-actual" 
        filters={{
          region: filterRegion,
          estado: filterEstado,
          mes: filterMes,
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
              GPON Actual
            </h1>
            <div className="bg-purple-500/10 text-purple-600 dark:text-purple-400 px-3 py-1 rounded-md text-xl font-bold border border-purple-500/20">
              Año {currentYear}
            </div>
          </div>
          <p className="text-slate-600 dark:text-slate-400 mt-1">
            Resultados, mapas y resumen semanal para la red GPON del año en curso.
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

              <Select value={filterMes} onValueChange={setFilterMes}>
                <SelectTrigger className="w-full sm:w-[130px] h-9 text-xs">
                  <SelectValue placeholder="Mes" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos los Meses</SelectItem>
                  {MESES.map((m: string) => (
                    <SelectItem key={m} value={m}>
                      {m}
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
              {selectedWeek && (
                <div className="flex items-center gap-1.5 bg-amber-500/10 text-amber-600 dark:text-amber-400 px-3 h-9 rounded-md text-xs font-semibold border border-amber-500/20 shadow-sm">
                  <span>Semana: {weeklyData.find(w => w.originalWeekName === selectedWeek)?.week || selectedWeek}</span>
                  <button 
                    onClick={() => setSelectedWeek(null)} 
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
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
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

      {/* Resumen Semanal + Tabla Puertos por Estado */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
        {/* Tarjeta resumen semanal */}
        <Card className="bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/50 shadow-lg">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <CalendarDays className="h-5 w-5 text-blue-500" />
                Resumen semanal
              </CardTitle>
              <div className="flex items-center gap-2">
                {selectedWeek !== null && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setSelectedWeek(null)}
                    className="h-7 px-2 text-xs gap-1 bg-purple-500/10 text-purple-600 dark:text-purple-400 hover:bg-purple-500/20 border-none shadow-sm transition-colors"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Reset
                  </Button>
                )}
                <span className="text-xl font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">
                  {MESES[parseInt(selectedWeekMonth, 10)]}
                </span>
              </div>
            </div>
            <CardDescription className="text-slate-600 dark:text-slate-400 text-xs mt-1">
              Puertos certificados {currentYear}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ChartContainer config={{ puertos: { label: "Puertos Certificados", color: "#3b82f6" } }} className="h-[300px] w-full">
              <BarChart 
                data={weeklyData} 
                margin={{ top: 15, right: 10, left: -20, bottom: 0 }}
                onClick={(state) => {
                  if (state && state.activePayload && state.activePayload.length > 0) {
                    const clickedWeek = state.activePayload[0].payload.originalWeekName;
                    setSelectedWeek(prev => prev === clickedWeek ? null : clickedWeek);
                  }
                }}
              >
                <defs>
                  <linearGradient id="barGradientGponActual" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#7c3aed" stopOpacity={0.8}/>
                    <stop offset="100%" stopColor="#3b82f6" stopOpacity={0.9}/>
                  </linearGradient>
                  <linearGradient id="barGradientGponActualActive" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#d946ef" stopOpacity={0.9}/>
                    <stop offset="100%" stopColor="#7c3aed" stopOpacity={0.9}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" vertical={false} />
                <XAxis dataKey="week" tick={{ fill: "rgb(148,163,184)", fontSize: 10 }} interval={0} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: "rgb(148,163,184)", fontSize: 11 }} axisLine={false} tickLine={false} />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Bar dataKey="puertos" name="Puertos Certificados" radius={[6, 6, 0, 0]} barSize={54}>
                  {weeklyData.map((entry, index) => {
                    const isSelected = selectedWeek === entry.originalWeekName;
                    const hasSelection = selectedWeek !== null;
                    return (
                      <Cell 
                        key={`cell-${index}`} 
                        fill={isSelected ? "url(#barGradientGponActualActive)" : "url(#barGradientGponActual)"}
                        opacity={hasSelection && !isSelected ? 0.4 : 1}
                        className="cursor-pointer transition-all duration-300"
                      />
                    );
                  })}
                </Bar>
              </BarChart>
            </ChartContainer>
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

export default GponActual;
