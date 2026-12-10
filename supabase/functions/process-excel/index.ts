import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import * as XLSX from "https://esm.sh/xlsx@0.18.5";
import { neon } from "https://esm.sh/@neondatabase/serverless@0.10.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

// ─── Utilidades ─────────────────────────────────────────────────────────────
function normalizeHeader(h: string): string {
  return String(h ?? "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ")
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
}

/** Encuentra el índice de columna por posibles nombres de cabecera (primera fila) */
function findCol(headers: string[], names: string[]): number {
  const normalized = headers.map(normalizeHeader);
  for (const name of names) {
    const n = normalizeHeader(name);
    const i = normalized.findIndex((h) => h === n || h.includes(n) || n.includes(h));
    if (i >= 0) return i;
  }
  return -1;
}

function cleanStr(val: unknown): string | null {
  if (val === null || val === undefined || val === "") return null;
  return String(val).trim();
}

function cleanInt(val: unknown): number | null {
  if (val === null || val === undefined || val === "") return null;
  const str = String(val).replace(/,/g, "");
  const n = parseInt(str, 10);
  return isNaN(n) ? null : n;
}

function parseDate(val: unknown): string | null {
  if (val === null || val === undefined || val === "") return null;
  if (typeof val === "number") {
    const date = XLSX.SSF.parse_date_code(val);
    if (date) {
      const y = date.y;
      const m = String(date.m).padStart(2, "0");
      const d = String(date.d).padStart(2, "0");
      return `${y}-${m}-${d}`;
    }
  }
  const str = String(val).trim();
  if (!str) return null;
  const d = new Date(str);
  if (isNaN(d.getTime())) return null;
  return d.toISOString().split("T")[0];
}

// ─── GPON 2021-2026.xlsx ────────────────────────────────────────────────────
// Columnas: region, estado, codigo de la central, central, Sub-modalidad, año entrega,
// puertos certificados, mes #, odn, fecha de publicacion de ggpm informa, estatus
interface GponRow {
  region: string | null;
  estado: string | null;
  codigo_central: string | null;
  central: string | null;
  sub_modalidad: string | null;
  anio_entrega: number | null;
  puertos_certificados: number | null;
  mes_numero: number | null;
  odn: string | null;
  fecha_publicacion_ggpm: string | null;
  estatus: string | null;
}

const GPON_HEADERS: { key: keyof GponRow; names: string[] }[] = [
  { key: "region", names: ["region", "región"] },
  { key: "estado", names: ["estado"] },
  { key: "codigo_central", names: ["codigo de la central", "código de la central", "codigo central"] },
  { key: "central", names: ["central"] },
  { key: "sub_modalidad", names: ["sub-modalidad", "sub modalidad"] },
  { key: "anio_entrega", names: ["año entrega", "anio entrega", "año de entrega"] },
  { key: "puertos_certificados", names: ["puertos certificados"] },
  { key: "mes_numero", names: ["mes #", "mes numero", "mes número"] },
  { key: "odn", names: ["odn"] },
  { key: "fecha_publicacion_ggpm", names: ["fecha de publicacion de ggpm informa", "fecha publicacion ggpm", "fecha de publicacion ggpm"] },
  { key: "estatus", names: ["estatus"] },
];

