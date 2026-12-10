// vite-plugin-backend.js
// Este plugin inyecta el servidor Express dentro del proceso de Vite durante desarrollo.
// Esto evita el problema de que 'node server.js' se cierre inesperadamente.

import { Pool } from 'pg';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import multer from 'multer';
import * as xlsx from 'xlsx';
import {
  mockState,
  isDemoMode,
  demoLogin,
  demoGetUsuarios,
  demoCreateUsuario,
  demoUpdateUsuario,
  demoDeleteUsuario,
  demoCreateShare,
  demoGetShare,
  demoUploadExcel,
} from './api/mockData.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.join(__dirname, '.env') });

const upload = multer({ storage: multer.memoryStorage() });
const DEMO_MODE = isDemoMode();

let pool = null;

if (DEMO_MODE) {
  console.log('[DEMO MODE] Usando datos ficticios en memoria (sin BD)');
} else {
  const dbConfig = process.env.DATABASE_URL
    ? { connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } }
    : {
        host: process.env.PGHOST || '127.0.0.1',
        port: process.env.PGPORT || 5432,
        database: process.env.PGDATABASE || 'db_gpon',
        user: process.env.PGUSER || 'postgres',
        password: process.env.PGPASSWORD || '',
        ssl: { rejectUnauthorized: false },
      };

  pool = new Pool(dbConfig);

  pool.query('SELECT NOW()', (err) => {
    if (err) {
      console.error('❌ [Vite Plugin] Error conectando a PostgreSQL:', err.message);
    } else {
      console.log('✅ [Vite Plugin] Conexión a PostgreSQL establecida con éxito.');
    }
  });
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        resolve({});
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(data));
}

