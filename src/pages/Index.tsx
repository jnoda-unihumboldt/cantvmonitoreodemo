import { useState, useMemo, useEffect } from "react";
import { usePortalTarget } from "@/hooks/usePortalTarget";
import { useQuery } from "@tanstack/react-query";
import { Progress } from "@/components/ui/progress";
import { createPortal } from "react-dom";

import {
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Legend,
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
} from "recharts";
import {
  FileSpreadsheet,
  FolderOpen,
  Radio,
  Building2,
  Cpu,
  Activity,
  TrendingUp,
  TrendingDown,
  MoreHorizontal,
  Network,
  Filter,
  RotateCcw,
  Search,
  ChevronLeft,
  ChevronRight,
  Download,
  ChevronDown,
  Maximize,
  FileText,
  Server,
} from "lucide-react";


import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { cn } from "@/lib/utils";
import { ShareButton } from "@/components/ShareButton";

// Removed static kpiCards array
import {
  MESES,
  normMes,
  gponMesNombre,
  parseSafeDate,
  parseNumber,
  normalizeRegion,
  normalizeStr,
  getLatestYear
} from "@/lib/data-utils";


const chartConfig = {
  planificados_actual: { label: "Planificados", color: "hsl(271, 91%, 65%)" },
  planificados_proyectado: { label: "Meses faltantes", color: "hsl(271, 91%, 85%)" },
  certificados: { label: "Certificados", color: "#3b82f6" },
};

const CircularProgress = ({ value, total, title, color }: { value: number, total: number, title: string, color: string }) => {
  const percentage = total > 0 ? Math.min(100, Math.round((value / total) * 100)) : 0;
  const radius = 55;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (percentage / 100) * circumference;

  return (
    <div className="flex flex-col items-center justify-center p-2">
      <div className="relative w-36 h-36 flex items-center justify-center">
        {/* Background circle */}
        <svg className="w-full h-full transform -rotate-90">
          <circle cx="72" cy="72" r={radius} stroke="currentColor" strokeWidth="10" fill="transparent" className="text-slate-100 dark:text-slate-800" />
          {/* Progress circle */}
          <circle cx="72" cy="72" r={radius} stroke={color} strokeWidth="10" fill="transparent"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            strokeLinecap="round"
            className="transition-all duration-1000 ease-out"
          />
        </svg>
        <div className="absolute flex flex-col items-center justify-center">
          <span className="text-2xl font-extrabold text-slate-900 dark:text-white" style={{ color }}>{percentage}%</span>
        </div>
      </div>
      <div className="mt-3 text-center">
        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">{title}</p>
        <p className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-1">
          {value.toLocaleString()} / {total.toLocaleString()}
        </p>
      </div>
    </div>
  );
};

// Helper: get ISO week number from a Date object (UTC safe)
const getISOWeek = (date: Date): number => {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
};

// Helper: get month index (0-11) from a Date (UTC safe)
const getMonthFromDate = (date: Date): number => date.getUTCMonth();

interface IndexProps {
  isSharedView?: boolean;
  initialFilters?: {
    region?: string;
    mes?: string;
    estado?: string;
  };
}