function parseGponByHeaders(sheet: XLSX.WorkSheet): GponRow[] {
  const raw: unknown[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: null });
  if (raw.length < 2) return [];
  const headerRow = (raw[0] ?? []).map((c) => String(c ?? ""));
  const colIndex: Partial<Record<keyof GponRow, number>> = {};
  for (const { key, names } of GPON_HEADERS) {
    const i = findCol(headerRow, names);
    if (i >= 0) colIndex[key] = i;
  }
  const rows: GponRow[] = [];
  for (let i = 1; i < raw.length; i++) {
    const r = raw[i] as unknown[] | undefined;
    if (!r || r.every((c) => c === null || c === "")) continue;
    const get = (k: keyof GponRow) => (colIndex[k] !== undefined ? r[colIndex[k]!] : undefined);
    rows.push({
      region: cleanStr(get("region")),
      estado: cleanStr(get("estado")),
      codigo_central: cleanStr(get("codigo_central")),
      central: cleanStr(get("central")),
      sub_modalidad: cleanStr(get("sub_modalidad")),
      anio_entrega: cleanInt(get("anio_entrega")),
      puertos_certificados: cleanInt(get("puertos_certificados")),
      mes_numero: cleanInt(get("mes_numero")),
      odn: cleanStr(get("odn")),
      fecha_publicacion_ggpm: parseDate(get("fecha_publicacion_ggpm")),
      estatus: cleanStr(get("estatus")),
    });
  }
  return rows;
}

// ─── Plan POA 2026.xlsx ────────────────────────────────────────────────────
// Columnas: region, estado, mes, puertos a construir
interface PoaRow {
  region: string | null;
  estado: string | null;
  mes: string | null;
  puertos_construir: number | null;
}

const POA_HEADERS: { key: keyof PoaRow; names: string[] }[] = [
  { key: "region", names: ["region", "región"] },
  { key: "estado", names: ["estado"] },
  { key: "mes", names: ["mes"] },
  { key: "puertos_construir", names: ["puertos a construir", "puertos a construir."] },
];

function parsePoaByHeaders(sheet: XLSX.WorkSheet): PoaRow[] {
  const raw: unknown[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: null });
  if (raw.length < 2) return [];
  const headerRow = (raw[0] ?? []).map((c) => String(c ?? ""));
  const colIndex: Partial<Record<keyof PoaRow, number>> = {};
  for (const { key, names } of POA_HEADERS) {
    const i = findCol(headerRow, names);
    if (i >= 0) colIndex[key] = i;
  }
  const rows: PoaRow[] = [];
  for (let i = 1; i < raw.length; i++) {
    const r = raw[i] as unknown[] | undefined;
    if (!r || r.every((c) => c === null || c === "")) continue;
    const region = cleanStr(colIndex.region !== undefined ? r[colIndex.region] : undefined);
    const estado = cleanStr(colIndex.estado !== undefined ? r[colIndex.estado] : undefined);
    const mes = cleanStr(colIndex.mes !== undefined ? r[colIndex.mes] : undefined);
    const puertos = cleanInt(colIndex.puertos_construir !== undefined ? r[colIndex.puertos_construir] : undefined);
    if (region?.toUpperCase() === "REGIÓN" || estado?.toUpperCase() === "ESTADO") continue;
    if (!region && !estado && puertos == null) continue;
    rows.push({ region, estado, mes, puertos_construir: puertos ?? null });
  }
  return rows;
}

// ─── Avance OLT.xlsx ────────────────────────────────────────────────────────
// Columnas: region, estado, cc central, nombre de la central, cantidad olt, proveedor, modelo,
// modelo de contratacion, tarjetas, puertos, tarjetas insertadas, fechas ultima inserccion,
// fecha de instalacion real/estimada, fecha de aceptacion/migracion, estatus olt, avance, olt plan 100 (huawei)
interface OltRow {
  region: string | null;
  estado: string | null;
  cc_central: string | null;
  nombre_central: string | null;
  cantidad_olt: number | null;
  proveedor_original: string | null;
  modelo_original: string | null;
  proveedor_actual: string | null;
  modelo_actual: string | null;
  modelo_contratacion: string | null;
  tarjetas: number | null;
  puertos: number | null;
  tarjetas_insertadas: number | null;
  fecha_ultima_inserccion: string | null;
  fecha_instalacion_real_estimada: string | null;
  fecha_aceptacion_migracion: string | null;
  estatus_olt: string | null;
  avance: string | null;
  olt_plan_100_huawei: string | null;
}

