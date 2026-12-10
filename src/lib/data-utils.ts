export const MESES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"
];

export const MESES_UPPER = MESES.map(m => m.toUpperCase());

export function normMes(m: any): string {
  if (!m) return "";
  const s = String(m).trim().toLowerCase();
  const found = MESES.find(mes => mes.toLowerCase() === s);
  return found || "";
}

export function normMesUpper(m: any): string {
  const normalized = normMes(m);
  return normalized ? normalized.toUpperCase() : "";
}

export function gponMesNombre(row: any): string {
  const checkMesStr = (m: any) => {
    if (m) {
      const s = String(m).trim().toLowerCase();
      const found = MESES.find(mes => mes.toLowerCase() === s);
      return found;
    }
    return null;
  };

  const nameMatch = checkMesStr(row.mes) || checkMesStr(row.mes_nombre) || checkMesStr(row.mes_2);
  if (nameMatch) return nameMatch;
  
  const checkMesNum = (m: any) => {
    if (m && !isNaN(parseInt(String(m), 10))) {
       const idx = parseInt(String(m), 10) - 1;
       if (idx >= 0 && idx < 12) return MESES[idx];
    }
    return null;
  };

  const numMatch = checkMesNum(row.mes_numero) || checkMesNum(row.mes) || checkMesNum(row.mes_2);
  if (numMatch) return numMatch;

  return "";
}

export function parseSafeDate(val: any): Date | null {
  if (!val) return null;
  const s = String(val).trim();
  if (!s) return null;

  if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
    const [y, m, d] = s.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, d));
  }
  if (/^\d{2}\/\d{2}\/\d{4}/.test(s)) {
    const [d, m, y] = s.split("/").map(Number);
    return new Date(Date.UTC(y, m - 1, d));
  }
  
  // Soporte para fechas seriales de Excel (ej: 45688 -> ~Enero 2025)
  if (/^\d{5}$/.test(s)) {
    const serial = parseInt(s, 10);
    // Rango razonable para fechas modernas: 30000 (1982) a 60000 (2064)
    if (serial > 30000 && serial < 60000) {
      // Excel 1900 date system: el día 1 es 1 de Enero de 1900.
      // Debido al bug de año bisiesto de Excel (cuenta 1900 como bisiesto), 
      // restamos 1 día para fechas > 28 feb 1900.
      const excelEpoch = new Date(Date.UTC(1899, 11, 30)); // 30 Diciembre 1899
      return new Date(excelEpoch.getTime() + serial * 86400000);
    }
  }

  const d = new Date(s);
  if (isNaN(d.getTime())) return null;
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

export function parseNumber(val: any): number {
  if (typeof val === "number") return val;
  if (!val) return 0;
  const parsed = parseFloat(String(val).replace(/,/g, ""));
  return isNaN(parsed) ? 0 : parsed;
}

export function normalizeRegion(r: string | null): string {
  if (!r) return "";
  const s = r.toUpperCase().trim();
  if (s === "LOS ANDES" || s === "ANDES") return "ANDES";
  if (s === "CENTRO" || s === "CENTRAL") return "CENTRAL";
  if (s === "LOS LLANOS" || s === "LLANOS") return "LLANOS";
  return s;
}

export function normalizeStr(s: string | null): string {
  if (!s) return "";
  return s.normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .trim();
}

/**
 * Gets the latest year from a dataset based on anio_entrega field.
 * Defaults to the current year if no data is provided.
 */
export function getLatestYear(data: any[]): number {
  if (!data || data.length === 0) return new Date().getFullYear();
  
  const years = data
    .map(r => parseNumber(r.anio_entrega || r.ano_entrega))
    .filter(y => y > 2000); // Filter out invalid/zero years
    
  if (years.length === 0) return new Date().getFullYear();
  return Math.max(...years);
}
