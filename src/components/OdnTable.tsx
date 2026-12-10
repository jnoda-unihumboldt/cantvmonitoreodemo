import { useState, useMemo, useEffect } from "react";
import { Search, ChevronLeft, ChevronRight } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { parseNumber } from "@/lib/data-utils";

interface OdnTableProps {
  data: any[];
  title?: string;
  description?: string;
}

export const OdnTable = ({ data, title = "Detalle de ODN", description = "Resumen de puertos certificados por terminal óptica (ODN)" }: OdnTableProps) => {
  const [odnSearch, setOdnSearch] = useState("");
  const [odnTablePage, setOdnTablePage] = useState(0);
  const ODN_PAGE_SIZE = 10;

  const odnTableData = useMemo(() => {
    const map: Record<string, { odn: string; puertos: number; region: string; estado: string; central?: string }> = {};
    
    data.forEach((r: any) => {
      const odnName = r.odn;
      // Skip if ODN is empty, null, or undefined to avoid "Sin ODN" duplicates/errors
      if (!odnName || odnName.trim() === "") return;

      if (!map[odnName]) {
        map[odnName] = { 
          odn: odnName, 
          puertos: 0,
          region: r.region || "",
          estado: r.estado || "",
          central: r.central || ""
        };
      }
      map[odnName].puertos += (Number(r.puertos_certificados) || 0);
    });

    let result = Object.values(map);

    if (odnSearch) {
      const s = odnSearch.toLowerCase();
      result = result.filter(r => r.odn.toLowerCase().includes(s));
    }

    return result.sort((a, b) => b.puertos - a.puertos);
  }, [data, odnSearch]);

  const totalOdnPages = Math.ceil(odnTableData.length / ODN_PAGE_SIZE);
  const pagedOdnData = odnTableData.slice(odnTablePage * ODN_PAGE_SIZE, (odnTablePage + 1) * ODN_PAGE_SIZE);

  const maxPuertosInTable = useMemo(() => {
    if (odnTableData.length === 0) return 0;
    return Math.max(...odnTableData.map(r => r.puertos));
  }, [odnTableData]);

  useEffect(() => {
    setOdnTablePage(0);
  }, [data, odnSearch]);

  return (
    <Card className="bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/50 shadow-lg mt-6">
      <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between space-y-2 sm:space-y-0 pb-3">
        <div>
          <CardTitle className="text-lg font-bold text-slate-900 dark:text-white">{title}</CardTitle>
          <CardDescription className="text-slate-600 dark:text-slate-400">{description}</CardDescription>
        </div>
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Badge variant="outline" className="font-normal h-9 px-3 flex items-center justify-center text-xs whitespace-nowrap">
            {odnTableData.length} Registros
          </Badge>
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Buscar ODN..."
              className="pl-8 h-9 text-sm bg-white dark:bg-slate-700 border-slate-300 dark:border-slate-600 text-slate-900 dark:text-white"
              value={odnSearch}
              onChange={(e) => setOdnSearch(e.target.value)}
            />
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        <div className="rounded-md border-t border-slate-200 dark:border-slate-700/50">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50 hover:bg-muted/50 dark:bg-slate-700/50 dark:hover:bg-slate-700/50">
                <TableHead className="font-bold py-3 text-slate-700 dark:text-slate-200">Nombre de ODN</TableHead>
                <TableHead className="font-bold py-3 text-slate-700 dark:text-slate-200">Central</TableHead>
                <TableHead className="font-bold py-3 text-slate-700 dark:text-slate-200">Región</TableHead>
                <TableHead className="font-bold py-3 text-slate-700 dark:text-slate-200">Estado</TableHead>
                <TableHead className="font-bold text-right py-3 pr-6 text-slate-700 dark:text-slate-200">Puertos Certificados</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pagedOdnData.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="h-24 text-center text-muted-foreground dark:text-slate-400">
                    No se encontraron resultados para los filtros aplicados.
                  </TableCell>
                </TableRow>
              ) : (
                pagedOdnData.map((row, idx) => (
                  <TableRow key={idx} className="hover:bg-muted/30 dark:hover:bg-slate-800/50 transition-colors">
                    <TableCell className="font-medium py-3 text-slate-900 dark:text-white">{row.odn}</TableCell>
                    <TableCell className="py-3 text-xs text-slate-700 dark:text-slate-300">{row.central}</TableCell>
                    <TableCell className="py-3 text-xs text-slate-700 dark:text-slate-300">{row.region}</TableCell>
                    <TableCell className="py-3 text-xs text-slate-700 dark:text-slate-300">{row.estado}</TableCell>
                    <TableCell className="text-right py-3 pr-6">
                      <div className="flex items-center justify-end gap-3">
                        <div className="w-24 hidden sm:block">
                          <Progress 
                            value={maxPuertosInTable > 0 ? (row.puertos / maxPuertosInTable) * 100 : 0} 
                            className="h-1.5"
                            indicatorClassName="bg-blue-500"
                          />
                        </div>
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300">
                          {row.puertos.toLocaleString()}
                        </span>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
        
        {totalOdnPages > 1 && (
          <div className="flex items-center justify-end space-x-2 p-4 border-t border-slate-200 dark:border-slate-700/50 bg-muted/10 dark:bg-slate-800/30">
            <span className="text-xs text-muted-foreground dark:text-slate-400 mr-2">
              Página {odnTablePage + 1} de {totalOdnPages}
            </span>
            <Button
              variant="outline"
              size="icon"
              className="h-8 w-8 bg-white dark:bg-slate-700 border-slate-300 dark:border-slate-600 text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-600"
              onClick={() => setOdnTablePage(prev => Math.max(0, prev - 1))}
              disabled={odnTablePage === 0}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              size="icon"
              className="h-8 w-8 bg-white dark:bg-slate-700 border-slate-300 dark:border-slate-600 text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-600"
              onClick={() => setOdnTablePage(prev => Math.min(totalOdnPages - 1, prev + 1))}
              disabled={odnTablePage >= totalOdnPages - 1}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
};