const OLT_HEADERS: { key: keyof OltRow; names: string[] }[] = [
  { key: "region", names: ["region", "región"] },
  { key: "estado", names: ["estado"] },
  { key: "cc_central", names: ["cc central"] },
  { key: "nombre_central", names: ["nombre de la central", "nombre central"] },
  { key: "cantidad_olt", names: ["cantidad olt"] },
  { key: "proveedor_original", names: ["proveedor original", "proveedor"] },
  { key: "modelo_original", names: ["modelo original", "modelo"] },
  { key: "proveedor_actual", names: ["proveedor actual"] },
  { key: "modelo_actual", names: ["modelo actual"] },
  { key: "modelo_contratacion", names: ["modelo de contratacion", "modelo de contratación"] },
  { key: "tarjetas", names: ["tarjetas"] },
  { key: "puertos", names: ["puertos"] },
  { key: "tarjetas_insertadas", names: ["tarjetas insertadas"] },
  { key: "fecha_ultima_inserccion", names: ["fechas ultima inserccion", "fecha ultima inserccion", "fechas última inserción"] },
  { key: "fecha_instalacion_real_estimada", names: ["fecha de instalacion real/estimada", "fecha instalacion real estimada"] },
  { key: "fecha_aceptacion_migracion", names: ["fecha de aceptacion/migracion", "fecha aceptacion migracion"] },
  { key: "estatus_olt", names: ["estatus olt"] },
  { key: "avance", names: ["avance"] },
  { key: "olt_plan_100_huawei", names: ["olt plan 100 (huawei)", "olt plan 100 huawei"] },
];

function parseOltByHeaders(sheet: XLSX.WorkSheet): OltRow[] {
  const raw: unknown[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: null });
  if (raw.length < 2) return [];
  const headerRow = (raw[0] ?? []).map((c) => String(c ?? ""));
  const colIndex: Partial<Record<keyof OltRow, number>> = {};
  for (const { key, names } of OLT_HEADERS) {
    const i = findCol(headerRow, names);
    if (i >= 0) colIndex[key] = i;
  }
  const rows: OltRow[] = [];
  const get = (r: unknown[], k: keyof OltRow) => (colIndex[k] !== undefined ? r[colIndex[k]!] : undefined);
  for (let i = 1; i < raw.length; i++) {
    const r = raw[i] as unknown[] | undefined;
    if (!r || r.every((c) => c === null || c === "")) continue;
    rows.push({
      region: cleanStr(get(r, "region")),
      estado: cleanStr(get(r, "estado")),
      cc_central: cleanStr(get(r, "cc_central")),
      nombre_central: cleanStr(get(r, "nombre_central")),
      cantidad_olt: cleanInt(get(r, "cantidad_olt")),
      proveedor_original: cleanStr(get(r, "proveedor_original")),
      modelo_original: cleanStr(get(r, "modelo_original")),
      proveedor_actual: cleanStr(get(r, "proveedor_actual")),
      modelo_actual: cleanStr(get(r, "modelo_actual")),
      modelo_contratacion: cleanStr(get(r, "modelo_contratacion")),
      tarjetas: cleanInt(get(r, "tarjetas")),
      puertos: cleanInt(get(r, "puertos")),
      tarjetas_insertadas: cleanInt(get(r, "tarjetas_insertadas")),
      fecha_ultima_inserccion: parseDate(get(r, "fecha_ultima_inserccion")),
      fecha_instalacion_real_estimada: parseDate(get(r, "fecha_instalacion_real_estimada")),
      fecha_aceptacion_migracion: parseDate(get(r, "fecha_aceptacion_migracion")),
      estatus_olt: cleanStr(get(r, "estatus_olt")),
      avance: cleanStr(get(r, "avance")),
      olt_plan_100_huawei: cleanStr(get(r, "olt_plan_100_huawei")),
    });
  }
  return rows;
}