export default function backendPlugin() {
  return {
    name: 'vite-backend-plugin',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = (req.url || '').split('?')[0];
        const method = req.method;

        // ---- GET /api/health ----
        if (url === '/api/health' && method === 'GET') {
          return sendJson(res, 200, {
            status: 'ok',
            mode: DEMO_MODE ? 'demo' : 'database',
            message: DEMO_MODE
              ? 'API (Vite Plugin) funcionando en MODO DEMO'
              : 'API (Vite Plugin) funcionando',
          });
        }

        // ---- POST /api/login ----
        if (url === '/api/login' && method === 'POST') {
          const body = await parseBody(req);
          const { email, password } = body;
          if (DEMO_MODE) {
            const result = demoLogin(email, password);
            return sendJson(res, result.status, result.body);
          }
          if (!email || !password) return sendJson(res, 400, { error: 'Faltan credenciales' });
          try {
            const { rows } = await pool.query(
              'SELECT id, nombre, email, rol FROM usuarios WHERE email = $1 AND password_hash = $2',
              [email, password]
            );
            if (rows.length === 0) return sendJson(res, 401, { error: 'Credenciales incorrectas' });
            return sendJson(res, 200, { message: 'Inicio de sesión exitoso', user: rows[0] });
          } catch (err) {
            return sendJson(res, 500, { error: 'Error en el inicio de sesión' });
          }
        }

        // ---- GET /api/gpon ----
        if (url === '/api/gpon' && method === 'GET') {
          if (DEMO_MODE) return sendJson(res, 200, mockState.gponHistorico);
          try {
            const { rows } = await pool.query(
              `SELECT region, central,
                CASE WHEN ano_entrega ~ '^[0-9]+$' THEN CAST(ano_entrega AS INTEGER) ELSE NULL END AS anio_entrega,
                estado, puertos_certificados, odn, sub_modalidad, mes, mes_2,
                fecha_de_publicacion_de_ggpm_informa
              FROM gpon_historico
              WHERE LOWER(COALESCE(region,'')) NOT IN ('total', 'total general')
                AND LOWER(COALESCE(estado,'')) NOT IN ('total', 'total general')`
            );
            return sendJson(res, 200, rows);
          } catch (err) {
            console.error('[API] Error GET /api/gpon:', err.message);
            return sendJson(res, 500, { error: 'Error obteniendo datos GPON: ' + err.message });
          }
        }

        // ---- GET /api/poa ----
        if (url === '/api/poa' && method === 'GET') {
          if (DEMO_MODE) return sendJson(res, 200, mockState.planPoa);
          try {
            const { rows } = await pool.query('SELECT * FROM plan_poa_2026');
            return sendJson(res, 200, rows);
          } catch (err) {
            return sendJson(res, 500, { error: 'Error obteniendo POA' });
          }
        }

        // ---- GET /api/olt ----
        if (url === '/api/olt' && method === 'GET') {
          if (DEMO_MODE) return sendJson(res, 200, mockState.avanceOlt);
          try {
            const { rows } = await pool.query('SELECT * FROM avance_olt');
            return sendJson(res, 200, rows);
          } catch (err) {
            return sendJson(res, 500, { error: 'Error obteniendo OLT' });
          }
        }

        // ---- GET /api/usuarios ----
        if (url === '/api/usuarios' && method === 'GET') {
          if (DEMO_MODE) return sendJson(res, 200, demoGetUsuarios());
          try {
            const { rows } = await pool.query('SELECT id, nombre, email, rol, created_at FROM usuarios ORDER BY id ASC');
            return sendJson(res, 200, rows);
          } catch (err) {
            return sendJson(res, 500, { error: 'Error obteniendo usuarios' });
          }
        }

        // ---- POST /api/usuarios ----
        if (url === '/api/usuarios' && method === 'POST') {
          const body = await parseBody(req);
          if (DEMO_MODE) {
            const result = demoCreateUsuario(body);
            return sendJson(res, result.status, result.body);
          }
          const { nombre, email, password_hash, rol } = body;
          if (!nombre || !email || !password_hash || !rol) return sendJson(res, 400, { error: 'Faltan campos' });
          try {
            const { rows } = await pool.query(
              'INSERT INTO usuarios (nombre, email, password_hash, rol) VALUES ($1, $2, $3, $4) RETURNING id, nombre, email, rol, created_at',
              [nombre, email, password_hash, rol]
            );
            return sendJson(res, 201, rows[0]);
          } catch (err) {
            return sendJson(res, 500, { error: 'Error creando usuario' });
          }
        }

        // ---- PUT /api/usuarios/:id ----
        const putUsuario = url.match(/^\/api\/usuarios\/(\d+)$/);
        if (putUsuario && method === 'PUT') {
          const id = putUsuario[1];
          const body = await parseBody(req);
          if (DEMO_MODE) {
            const result = demoUpdateUsuario(id, body);
            return sendJson(res, result.status, result.body);
          }
          const { nombre, email, password_hash, rol } = body;
          try {
            let q = 'UPDATE usuarios SET nombre=$1, email=$2, rol=$3';
            let params = [nombre, email, rol, id];
            if (password_hash) {
              q += ', password_hash=$5 WHERE id=$4 RETURNING id, nombre, email, rol, created_at';
              params.push(password_hash);
            } else {
              q += ' WHERE id=$4 RETURNING id, nombre, email, rol, created_at';
            }
            const { rows } = await pool.query(q, params);
            return sendJson(res, 200, rows[0]);
          } catch (err) {
            return sendJson(res, 500, { error: 'Error actualizando usuario' });
          }
        }

        // ---- DELETE /api/usuarios/:id ----
        const delUsuario = url.match(/^\/api\/usuarios\/(\d+)$/);
        if (delUsuario && method === 'DELETE') {
          const id = delUsuario[1];
          if (DEMO_MODE) {
            const result = demoDeleteUsuario(id);
            return sendJson(res, result.status, result.body);
          }
          try {
            await pool.query('DELETE FROM usuarios WHERE id=$1', [id]);
            return sendJson(res, 200, { message: 'Usuario eliminado' });
          } catch (err) {
            return sendJson(res, 500, { error: 'Error eliminando usuario' });
          }
        }

        // ---- POST /api/shares ----
        if (url === '/api/shares' && method === 'POST') {
          const body = await parseBody(req);
          if (DEMO_MODE) {
            const result = demoCreateShare(body);
            return sendJson(res, result.status, result.body);
          }
          const { view_name, filters } = body;
          if (!view_name) return sendJson(res, 400, { error: 'El nombre de la vista es obligatorio' });
          try {
            const { rows } = await pool.query(
              'INSERT INTO shared_views (view_name, filters) VALUES ($1, $2) RETURNING id',
              [view_name, JSON.stringify(filters || {})]
            );
            return sendJson(res, 201, { token: rows[0].id });
          } catch (err) {
            console.error('Error creando share:', err);
            return sendJson(res, 500, { error: 'Error interno al crear el enlace: ' + err.message });
          }
        }

        // ---- GET /api/shares/:token ----
        const shareMatch = url.match(/^\/api\/shares\/(.+)$/);
        if (shareMatch && method === 'GET') {
          const token = shareMatch[1];
          if (DEMO_MODE) {
            const result = demoGetShare(token);
            return sendJson(res, result.status, result.body);
          }
          try {
            const { rows } = await pool.query(
              'SELECT view_name, filters FROM shared_views WHERE id=$1',
              [token]
            );
            if (rows.length === 0) return sendJson(res, 404, { error: 'Enlace no encontrado o expirado' });
            return sendJson(res, 200, rows[0]);
          } catch (err) {
            console.error('Error buscando share:', err);
            return sendJson(res, 404, { error: 'Enlace inválido o no encontrado' });
          }
        }

        // ---- GET /api/upload/last ----
        if (url === '/api/upload/last' && method === 'GET') {
          if (DEMO_MODE) {
            if (!mockState.lastUpload) return sendJson(res, 404, { error: 'No hay registros de carga' });
            return sendJson(res, 200, mockState.lastUpload);
          }
          try {
            const { rows } = await pool.query(
              `SELECT endpoint_type, file_name, uploaded_by, uploaded_email, uploaded_at
               FROM upload_logs
               ORDER BY uploaded_at DESC
               LIMIT 1`
            );
            if (rows.length === 0) return sendJson(res, 404, { error: 'No hay registros de carga' });
            return sendJson(res, 200, rows[0]);
          } catch (err) {
            console.error('Error obteniendo última carga:', err);
            return sendJson(res, 500, { error: 'Error al obtener el último registro de carga' });
          }
        }

        // ---- POST /api/upload/:type ----
        const uploadMatch = url.match(/^\/api\/upload\/(gpon|poa|olt)$/);
        if (uploadMatch && method === 'POST') {
          const uploadType = uploadMatch[1];
          const tableMap = { gpon: 'gpon_historico', poa: 'plan_poa_2026', olt: 'avance_olt' };
          const tableName = tableMap[uploadType];
          // Para el upload usamos multer sobre req/res pasando next
          const handler = upload.single('file');
          handler(req, res, async (err) => {
            if (err || !req.file) return sendJson(res, 400, { error: 'Error procesando archivo' });
            if (DEMO_MODE) {
              try {
                const result = demoUploadExcel(
                  uploadType,
                  req.file.buffer,
                  req.file.originalname,
                  req.body?.uploadedBy,
                  req.body?.uploadedEmail
                );
                return sendJson(res, result.status, result.body);
              } catch (e) {
                return sendJson(res, 500, { error: e.message });
              }
            }
            try {
              const workbook = xlsx.read(req.file.buffer, { type: 'buffer' });
              
              console.log('[Upload] Hojas disponibles:', workbook.SheetNames);
              console.log('[Upload] Total hojas:', workbook.SheetNames.length);
              
              if (!workbook.SheetNames.length) {
                return sendJson(res, 400, { error: 'El archivo Excel no contiene hojas' });
              }
              
              const colRes = await pool.query('SELECT column_name FROM information_schema.columns WHERE table_name=$1', [tableName]);
              const dbColumns = colRes.rows.map((r) => r.column_name);
              
              if (dbColumns.length === 0) {
                return sendJson(res, 500, { error: `No se encontraron columnas para la tabla ${tableName}` });
              }

              // Sanitizar: minúsculas, espacios/puntos/guiones a _, y caracteres especiales (ñ→n, á→a, etc.)
              const sanitize = (k) => String(k).trim().toLowerCase()
                .normalize('NFD').replace(/[\u0300-\u036f]/g, '') // quitar acentos/tildes
                .replace(/ñ/g, 'n').replace(/Ñ/g, 'n')
                .replace(/[\s.\-\/]+/g, '_') // reemplazar espacios, puntos, guiones Y DIAGONALES por _
                .replace(/[^a-z0-9_]/g, ''); // solo alfanuméricos y _

              const dbColumnsFiltered = dbColumns.filter(c => c !== 'id' && c !== 'created_at');

              // Función para verificar si un header coincide con alguna columna de la BD
              // Soporta matching parcial para headers truncados (ej: "fecha_de_publicacion_de_ggpm_i" → "fecha_de_publicacion_de_ggpm_informa")
              const matchesDbColumn = (sanitizedHeader) => {
                if (dbColumnsFiltered.includes(sanitizedHeader)) return true;
                // Matching parcial: si el header tiene al menos 10 chars y alguna columna de la BD empieza con él (o viceversa)
                if (sanitizedHeader.length >= 10) {
                  return dbColumnsFiltered.some(col => col.startsWith(sanitizedHeader) || sanitizedHeader.startsWith(col));
                }
                return false;
              };

              // Buscar en TODAS las hojas la que tenga más coincidencias con la BD
              let bestSheetName = workbook.SheetNames[0];
              let bestSheetMatchCount = 0;
              let bestSheetHeaderRow = -1;
              let bestSheetAllRows = null;
              let bestSheetRowCount = 0;

              for (const sName of workbook.SheetNames) {
                const sheet = workbook.Sheets[sName];
                if (!sheet) continue;
                const rows = xlsx.utils.sheet_to_json(sheet, { header: 1, defval: null });
                
                console.log(`[Upload] Hoja "${sName}": ${rows.length} filas, ${(rows[0] || []).length} columnas en fila 1`);

                for (let i = 0; i < Math.min(rows.length, 20); i++) {
                  const row = rows[i];
                  if (!row || !Array.isArray(row)) continue;
                  const matchCount = row.filter(cell => {
                    if (cell == null) return false;
                    const sanitized = sanitize(String(cell));
                    return matchesDbColumn(sanitized);
                  }).length;
                  // Preferir más coincidencias; en empate, preferir más filas de datos
                  if (matchCount > bestSheetMatchCount || (matchCount === bestSheetMatchCount && matchCount > 0 && rows.length > bestSheetRowCount)) {
                    bestSheetMatchCount = matchCount;
                    bestSheetHeaderRow = i;
                    bestSheetName = sName;
                    bestSheetAllRows = rows;
                    bestSheetRowCount = rows.length;
                  }
                }
              }

              console.log(`[Upload] Mejor hoja: "${bestSheetName}" con ${bestSheetMatchCount} coincidencias en fila ${bestSheetHeaderRow + 1}`);

              // Si no encontramos la mejor hoja aún, usar la primera
              const allRows = bestSheetAllRows || xlsx.utils.sheet_to_json(workbook.Sheets[bestSheetName], { header: 1, defval: null });
              
              // Log detallado de las primeras filas
              console.log('[Upload Debug] Columnas BD:', dbColumnsFiltered);
              for (let i = 0; i < Math.min(allRows.length, 10); i++) {
                const row = allRows[i];
                if (!row) { console.log(`[Upload Debug] Fila ${i+1}: (vacía)`); continue; }
                const cells = row.map(cell => cell != null ? String(cell) : '(null)');
                const sanitizedCells = row.map(cell => cell != null ? sanitize(String(cell)) : '(null)');
                console.log(`[Upload Debug] Fila ${i+1} original: [${cells.join(' | ')}]`);
                console.log(`[Upload Debug] Fila ${i+1} sanitizado: [${sanitizedCells.join(' | ')}]`);
              }

              // Buscar la fila que tiene más coincidencias con las columnas de la BD
              let bestHeaderRow = -1;
              let bestMatchCount = 0;
              
              for (let i = 0; i < Math.min(allRows.length, 20); i++) { // buscar en las primeras 20 filas
                const row = allRows[i];
                if (!row || !Array.isArray(row)) continue;
                const matchCount = row.filter(cell => {
                  if (cell == null) return false;
                  const sanitized = sanitize(String(cell));
                  return dbColumnsFiltered.includes(sanitized);
                }).length;
                console.log(`[Upload Debug] Fila ${i+1}: ${matchCount} coincidencias`);
                if (matchCount > bestMatchCount) {
                  bestMatchCount = matchCount;
                  bestHeaderRow = i;
                }
              }

              console.log(`[Upload] Mejor fila de encabezados: fila ${bestHeaderRow + 1} con ${bestMatchCount} coincidencias`);

              if (bestHeaderRow === -1 || bestMatchCount < 2) {
                const sampleHeaders = allRows.slice(0, 5).map((r, i) => `Fila ${i+1}: [${(r || []).slice(0, 5).join(', ')}...]`).join(' | ');
                return sendJson(res, 400, { 
                  error: `No se encontró una fila de encabezados válida en el Excel. Primeras filas: ${sampleHeaders}. Columnas esperadas: ${dbColumnsFiltered.slice(0, 8).join(', ')}...`
                });
              }

              // Usar la fila detectada como encabezados — resolver headers truncados a nombres reales de la BD
              const headerRow = allRows[bestHeaderRow].map(cell => {
                if (cell == null) return null;
                const sanitized = sanitize(String(cell));
                // Exact match
                if (dbColumnsFiltered.includes(sanitized)) return sanitized;
                // Partial match: resolve truncated headers to actual DB column
                if (sanitized.length >= 10) {
                  const match = dbColumnsFiltered.find(col => col.startsWith(sanitized) || sanitized.startsWith(col));
                  if (match) return match;
                }
                return sanitized; // keep original sanitized name even if no match
              });
              const dataRows = allRows.slice(bestHeaderRow + 1);

              console.log('[Upload] Headers detectados:', headerRow.filter(Boolean));

              const finalData = dataRows
                .filter(row => row != null && Array.isArray(row) && row.some(cell => cell != null && String(cell).trim() !== ''))
                .map(row => {
                  const obj = {};
                  for (let i = 0; i < headerRow.length; i++) {
                    const colName = headerRow[i];
                    if (!colName) continue;
                    if (dbColumnsFiltered.includes(colName)) {
                      const val = row[i];
                      obj[colName] = (val !== undefined && val !== null) ? String(val).trim() : null;
                    }
                  }
                  return obj;
                })
                .filter(r => Object.keys(r).length > 0)
                // Filtrar filas de resumen/totales
                .filter(r => {
                  const region = (r.region || '').toLowerCase();
                  const estado = (r.estado || '').toLowerCase();
                  const ano = (r.ano_entrega || '').toLowerCase();
                  return !['total', 'total general', 'gran total'].includes(region)
                    && !['total', 'total general', 'gran total'].includes(estado)
                    && !['total', 'total general', 'gran total'].includes(ano);
                });
              
              if (finalData.length === 0) {
                return sendJson(res, 400, { error: 'El archivo tiene encabezados válidos pero no contiene filas de datos.' });
              }

              console.log(`[Upload] ${finalData.length} filas válidas encontradas con columnas: [${Object.keys(finalData[0]).join(', ')}]`);

              const client = await pool.connect();
              try {
                await client.query('BEGIN');
                await client.query(`TRUNCATE TABLE ${tableName} RESTART IDENTITY CASCADE`);
                const cols = Object.keys(finalData[0]);
                const placeholders = finalData
                  .map((_, i) => `(${cols.map((_, j) => `$${i * cols.length + j + 1}`).join(', ')})`)
                  .join(', ');
                const values = finalData.flatMap((row) => cols.map((c) => row[c]));
                await client.query(`INSERT INTO ${tableName} (${cols.join(', ')}) VALUES ${placeholders}`, values);
                const uploadedBy = req.body.uploadedBy || 'Desconocido';
                const uploadedEmail = req.body.uploadedEmail || null;
                await client.query(
                  'INSERT INTO upload_logs (endpoint_type, file_name, uploaded_by, uploaded_email, records_count) VALUES ($1, $2, $3, $4, $5)',
                  [uploadMatch[1], req.file.originalname, uploadedBy, uploadedEmail, finalData.length]
                );
                await client.query('COMMIT');
                sendJson(res, 200, { message: `Cargados ${finalData.length} registros` });
              } catch (e) {
                await client.query('ROLLBACK');
                sendJson(res, 500, { error: e.message });
              } finally {
                client.release();
              }
            } catch (e) {
              sendJson(res, 500, { error: e.message });
            }
          });
          return; // multer maneja la respuesta
        }

        // Si no es una ruta de API, continuar con Vite
        next();
      });
    },
  };
}
