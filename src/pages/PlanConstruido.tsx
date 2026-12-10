import { useState, useMemo, useEffect, lazy, Suspense, useRef } from "react";
import { usePortalTarget } from "@/hooks/usePortalTarget";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { createPortal } from "react-dom";

import { Filter, BarChart3, Target, TrendingUp, ArrowUp, ArrowDown, RotateCcw, Map as MapIcon, Download, ChevronDown, Maximize, FileText } from "lucide-react";


import { Button } from "@/components/ui/button";
import { OdnTable } from "@/components/OdnTable";
import { ShareButton } from "@/components/ShareButton";
import {
  normMes,
  gponMesNombre,
  MESES_UPPER as MESES_ORDEN,
  MESES,
  parseNumber,
  normalizeRegion as normalizePOARegion,
  normalizeStr as normalizeString,
  getLatestYear
} from "@/lib/data-utils";

const VenezuelaMap = lazy(() => import("@/components/VenezuelaMap"));

interface PlanConstruidoProps {
  isSharedView?: boolean;
  initialFilters?: {
    region?: string;
    mes?: string;
    estado?: string;
  };
}

const PlanConstruido = ({ isSharedView = false, initialFilters }: PlanConstruidoProps = {}) => {
  const [filterRegion, setFilterRegion] = useState<string>(initialFilters?.region || "all");
  const [filterMes, setFilterMes] = useState<string>(initialFilters?.mes || "all");
  const [filterEstado, setFilterEstado] = useState<string>(initialFilters?.estado || "all");
  const [sortDirEstado, setSortDirEstado] = useState<"asc" | "desc">("desc");
  const [mapResetKey, setMapResetKey] = useState<number>(0);
  const rowRefs = useRef<Record<string, HTMLTableRowElement | null>>({});

  const handleResetFilters = () => {
    setFilterRegion("all");
    setFilterMes("all");
    setFilterEstado("all");
    setMapResetKey(prev => prev + 1);
  };




  // Fetch plan_poa
  const { data: poaData = [], isLoading: loadingPoa } = useQuery({
    queryKey: ["plan_poa"],
    queryFn: async () => {
      const response = await fetch('/api/poa');
      if (!response.ok) throw new Error("Error obteniendo POA");
      const data = await response.json();
      return (data || []) as any[];
    },
  });

  // Fetch gpon_historico (all data)
  const { data: gponData = [], isLoading: loadingGpon } = useQuery({
    queryKey: ["gpon_historico"],
    queryFn: async () => {
      const response = await fetch('/api/gpon');
      if (!response.ok) throw new Error("Error obteniendo GPON");
      return await response.json();
    },
  });

  // Calculate dynamic current year from both datasets
  const currentYear = useMemo(() => {
    return getLatestYear([...poaData, ...gponData]);
  }, [poaData, gponData]);

  // Filtered GPON for the current year
  const gponDataCurrentYear = useMemo(() => {
    return gponData.filter((r: any) => {
      const rowYear = parseNumber(r.anio_entrega || r.ano_entrega);
      return rowYear === currentYear;
    });
  }, [gponData, currentYear]);

  const isTotalRow = (row: any) => {
    const reg = String(row.region || "").toLowerCase();
    const est = String(row.estado || "").toLowerCase();
    return reg.includes("total") || est.includes("total");
  };

  // Unique POA regions
  const regiones = useMemo(() => {
    const set = new Set<string>();
    poaData.forEach((r) => {
      if (isTotalRow(r)) return;
      const norm = normalizePOARegion(r.region);
      if (norm) set.add(norm);
    });
    return Array.from(set).sort();
  }, [poaData]);

  // Unique months from POA
  const meses = useMemo(() => {
    const set = new Set<string>();
    poaData.forEach((r) => {
      if (isTotalRow(r)) return;
      if (r.mes) set.add(normMes(r.mes));
    });
    return MESES.filter((m) => set.has(m));
  }, [poaData]);

  // Unique States
  const estadosList = useMemo(() => {
    const set = new Set<string>();
    poaData.forEach(r => {
      if (isTotalRow(r)) return;
      const r_reg = normalizePOARegion(r.region);
      if (filterRegion !== "all" && r_reg !== filterRegion) return;
      const est = normalizeString(r.estado);
      if (est && est !== "GENERAL") set.add(est);
    });
    gponDataCurrentYear.forEach(r => {
      const r_reg = (r.region || "").toUpperCase().trim();
      if (filterRegion !== "all" && r_reg !== filterRegion) return;
      const est = normalizeString(r.estado);
      if (est && est !== "GENERAL") set.add(est);
    });
    return Array.from(set).sort();
  }, [poaData, gponDataCurrentYear, filterRegion]);

  useEffect(() => {
    if (filterEstado !== "all" && !estadosList.includes(filterEstado)) {
      setFilterEstado("all");
    }
    if (filterEstado !== "all" && rowRefs.current[filterEstado]) {
      rowRefs.current[filterEstado]?.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
    }
  }, [estadosList, filterEstado]);

  const comparacion = useMemo(() => {
    if (!Array.isArray(poaData) || !Array.isArray(gponDataCurrentYear)) return [];
    
    const findPoaPuertosKey = (row: any) => {
      return Object.keys(row).find(k => k.toLowerCase().includes("puerto")) || "puertos_a_construir";
    };

    const poaMap = new Map<string, number>();
    poaData.forEach((r) => {
      if (isTotalRow(r)) return;
      const mesNorm = normMes(r.mes);
      if (!mesNorm) return;
      const regionNorm = normalizePOARegion(r.region);
      if (filterRegion !== "all" && regionNorm !== filterRegion) return;
      if (filterMes !== "all" && mesNorm !== filterMes) return;
      const key = `${regionNorm}|${mesNorm}`;
      const puertosKey = findPoaPuertosKey(r);
      const val = parseNumber(r[puertosKey]);
      poaMap.set(key, (poaMap.get(key) || 0) + val);
    });

    const gponMap = new Map<string, number>();
    gponDataCurrentYear.forEach((r) => {
      const mesNorm = gponMesNombre(r);
      if (!mesNorm) return;
      const regionNorm = (r.region || "").toUpperCase().trim();
      if (filterRegion !== "all" && regionNorm !== filterRegion) return;
      if (filterMes !== "all" && mesNorm !== filterMes) return;
      const key = `${regionNorm}|${mesNorm}`;
      const val = parseNumber(r.puertos_certificados);
      gponMap.set(key, (gponMap.get(key) || 0) + val);
    });

    const allKeys = new Set([...poaMap.keys(), ...gponMap.keys()]);
    const rows = Array.from(allKeys).map((key) => {
      const [region, mes] = key.split("|");
      const planificado = poaMap.get(key) || 0;
      const instalado = gponMap.get(key) || 0;
      const porcentaje = planificado > 0 ? (instalado / planificado) * 100 : 0;
      return { region, mes, planificado, instalado, porcentaje };
    });

    rows.sort((a, b) => {
      const ia = MESES.indexOf(a.mes);
      const ib = MESES.indexOf(b.mes);
      if (ia !== ib) return ia - ib;
      return a.region.localeCompare(b.region);
    });

    return rows;
  }, [poaData, gponDataCurrentYear, filterRegion, filterMes]);

  const comparacionEstado = useMemo(() => {
    const findPoaPuertosKey = (row: any) => {
      return Object.keys(row).find(k => k.toLowerCase().includes("puerto")) || "puertos_a_construir";
    };
    const poaMap = new Map<string, number>();
    poaData.forEach((r) => {
      if (isTotalRow(r)) return;
      const regionNorm = normalizePOARegion(r.region);
      if (filterRegion !== "all" && regionNorm !== filterRegion) return;
      if (filterMes !== "all" && normMes(r.mes) !== filterMes) return;
      const estado = normalizeString(r.estado);
      if (!estado || estado === "GENERAL") return;
      const puertosKey = findPoaPuertosKey(r);
      const val = parseNumber(r[puertosKey]);
      poaMap.set(estado, (poaMap.get(estado) || 0) + val);
    });

    const gponMap = new Map<string, number>();
    gponDataCurrentYear.forEach((r) => {
      const regionNorm = (r.region || "").toUpperCase().trim();
      if (filterRegion !== "all" && regionNorm !== filterRegion) return;
      if (filterMes !== "all" && gponMesNombre(r) !== filterMes) return;
      const estado = normalizeString(r.estado);
      if (!estado || estado === "GENERAL") return;
      const val = parseNumber(r.puertos_certificados);
      gponMap.set(estado, (gponMap.get(estado) || 0) + val);
    });

    const allKeys = new Set([...poaMap.keys(), ...gponMap.keys()]);
    return Array.from(allKeys).map((estado) => {
      const planificado = poaMap.get(estado) || 0;
      const instalado = gponMap.get(estado) || 0;
      const porcentaje = planificado > 0 ? (instalado / planificado) * 100 : 0;
      return { estado, planificado, instalado, porcentaje };
    });
  }, [poaData, gponDataCurrentYear, filterRegion, filterMes]);

  const filteredTotals = useMemo(() => {
    const data = filterEstado === "all" 
      ? comparacionEstado 
      : comparacionEstado.filter(r => r.estado === filterEstado);
    const planificado = data.reduce((s, r) => s + r.planificado, 0);
    const instalado = data.reduce((s, r) => s + r.instalado, 0);
    const porcentaje = planificado > 0 ? (instalado / planificado) * 100 : 0;
    return { planificado, instalado, porcentaje };
  }, [comparacionEstado, filterEstado]);

  const filteredGponForTable = useMemo(() => {
    return gponDataCurrentYear.filter((r: any) => {
      const mesNorm = gponMesNombre(r);
      if (filterRegion !== "all" && (r.region || "").toUpperCase().trim() !== filterRegion) return false;
      if (filterMes !== "all" && mesNorm !== filterMes) return false;
      if (filterEstado !== "all" && normalizeString(r.estado) !== filterEstado) return false;
      return true;
    });
  }, [gponData, filterRegion, filterMes, filterEstado]);

  const totals = filteredTotals;
  const isLoading = loadingPoa || loadingGpon;
  const noData = comparacion.length === 0 && !isLoading;

  const getProgressClass = (pct: number) => {
    if (!pct || pct === 0) return "text-slate-500 dark:text-slate-400";
    if (pct < 25) return "text-blue-600 dark:text-blue-400";
    if (pct < 50) return "text-indigo-600 dark:text-indigo-400";
    if (pct < 75) return "text-purple-600 dark:text-purple-400";
    return "text-fuchsia-600 dark:text-fuchsia-400";
  };

  const portalTarget = usePortalTarget("header-actions-portal");
  const headerActions = !isSharedView ? (
    <div className="flex items-center gap-1.5 ml-2" data-html2canvas-ignore="true">
      
      <ShareButton 
        viewName="plan-construido" 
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
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between mb-6">
        <div data-html2canvas-ignore="true">
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
              Cumplimiento Plan POA {currentYear}
            </h1>
          </div>
          <p className="text-slate-600 dark:text-slate-400 mt-1">
            Comparación de puertos planificados vs instalados
          </p>
        </div>
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 sm:gap-3 w-full md:w-auto mt-4 md:mt-0">
          {!isSharedView && (
            <>
              <div className="col-span-2 sm:col-span-1 flex items-center gap-1.5 text-xs text-muted-foreground mr-1">
                <Filter className="h-3.5 w-3.5" /> Filtros:
              </div>
              <Select value={filterRegion} onValueChange={setFilterRegion}>
                <SelectTrigger className="w-full sm:w-[160px] h-9 text-xs"><SelectValue placeholder="Región" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas las Regiones</SelectItem>
                  {regiones.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={filterMes} onValueChange={setFilterMes}>
                <SelectTrigger className="w-full sm:w-[140px] h-9 text-xs"><SelectValue placeholder="Mes" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos los Meses</SelectItem>
                  {meses.map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={filterEstado} onValueChange={setFilterEstado}>
                <SelectTrigger className="w-full sm:w-[160px] h-9 text-xs"><SelectValue placeholder="Estado" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos los Estados</SelectItem>
                  {estadosList.map((e) => <SelectItem key={e} value={e}>{e}</SelectItem>)}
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
              <Button 
                variant="ghost" 
                size="sm" 
                onClick={handleResetFilters} 
                className="col-span-2 sm:col-span-1 h-9 px-3 text-xs flex items-center justify-center sm:justify-start gap-1.5 sm:ml-auto text-purple-600 dark:text-purple-400 hover:bg-purple-500/20 border-none shadow-sm transition-colors"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Restablecer
              </Button>
            </>
          )}
        </div>
      </div>



      {/* Barra de Progreso Global - Modern Light/Dark Design */}
      <Card className="mb-6 bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/50 shadow-lg relative overflow-hidden p-6 rounded-2xl">
        {/* Neon blur circles in background - extremely subtle in light mode */}
        <div className="absolute top-0 right-0 w-72 h-72 bg-purple-500/5 dark:bg-purple-500/10 rounded-full blur-3xl -z-10 pointer-events-none translate-x-20 -translate-y-20" />
        <div className="absolute bottom-0 left-0 w-72 h-72 bg-blue-500/5 dark:bg-blue-500/10 rounded-full blur-3xl -z-10 pointer-events-none -translate-x-20 translate-y-20" />
        
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-fuchsia-500 animate-pulse" />
              <h3 className="text-xs font-semibold tracking-wider uppercase text-slate-500 dark:text-slate-400">
                Progreso Anual de Cumplimiento
              </h3>
            </div>
            <div className="flex flex-wrap items-baseline gap-1.5 mt-1.5">
              <span className="text-2xl font-bold text-slate-900 dark:text-white">
                {totals.instalado.toLocaleString()}
              </span>
              <span className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400 mr-1.5">
                Instalados
              </span>
              <span className="text-2xl font-bold text-slate-900 dark:text-white">
                de {totals.planificado.toLocaleString()}
              </span>
              <span className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Planificados
              </span>
            </div>
          </div>
          <div className="text-left md:text-right">
            <span className="text-4xl font-extrabold tracking-tight bg-gradient-to-r from-fuchsia-600 to-purple-600 dark:from-fuchsia-400 dark:to-purple-400 bg-clip-text text-transparent">
              {totals.porcentaje.toFixed(1)}%
            </span>
            <p className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500 tracking-widest mt-0.5">META TOTAL POA</p>
          </div>
        </div>

        <div className="relative pt-1">
          <Progress 
            value={totals.porcentaje} 
            className="h-3 w-full bg-slate-200 dark:bg-slate-700/80 border-2 border-slate-400 dark:border-slate-500 rounded-full [&>div]:bg-blue-500 shadow-inner" 
          />
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        <Card className="border-border bg-card overflow-hidden">
          <CardHeader className="pb-3 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-lg font-semibold text-foreground flex items-center gap-2">
              <MapIcon className="h-5 w-5 text-primary" /> Avance por Estado
            </CardTitle>
            {filterEstado !== "all" && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setFilterEstado("all")}
                className="h-7 px-2 text-xs gap-1 bg-purple-500/10 text-purple-600 dark:text-purple-400 hover:bg-purple-500/20 border-none shadow-sm transition-colors"
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </Button>
            )}
          </CardHeader>
          <CardContent className="h-[540px] p-0 relative">
            {!isLoading && !noData && (
              <Suspense fallback={<div className="flex items-center justify-center h-full"><div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary" /></div>}>
                <VenezuelaMap
                  data={comparacionEstado.map(item => ({ name: item.estado, value: item.porcentaje }))}
                  resetKey={mapResetKey}
                  selectedState={filterEstado !== "all" ? filterEstado : undefined}
                  onStateClick={(name) => setFilterEstado(prev => prev === name ? "all" : name)}
                  isPercentage={true}
                  tooltipSuffix="% de cumplimiento"
                />
              </Suspense>
            )}
          </CardContent>
        </Card>

        <Card className="border-border bg-card">
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-lg font-semibold text-foreground">Detalle por Estado</CardTitle>
            <button
              onClick={() => setSortDirEstado(d => d === "desc" ? "asc" : "desc")}
              className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium text-muted-foreground hover:bg-muted transition-colors"
            >
              {sortDirEstado === "desc" ? <><ArrowDown className="h-3 w-3" /> Mayor a menor</> : <><ArrowUp className="h-3 w-3" /> Menor a mayor</>}
            </button>
          </CardHeader>
          <CardContent className="h-[540px] p-4">
            <div className="overflow-auto h-full max-h-full rounded-lg border border-border/50">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-muted/80 backdrop-blur-sm z-10">
                  <tr>
                    <th className="text-left py-2 px-3 font-semibold text-muted-foreground text-xs uppercase tracking-wider">Estado</th>
                    <th className="text-right py-2 px-3 font-semibold text-muted-foreground text-xs uppercase tracking-wider">Plan</th>
                    <th className="text-right py-2 px-3 font-semibold text-muted-foreground text-xs uppercase tracking-wider">Inst.</th>
                    <th className="text-right py-2 px-3 font-semibold text-muted-foreground text-xs uppercase tracking-wider">%</th>
                  </tr>
                </thead>
                <tbody>
                  {comparacionEstado.sort((a, b) => sortDirEstado === "desc" ? b.porcentaje - a.porcentaje : a.porcentaje - b.porcentaje).map((item) => (
                    <tr 
                      key={item.estado} 
                      ref={(el) => { rowRefs.current[item.estado] = el; }}
                      onClick={() => setFilterEstado(prev => prev === item.estado ? "all" : item.estado)}
                      className={`border-t border-border/30 cursor-pointer transition-all duration-200 ${filterEstado === item.estado ? "bg-primary/25 border-l-4 border-l-primary" : "hover:bg-muted/30 border-l-4 border-l-transparent"}`}
                    >
                      <td className="py-2.5 px-3 text-foreground font-medium truncate">{item.estado}</td>
                      <td className="py-2.5 px-3 text-right text-muted-foreground">{item.planificado.toLocaleString()}</td>
                      <td className="py-2.5 px-3 text-right text-muted-foreground">{item.instalado.toLocaleString()}</td>
                      <td className={`py-2.5 px-3 text-right font-bold ${getProgressClass(item.porcentaje)}`}>{item.porcentaje.toFixed(1)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>

      <OdnTable data={filteredGponForTable} />
    </div>
  );
};

export default PlanConstruido;