const Index = ({ isSharedView = false, initialFilters }: IndexProps = {}) => {
  const [filterRegion, setFilterRegion] = useState<string>(initialFilters?.region || "all");
  const [filterMes, setFilterMes] = useState<string>(initialFilters?.mes || "all");
  const [filterEstado, setFilterEstado] = useState<string>(initialFilters?.estado || "all");

  const handleResetFilters = () => {
    setFilterRegion("all");
    setFilterMes("all");
    setFilterEstado("all");
  };




  // Fetch GPON data (all years)
  const { data: gponData = [], isLoading: isLoadingGpon } = useQuery({
    queryKey: ["gponData"],
    queryFn: async () => {
      const res = await fetch("/api/gpon");
      if (!res.ok) throw new Error("Error fetching GPON data");
      return res.json();
    },
  });

  // Determine the primary year to display (latest in data)
  const currentYear = useMemo(() => getLatestYear(gponData), [gponData]);

  // Fetch POA 2026 data
  const { data: poaData = [], isLoading: isLoadingPoa } = useQuery({
    queryKey: ["poaData"],
    queryFn: async () => {
      const res = await fetch("/api/poa");
      if (!res.ok) throw new Error("Error fetching POA data");
      return res.json();
    },
  });

  // Fetch OLT data for Tarjetas KPI
  const { data: oltData = [], isLoading: isLoadingOlt } = useQuery({
    queryKey: ["oltData"],
    queryFn: async () => {
      const res = await fetch("/api/olt");
      if (!res.ok) throw new Error("Error fetching OLT data");
      return res.json();
    },
  });

  const normalizeRegionLocal = (r: string | null): string => {
    return normalizeRegion(r);
  };

  // Unique values for filters
  const regiones = useMemo(
    () => [...new Set(gponData.map((r: any) => normalizeRegionLocal(r.region)).filter(Boolean))].sort(),
    [gponData]
  );

  const estados = useMemo(() => {
    const all = [...new Set(gponData.map((r: any) => normalizeStr(r.estado)).filter(Boolean))].sort();
    if (filterRegion === "all") return all;
    return all.filter((e: string) =>
      gponData.some((r: any) => normalizeRegionLocal(r.region) === filterRegion && normalizeStr(r.estado) === e)
    );
  }, [gponData, filterRegion]);

  // Reset state filter if selected state is not in the new filtered list
  useEffect(() => {
    if (filterEstado !== "all" && !estados.includes(filterEstado)) {
      setFilterEstado("all");
    }
  }, [estados, filterEstado]);

  const filteredGpon = useMemo(() => {
    return gponData.filter((r: any) => {
      const rowYear = parseNumber(r.anio_entrega || r.ano_entrega);
      if (rowYear !== currentYear) return false;
      if (filterRegion !== "all" && normalizeRegionLocal(r.region) !== filterRegion) return false;
      if (filterEstado !== "all" && normalizeStr(r.estado) !== filterEstado) return false;
      if (filterMes !== "all") {
         const m = gponMesNombre(r);
         if (m !== filterMes) return false;
      }
      return true;
    });
  }, [gponData, filterRegion, filterEstado, filterMes, currentYear]);


  // Apply filters to POA data
  // Assuming POA data shares similar geo structure
  const globalPoaCurrentYear = useMemo(() => {
    return poaData.filter((r: any) => {
      const m = normMes(r.mes);
      if (m === "") return false;
      const reg = String(r.region || "").toLowerCase();
      const est = String(r.estado || "").toLowerCase();
      if (reg.includes("total") || est.includes("total")) return false;
      return true;
    });
  }, [poaData]);

  const filteredPoa = useMemo(() => {
    return globalPoaCurrentYear.filter((r: any) => {
      const m = normMes(r.mes);
      // 3. User filters
      if (filterRegion !== "all" && normalizeRegionLocal(r.region) !== filterRegion) return false;
      if (filterEstado !== "all" && normalizeStr(r.estado) !== filterEstado) return false;
      if (filterMes !== "all" && m !== filterMes) return false;
      return true;
    });
  }, [globalPoaCurrentYear, filterRegion, filterEstado, filterMes]);

  // Métricas de progreso
  const progressMetrics = useMemo(() => {
    let planTotal = 0;
    let planHastaFecha = 0;
    let planMesSeleccionado = 0;
    const currentMonthIndex = new Date().getMonth(); // 0 to 11
    const targetMonthIndex = filterMes === "all" ? currentMonthIndex : MESES.indexOf(filterMes);
    
    const findPoaPuertosKey = (row: any) => Object.keys(row).find(k => k.toLowerCase().includes("puerto")) || "puertos_a_construir";
    
    // Filter POA only by region and state to keep annual/cumulative calculations accessible
    const poaFilteredByRegionState = globalPoaCurrentYear.filter((r: any) => {
      if (filterRegion !== "all" && normalizeRegionLocal(r.region) !== filterRegion) return false;
      if (filterEstado !== "all" && normalizeStr(r.estado) !== filterEstado) return false;
      return true;
    });

    poaFilteredByRegionState.forEach((row: any) => { 
      const val = parseNumber(row[findPoaPuertosKey(row)]);
      planTotal += val;
      
      const mesName = normMes(row.mes);
      if (mesName) {
        const mIdx = MESES.indexOf(mesName);
        if (mIdx !== -1) {
          if (mIdx <= targetMonthIndex) {
            planHastaFecha += val;
          }
          if (filterMes !== "all" && mesName === filterMes) {
            planMesSeleccionado += val;
          }
        }
      }
    });

    let hecho = 0;
    let hechoHastaFecha = 0;
    
    // Filter GPON only by region and state for cumulative calculations
    const gponFilteredByRegionState = gponData.filter((r: any) => {
      const rowYear = parseNumber(r.anio_entrega || r.ano_entrega);
      if (rowYear !== currentYear) return false;
      if (filterRegion !== "all" && normalizeRegionLocal(r.region) !== filterRegion) return false;
      if (filterEstado !== "all" && normalizeStr(r.estado) !== filterEstado) return false;
      return true;
    });

    gponFilteredByRegionState.forEach((row: any) => {
      const ports = parseNumber(row.puertos_certificados);
      const m = gponMesNombre(row);
      const mIdx = MESES.indexOf(m);
      const d = parseSafeDate(row.fecha_de_publicacion_de_ggpm_informa);

      if (mIdx !== -1 && mIdx <= targetMonthIndex) {
        hechoHastaFecha += ports;
      }

      if (filterMes === "all") {
        hecho += ports;
      } else {
        if (m === filterMes) {
          hecho += ports;
        }
      }
    });

    return { 
      planTotal, 
      planHastaFecha, 
      planMesSeleccionado, 
      hecho, 
      hechoHastaFecha,
      isMonthFiltered: filterMes !== "all",
      selectedMonthName: filterMes
    };
  }, [globalPoaCurrentYear, gponData, filterRegion, filterEstado, filterMes, currentYear]);

  const isLoading = isLoadingGpon || isLoadingPoa || isLoadingOlt;

  // Calculate dynamic KPIs
  const kpiData = useMemo(() => {
    // 1. Puertos Certificados (Trend removed as per user request)
    let totalPuertos = 0;
    filteredGpon.forEach((row: any) => {
      totalPuertos += parseNumber(row.puertos_certificados);
    });

    // 2. Plan POA
    let totalPOA = 0;
    const findPoaPuertosKey = (row: any) => {
      return Object.keys(row).find((k) => k.toLowerCase().includes("puerto")) || "puertos_a_construir";
    };
    filteredPoa.forEach((row: any) => {
      const puertosKey = findPoaPuertosKey(row);
      totalPOA += parseNumber(row[puertosKey]);
    });

    // 3. Total de ODN
    const uniqueODNs = new Set();
    filteredGpon.forEach((row: any) => {
      if (row.odn) uniqueODNs.add(String(row.odn).trim());
    });

    // 4. Total de OLT (Only Region and State filter, Ignore Month)
    let totalOlts = 0;
    oltData.forEach((row: any) => {
      if (filterRegion !== "all" && normalizeRegion(row.region) !== filterRegion) return;
      if (filterEstado !== "all" && normalizeStr(row.estado) !== filterEstado) return;
      totalOlts += parseNumber(row.cantidad_olt);
    });

    return [
      {
        title: "Puertos certificados",
        value: totalPuertos.toLocaleString(),
        change: null,
        trend: null,
        icon: Activity,
        color: "text-blue-600",
        bgColor: "bg-blue-600/10",
      },
      {
        title: `Plan POA ${currentYear}`,
        value: totalPOA.toLocaleString(),
        change: null,
        trend: null,
        icon: FileSpreadsheet,
        color: "text-purple-600",
        bgColor: "bg-purple-600/10",
      },
      {
        title: "Total de ODN",
        value: uniqueODNs.size.toLocaleString(),
        change: null,
        trend: null,
        icon: Network,
        color: "text-blue-600",
        bgColor: "bg-blue-600/10",
      },
      {
        title: "Total de Olt",
        value: totalOlts.toLocaleString(),
        change: null,
        trend: null,
        icon: Server,
        color: "text-purple-600",
        bgColor: "bg-purple-600/10",
      },
    ];
  }, [filteredGpon, filteredPoa, oltData, filterRegion, filterEstado, currentYear]); // Note: filterMes excluded for OLT logic


  // Tendencia Anual Lógica
  const tendenciaData = useMemo(() => {
    // Agrupar por año
    const porAno: Record<string, number> = {};
    gponData.forEach((row: any) => {
      const ports = parseNumber(row.puertos_certificados);
      if (ports > 0) {
        const y = parseNumber(row.anio_entrega || row.ano_entrega);
        if (y >= 2021) {
          porAno[y] = (porAno[y] || 0) + ports;
        }
      }
    });
    return Object.keys(porAno).sort().map(y => ({ name: y, puertos: porAno[y] }));
  }, [gponData]);

  const portalTarget = usePortalTarget("header-actions-portal");
  const headerActions = !isSharedView ? (
    <div className="flex items-center gap-1.5 ml-2" data-html2canvas-ignore="true">
      
      <ShareButton 
        viewName="inicio" 
        filters={{
          region: filterRegion,
          mes: filterMes,
          estado: filterEstado
        }} 
        className="h-9 px-3 text-xs gap-1.5 bg-white/10 text-white hover:bg-white/20 border border-white/20 shadow-sm transition-colors"
      />
    </div>
  ) : null;

  return (
    <div id="report-content" className="-m-6 min-h-[calc(100vh-3.5rem)] p-6 bg-slate-50 dark:bg-gradient-to-br dark:from-slate-900 dark:via-slate-900 dark:to-slate-800">
      {portalTarget && createPortal(headerActions, portalTarget)}
      {/* Encabezado bienvenida & Filtros */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
        <div data-html2canvas-ignore="true">
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Bienvenido, Administrador
          </h1>
          <p className="text-slate-600 dark:text-slate-400 mt-1">
            Sistema de Monitoreo de Proyectos GPON - CANTV
          </p>
        </div>

        {/* Filtros */}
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
                    <SelectItem key={r} value={r}>{r}</SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={filterMes} onValueChange={setFilterMes}>
                <SelectTrigger className="w-full sm:w-[130px] h-9 text-xs">
                  <SelectValue placeholder="Mes" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos los Meses</SelectItem>
                  {MESES.map((r: string) => (
                    <SelectItem key={r} value={r}>{r}</SelectItem>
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
                    <SelectItem key={e} value={e}>{e}</SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Button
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

      {/* Tarjetas KPI */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {kpiData.map((kpi) => (
          <Card
            key={kpi.title}
            className="bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/50 shadow-lg overflow-hidden"
          >
            <CardContent className="p-5 flex flex-col justify-between h-full">
              <div>
                <div className="flex items-start justify-between">
                  <div className={cn("rounded-lg p-2.5", kpi.bgColor)}>
                    <kpi.icon className={cn("h-5 w-5", kpi.color)} />
                  </div>
                </div>
                <p className="text-slate-500 dark:text-slate-400 text-xs font-medium uppercase tracking-wider mt-4">{kpi.title}</p>
                <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">{kpi.value}</p>
              </div>
              
              <div className="mt-3">
                <div className={cn("h-1 w-12 rounded-full", kpi.bgColor.replace("/10", "/30"))} />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Fila: Archivo de datos (gráfico) + Resumen */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        {/* Archivo de datos + gráfico tipo revenue */}
        <Card className="bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/50 shadow-lg flex flex-col">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <FolderOpen className="h-5 w-5 text-primary" />
                Resumen de Puertos {currentYear}
              </CardTitle>
              {isLoading && <span className="text-sm font-medium text-muted-foreground animate-pulse">Cargando...</span>}
            </div>
          </CardHeader>
          <CardContent className="flex-1 flex flex-col justify-center min-h-[340px]">
            <div className="flex flex-row flex-wrap items-center justify-evenly w-full pt-4 gap-4">
              <CircularProgress 
                value={progressMetrics.hecho} 
                total={progressMetrics.isMonthFiltered ? progressMetrics.planMesSeleccionado : progressMetrics.planTotal} 
                title={progressMetrics.isMonthFiltered 
                      ? `Avance de ${progressMetrics.selectedMonthName}` 
                      : "Avance"} 
                color="hsl(271, 91%, 65%)"
              />
              <CircularProgress 
                value={progressMetrics.planHastaFecha} 
                total={progressMetrics.planTotal} 
                title={progressMetrics.isMonthFiltered ? `Meta a ${progressMetrics.selectedMonthName}` : "Meta a la Fecha"} 
                color="hsl(199, 89%, 48%)"
              />
              <CircularProgress 
                value={progressMetrics.hechoHastaFecha} 
                total={progressMetrics.planHastaFecha} 
                title={progressMetrics.isMonthFiltered ? `Eficacia a ${progressMetrics.selectedMonthName}` : "Eficacia"} 
                color="hsl(142, 71%, 45%)"
              />
            </div>
          </CardContent>
        </Card>

        {/* Tarjeta Tendencia Anual */}
        <Card className="bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/50 shadow-lg flex flex-col">
          <CardHeader className="pb-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <CardTitle className="text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <TrendingUp className="h-5 w-5 text-indigo-500" />
                  Histórico de Puertos Certificados
                </CardTitle>
              </div>
            </div>
          </CardHeader>
          <CardContent className="flex-1 flex flex-col justify-center min-h-[340px] pt-4">
            <ChartContainer config={{ puertos: { label: "Puertos Certificados", color: "#6366f1" } }} className="h-[300px] w-full">
              <BarChart 
                data={tendenciaData} 
                margin={{ top: 15, right: 10, left: 10, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="barGradientTendencia" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#818cf8" stopOpacity={0.9}/>
                    <stop offset="100%" stopColor="#4f46e5" stopOpacity={0.9}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" vertical={false} />
                <XAxis dataKey="name" tick={{ fill: "rgb(148,163,184)", fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis 
                  tick={{ fill: "rgb(148,163,184)", fontSize: 11 }} 
                  axisLine={false} 
                  tickLine={false} 
                  width={65}
                  tickFormatter={(value) => value.toLocaleString("es-ES")}
                />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Bar 
                  dataKey="puertos" 
                  name="Puertos Certificados" 
                  fill="url(#barGradientTendencia)"
                  radius={[4, 4, 0, 0]} 
                  barSize={60}
                />
              </BarChart>
            </ChartContainer>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default Index;