// ─── Preview TXT ─────────────────────────────────────────────────────────────
function generateTxtPreview(
  sheetName: string,
  headers: string[],
  rows: Record<string, unknown>[]
): string {
  const lines: string[] = [];
  lines.push(`===== Resumen: ${sheetName} =====`);
  lines.push(`Filas: ${rows.length}, Columnas: ${headers.length}`);
  lines.push(`Columnas: ${headers.join(", ")}`);
  lines.push("");
  lines.push("-- Todas las filas --");
  const widths = headers.map((h) => h.length);
  for (const row of rows) {
    headers.forEach((h, i) => {
      const val = String(row[h] ?? "");
      if (val.length > widths[i]) widths[i] = Math.min(val.length, 40);
    });
  }
  lines.push(headers.map((h, i) => h.padEnd(widths[i])).join("  "));
  for (const row of rows) {
    lines.push(
      headers.map((h, i) => String(row[h] ?? "").padEnd(widths[i])).join("  ")
    );
  }
  lines.push("");
  return lines.join("\n");
}

// ─── Neon helper ────────────────────────────────────────────────────────────
function getNeonSql() {
  const neonUrl = Deno.env.get("NEON_DATABASE_URL");
  console.log("NEON_DATABASE_URL present:", !!neonUrl);
  if (!neonUrl) {
    console.error("NEON_DATABASE_URL not configured");
    return null;
  }
  try {
    const sql = neon(neonUrl);
    console.log("Neon connection created successfully");
    return sql;
  } catch (e) {
    console.error("Failed to create Neon connection:", e);
    return null;
  }
}

// deno-lint-ignore no-explicit-any
async function neonExec(sql: any, query: string, params: unknown[] = []) {
  try {
    const result = await sql(query, params);
    return result;
  } catch (e) {
    console.error("Neon query error:", e);
    console.error("Query:", query.substring(0, 100));
    throw e;
  }
}

// ─── Handler ────────────────────────────────────────────────────────────────
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "No autorizado" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const neonSql = getNeonSql();
    if (neonSql) {
      await neonExec(neonSql, `CREATE TABLE IF NOT EXISTS upload_logs (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        endpoint_type TEXT NOT NULL,
        file_name TEXT NOT NULL,
        uploaded_by TEXT,
        uploaded_email TEXT,
        records_count INTEGER,
        uploaded_at TIMESTAMPTZ DEFAULT now()
      )`);
    }

    const userClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user }, error: userError } = await userClient.auth.getUser();
    if (userError || !user) {
      return new Response(JSON.stringify({ error: "No autorizado" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const formData = await req.formData();
    const fileGpon = formData.get("file_gpon") as File | null;
    const filePoa = formData.get("file_poa") as File | null;
    const fileOlt = formData.get("file_olt") as File | null;
    // Compatibilidad: si envían un solo "file", lo usamos según el nombre
    const singleFile = formData.get("file") as File | null;
    const files: { type: "gpon" | "poa" | "olt"; file: File }[] = [];
    if (fileGpon?.size) files.push({ type: "gpon", file: fileGpon });
    if (filePoa?.size) files.push({ type: "poa", file: filePoa });
    if (fileOlt?.size) files.push({ type: "olt", file: fileOlt });
    if (singleFile?.size && files.length === 0) {
      const name = (singleFile.name ?? "").toLowerCase();
      if (name.includes("gpon") && name.includes("2021")) files.push({ type: "gpon", file: singleFile });
      else if (name.includes("plan poa") && name.includes("2026")) files.push({ type: "poa", file: singleFile });
      else if (name.includes("avance") && name.includes("olt")) files.push({ type: "olt", file: singleFile });
      else files.push({ type: "gpon", file: singleFile }); // fallback
    }

    if (files.length === 0) {
      return new Response(
        JSON.stringify({
          error: "Debe subir al menos un archivo: GPON 2021-2026.xlsx, Plan POA 2026.xlsx y/o Avance OLT.xlsx",
        }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const results: { sheet: string; rows: number; txtUrl?: string }[] = [];
    const timestamp = new Date().toISOString().replace(/[:.]/g, "-");

    for (const { type, file } of files) {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(new Uint8Array(buffer), { type: "array" });
      const sheet = workbook.Sheets[workbook.SheetNames[0] ?? ""];
      if (!sheet) continue;

      if (type === "gpon") {
        const rows = parseGponByHeaders(sheet);
        if (rows.length === 0) continue;
        // Insert into Supabase
        await supabase.from("gpon_historico").delete().neq("id", "00000000-0000-0000-0000-000000000000");
        for (let i = 0; i < rows.length; i += 100) {
          const batch = rows.slice(i, i + 100);
          const { error } = await supabase.from("gpon_historico").insert(batch);
          if (error) console.error("Insert error gpon_historico:", error);
        }
        // Insert into Neon
        if (neonSql) {
          await neonExec(neonSql, `CREATE TABLE IF NOT EXISTS gpon_historico (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            region TEXT, estado TEXT, codigo_central TEXT, central TEXT,
            sub_modalidad TEXT, anio_entrega INTEGER, puertos_certificados INTEGER,
            mes_numero INTEGER, odn TEXT, fecha_publicacion_ggpm DATE, estatus TEXT,
            created_at TIMESTAMPTZ DEFAULT now()
          )`);
          await neonExec(neonSql, "TRUNCATE TABLE gpon_historico");
          for (const row of rows) {
            await neonExec(neonSql,
              `INSERT INTO gpon_historico (region, estado, codigo_central, central, sub_modalidad, anio_entrega, puertos_certificados, mes_numero, odn, fecha_publicacion_ggpm, estatus)
               VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
              [row.region, row.estado, row.codigo_central, row.central, row.sub_modalidad, row.anio_entrega, row.puertos_certificados, row.mes_numero, row.odn, row.fecha_publicacion_ggpm, row.estatus]
            );
          }
          console.log(`Neon: ${rows.length} rows inserted into gpon_historico`);
        }
        const headers = GPON_HEADERS.map((h) => h.key);
        const txt = generateTxtPreview("GPON 2021-2026", headers, rows as unknown as Record<string, unknown>[]);
        const txtPath = `preview_gpon_${timestamp}.txt`;
        await supabase.storage.from("txt-previews").upload(txtPath, new Blob([txt], { type: "text/plain" }));
        const { data: urlData } = supabase.storage.from("txt-previews").getPublicUrl(txtPath);
        results.push({ sheet: "GPON 2021-2026", rows: rows.length, txtUrl: urlData?.publicUrl });
      } else if (type === "poa") {
        const rows = parsePoaByHeaders(sheet);
        if (rows.length === 0) continue;
        await supabase.from("plan_poa_2026").delete().neq("id", "00000000-0000-0000-0000-000000000000");
        for (let i = 0; i < rows.length; i += 100) {
          const batch = rows.slice(i, i + 100);
          const { error } = await supabase.from("plan_poa_2026").insert(batch);
          if (error) console.error("Insert error plan_poa_2026:", error);
        }
        // Insert into Neon
        if (neonSql) {
          await neonExec(neonSql, `CREATE TABLE IF NOT EXISTS plan_poa_2026 (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            region TEXT, estado TEXT, mes TEXT, puertos_construir INTEGER,
            created_at TIMESTAMPTZ DEFAULT now()
          )`);
          await neonExec(neonSql, "TRUNCATE TABLE plan_poa_2026");
          for (const row of rows) {
            await neonExec(neonSql,
              `INSERT INTO plan_poa_2026 (region, estado, mes, puertos_construir) VALUES ($1,$2,$3,$4)`,
              [row.region, row.estado, row.mes, row.puertos_construir]
            );
          }
          console.log(`Neon: ${rows.length} rows inserted into plan_poa_2026`);
        }
        const headers = POA_HEADERS.map((h) => h.key);
        const txt = generateTxtPreview("Plan POA 2026", headers, rows as unknown as Record<string, unknown>[]);
        const txtPath = `preview_poa_${timestamp}.txt`;
        await supabase.storage.from("txt-previews").upload(txtPath, new Blob([txt], { type: "text/plain" }));
        const { data: urlData } = supabase.storage.from("txt-previews").getPublicUrl(txtPath);
        results.push({ sheet: "Plan POA 2026", rows: rows.length, txtUrl: urlData?.publicUrl });
      } else if (type === "olt") {
        const rows = parseOltByHeaders(sheet);
        if (rows.length === 0) continue;
        await supabase.from("avance_olt").delete().neq("id", "00000000-0000-0000-0000-000000000000");
        for (let i = 0; i < rows.length; i += 100) {
          const batch = rows.slice(i, i + 100);
          const { error } = await supabase.from("avance_olt").insert(batch);
          if (error) console.error("Insert error avance_olt:", error);
        }
        // Insert into Neon
        if (neonSql) {
          await neonExec(neonSql, `CREATE TABLE IF NOT EXISTS avance_olt (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            region TEXT, estado TEXT, cc_central TEXT, nombre_central TEXT,
            cantidad_olt INTEGER, proveedor_original TEXT, modelo_original TEXT, 
            proveedor_actual TEXT, modelo_actual TEXT, modelo_contratacion TEXT,
            tarjetas INTEGER, puertos INTEGER, tarjetas_insertadas INTEGER,
            fecha_ultima_inserccion DATE, fecha_instalacion_real_estimada DATE,
            fecha_aceptacion_migracion DATE, estatus_olt TEXT, avance TEXT,
            olt_plan_100_huawei TEXT, created_at TIMESTAMPTZ DEFAULT now()
          )`);
          await neonExec(neonSql, "TRUNCATE TABLE avance_olt");
          for (const row of rows) {
            await neonExec(neonSql,
              `INSERT INTO avance_olt (region, estado, cc_central, nombre_central, cantidad_olt, proveedor_original, modelo_original, proveedor_actual, modelo_actual, modelo_contratacion, tarjetas, puertos, tarjetas_insertadas, fecha_ultima_inserccion, fecha_instalacion_real_estimada, fecha_aceptacion_migracion, estatus_olt, avance, olt_plan_100_huawei)
               VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)`,
              [row.region, row.estado, row.cc_central, row.nombre_central, row.cantidad_olt, row.proveedor_original, row.modelo_original, row.proveedor_actual, row.modelo_actual, row.modelo_contratacion, row.tarjetas, row.puertos, row.tarjetas_insertadas, row.fecha_ultima_inserccion, row.fecha_instalacion_real_estimada, row.fecha_aceptacion_migracion, row.estatus_olt, row.avance, row.olt_plan_100_huawei]
            );
          }
          console.log(`Neon: ${rows.length} rows inserted into avance_olt`);
        }
        const headers = OLT_HEADERS.map((h) => h.key);
        const txt = generateTxtPreview("Avance OLT", headers, rows as unknown as Record<string, unknown>[]);
        const txtPath = `preview_olt_${timestamp}.txt`;
        await supabase.storage.from("txt-previews").upload(txtPath, new Blob([txt], { type: "text/plain" }));
        const { data: urlData } = supabase.storage.from("txt-previews").getPublicUrl(txtPath);
        results.push({ sheet: "Avance OLT", rows: rows.length, txtUrl: urlData?.publicUrl });
      }
    }

    // Guardar archivos subidos en storage
    for (const { file } of files) {
      const buffer = await file.arrayBuffer();
      await supabase.storage
        .from("excel-files")
        .upload(`${timestamp}_${file.name}`, new Blob([buffer]), { contentType: file.type });
    }

    return new Response(
      JSON.stringify({
        success: true,
        message: `Procesados ${results.length} archivo(s)`,
        results,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("Error processing Excel:", error);
    return new Response(
      JSON.stringify({ error: "Error procesando el archivo", details: String(error) }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
