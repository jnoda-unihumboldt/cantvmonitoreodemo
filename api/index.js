import express from 'express';
import cors from 'cors';
import { Pool } from 'pg';
import dotenv from 'dotenv';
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
} from './mockData.js';

// Cargar variables de entorno (Vercel las inyecta automáticamente)
dotenv.config();

const app = express();
const upload = multer({ storage: multer.memoryStorage() });
const DEMO_MODE = isDemoMode();

// Middleware
app.use(cors());
app.use(express.json());

let pool = null;

if (DEMO_MODE) {
    console.log('[DEMO MODE] Usando datos ficticios en memoria (sin BD)');
} else {
    // Configuración de la conexión a PostgreSQL (Neon)
    // Priorizamos DATABASE_URL que es el estándar de Vercel y Neon
    const dbConfig = process.env.DATABASE_URL 
        ? { 
            connectionString: process.env.DATABASE_URL, 
            ssl: { rejectUnauthorized: false } 
          }
        : {
            host: process.env.PGHOST || process.env.PG_HOST || '127.0.0.1',
            port: process.env.PGPORT || process.env.PG_PORT || 5432,
            database: process.env.PGDATABASE || process.env.PG_DATABASE || 'db_gpon',
            user: process.env.PGUSER || process.env.PG_USER || 'postgres',
            password: process.env.PGPASSWORD || process.env.PG_PASSWORD || '',
            ssl: { rejectUnauthorized: false }
        };

    pool = new Pool(dbConfig);

    // Validar que la conexión a postgres funcione al arrancar (Log para diagnóstico en Vercel)
    pool.query('SELECT NOW()', (err) => {
        if (err) {
            console.error('❌ Error conectando a PostgreSQL (Neon Tech):', err.message);
        } else {
            console.log('✅ Conexión a PostgreSQL (Neon Tech) establecida con éxito.');
        }
    });
}

// --- RUTAS DE LA API ---

app.get('/api/health', (req, res) => {
    res.json({ 
        status: 'ok',
        mode: DEMO_MODE ? 'demo' : 'database',
        message: DEMO_MODE
            ? 'API funcionando correctamente en MODO DEMO (Vercel)'
            : 'API funcionando correctamente en Vercel',
        database: DEMO_MODE
            ? 'Modo Demo en memoria'
            : (process.env.DATABASE_URL ? 'Conectado via DATABASE_URL' : 'Usando variables individuales')
    });
});

app.post('/api/login', async (req, res) => {
    try {
        const { email, password } = req.body || {};
        if (DEMO_MODE) {
            const result = demoLogin(email, password);
            return res.status(result.status).json(result.body);
        }
        if (!email || !password) {
            return res.status(400).json({ error: 'Correo electrónico y contraseña son obligatorios' });
        }
        const { rows } = await pool.query(
            'SELECT id, nombre, email, rol FROM usuarios WHERE email = $1 AND password_hash = $2',
            [email, password]
        );
        if (rows.length === 0) {
            return res.status(401).json({ error: 'Credenciales incorrectas' });
        }
        res.json({ message: 'Inicio de sesión exitoso', user: rows[0] });
    } catch (err) {
        console.error('Error en login:', err);
        res.status(500).json({ error: 'Error en el inicio de sesión' });
    }
});

app.get('/api/gpon', async (req, res) => {
    if (DEMO_MODE) {
        return res.json(mockState.gponHistorico);
    }
    try {
        const { rows } = await pool.query('SELECT region, CAST(ano_entrega AS INTEGER) AS anio_entrega, estado, puertos_certificados, odn, sub_modalidad, mes, mes_2, fecha_de_publicacion_de_ggpm_informa FROM gpon_historico');
        res.json(rows);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Error obteniendo datos de GPON histórico' });
    }
});

app.get('/api/usuarios', async (req, res) => {
    if (DEMO_MODE) {
        return res.json(demoGetUsuarios());
    }
    try {
        const { rows } = await pool.query('SELECT id, nombre, email, rol, created_at FROM usuarios ORDER BY id ASC');
        res.json(rows);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Error obteniendo datos de usuarios' });
    }
});

app.post('/api/usuarios', async (req, res) => {
    if (DEMO_MODE) {
        const result = demoCreateUsuario(req.body || {});
        return res.status(result.status).json(result.body);
    }
    try {
        const { nombre, email, password_hash, rol } = req.body;
        if (!nombre || !email || !password_hash || !rol) return res.status(400).json({ error: 'Faltan campos' });
        const { rows } = await pool.query(
            'INSERT INTO usuarios (nombre, email, password_hash, rol) VALUES ($1, $2, $3, $4) RETURNING id, nombre, email, rol, created_at',
            [nombre, email, password_hash, rol]
        );
        res.status(201).json(rows[0]);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Error al crear usuario' });
    }
});

app.put('/api/usuarios/:id', async (req, res) => {
    if (DEMO_MODE) {
        const result = demoUpdateUsuario(req.params.id, req.body || {});
        return res.status(result.status).json(result.body);
    }
    try {
        const { id } = req.params;
        const { nombre, email, password_hash, rol } = req.body;
        let updateQuery = 'UPDATE usuarios SET nombre = $1, email = $2, rol = $3';
        let params = [nombre, email, rol, id];
        if (password_hash) {
            updateQuery += ', password_hash = $5 WHERE id = $4 RETURNING id, nombre, email, rol, created_at';
            params.push(password_hash);
        } else {
            updateQuery += ' WHERE id = $4 RETURNING id, nombre, email, rol, created_at';
        }
        const { rows } = await pool.query(updateQuery, params);
        res.json(rows[0]);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Error al actualizar usuario' });
    }
});

app.delete('/api/usuarios/:id', async (req, res) => {
    if (DEMO_MODE) {
        const result = demoDeleteUsuario(req.params.id);
        return res.status(result.status).json(result.body);
    }
    try {
        await pool.query('DELETE FROM usuarios WHERE id = $1', [req.params.id]);
        res.json({ message: 'Usuario eliminado' });
    } catch (err) {
        res.status(500).json({ error: 'Error al eliminar usuario' });
    }
});

app.get('/api/poa', async (req, res) => {
    if (DEMO_MODE) {
        return res.json(mockState.planPoa);
    }
    try {
        const { rows } = await pool.query('SELECT * FROM plan_poa_2026');
        res.json(rows);
    } catch (err) {
        res.status(500).json({ error: 'Error obteniendo POA' });
    }
});

app.get('/api/olt', async (req, res) => {
    if (DEMO_MODE) {
        return res.json(mockState.avanceOlt);
    }
    try {
        const { rows } = await pool.query('SELECT * FROM avance_olt');
        res.json(rows);
    } catch (err) {
        res.status(500).json({ error: 'Error obteniendo OLT' });
    }
});

app.post('/api/shares', async (req, res) => {
    if (DEMO_MODE) {
        const result = demoCreateShare(req.body || {});
        return res.status(result.status).json(result.body);
    }
    try {
        const { view_name, filters } = req.body;
        if (!view_name) return res.status(400).json({ error: 'Falta view_name' });
        
        const { rows } = await pool.query(
            'INSERT INTO shared_views (view_name, filters) VALUES ($1, $2) RETURNING id',
            [view_name, filters || {}]
        );
        res.status(201).json({ token: rows[0].id });
    } catch (err) {
        console.error('Error creando share:', err);
        res.status(500).json({ error: 'Error interno' });
    }
});

app.get('/api/shares/:token', async (req, res) => {
    if (DEMO_MODE) {
        const result = demoGetShare(req.params.token);
        return res.status(result.status).json(result.body);
    }
    try {
        const { rows } = await pool.query('SELECT view_name, filters FROM shared_views WHERE id = $1', [req.params.token]);
        if (rows.length === 0) return res.status(404).json({ error: 'Enlace no encontrado' });
        res.json(rows[0]);
    } catch (err) {
        console.error('Error buscando share:', err);
        res.status(404).json({ error: 'Enlace inválido' });
    }
});

app.get('/api/upload/last', async (req, res) => {
    if (DEMO_MODE) {
        if (!mockState.lastUpload) return res.status(404).json({ error: 'No hay registros de carga' });
        return res.json(mockState.lastUpload);
    }
    try {
        const { rows } = await pool.query(
            `SELECT endpoint_type, file_name, uploaded_by, uploaded_email, uploaded_at
             FROM upload_logs
             ORDER BY uploaded_at DESC
             LIMIT 1`
        );
        if (rows.length === 0) return res.status(404).json({ error: 'No hay registros de carga' });
        res.json(rows[0]);
    } catch (err) {
        console.error('Error obteniendo última carga:', err);
        res.status(500).json({ error: 'Error al obtener el último registro de carga' });
    }
});

app.post('/api/upload/:type', upload.single('file'), async (req, res) => {
    const { type } = req.params;
    const tableMap = { 'gpon': 'gpon_historico', 'poa': 'plan_poa_2026', 'olt': 'avance_olt' };
    const tableName = tableMap[type];
    if (!tableName) return res.status(400).json({ error: 'Tipo de archivo no válido' });
    if (!req.file) return res.status(400).json({ error: 'No se subió ningún archivo' });

    if (DEMO_MODE) {
        try {
            const result = demoUploadExcel(
                type,
                req.file.buffer,
                req.file.originalname,
                req.body?.uploadedBy,
                req.body?.uploadedEmail
            );
            return res.status(result.status).json(result.body);
        } catch (err) {
            return res.status(500).json({ error: err.message });
        }
    }

    try {
        const workbook = xlsx.read(req.file.buffer, { type: 'buffer' });
        
        console.log('[Upload] Hojas disponibles:', workbook.SheetNames);
        if (!workbook.SheetNames.length) {
            return res.status(400).json({ error: 'El archivo Excel no contiene hojas' });
        }
        
        const colRes = await pool.query('SELECT column_name FROM information_schema.columns WHERE table_name=$1', [tableName]);
        const dbColumns = colRes.rows.map((r) => r.column_name);
        
        if (dbColumns.length === 0) {
            return res.status(500).json({ error: `No se encontraron columnas para la tabla ${tableName}` });
        }

        // Sanitizar: minúsculas, espacios/puntos/guiones a _, y caracteres especiales (ñ→n, á→a, etc.)
        const sanitize = (k) => String(k).trim().toLowerCase()
            .normalize('NFD').replace(/[\u0300-\u036f]/g, '') // quitar acentos/tildes
            .replace(/ñ/g, 'n').replace(/Ñ/g, 'n')
            .replace(/[\s.\-\/]+/g, '_') // reemplazar espacios, puntos, guiones Y DIAGONALES por _
            .replace(/[^a-z0-9_]/g, ''); // solo alfanuméricos y _

        const dbColumnsFiltered = dbColumns.filter(c => c !== 'id' && c !== 'created_at');

        // Función para verificar si un header coincide con alguna columna de la BD
        const matchesDbColumn = (sanitizedHeader) => {
            if (dbColumnsFiltered.includes(sanitizedHeader)) return true;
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
            
            for (let i = 0; i < Math.min(rows.length, 20); i++) {
                const row = rows[i];
                if (!row || !Array.isArray(row)) continue;
                const matchCount = row.filter(cell => {
                    if (cell == null) return false;
                    const sanitized = sanitize(String(cell));
                    return matchesDbColumn(sanitized);
                }).length;
                if (matchCount > bestSheetMatchCount || (matchCount === bestSheetMatchCount && matchCount > 0 && rows.length > bestSheetRowCount)) {
                    bestSheetMatchCount = matchCount;
                    bestSheetHeaderRow = i;
                    bestSheetName = sName;
                    bestSheetAllRows = rows;
                    bestSheetRowCount = rows.length;
                }
            }
        }

        const allRows = bestSheetAllRows || xlsx.utils.sheet_to_json(workbook.Sheets[bestSheetName], { header: 1, defval: null });
        
        let bestHeaderRow = -1;
        let bestMatchCount = 0;
        
        for (let i = 0; i < Math.min(allRows.length, 20); i++) {
            const row = allRows[i];
            if (!row || !Array.isArray(row)) continue;
            const matchCount = row.filter(cell => {
                if (cell == null) return false;
                const sanitized = sanitize(String(cell));
                return dbColumnsFiltered.includes(sanitized);
            }).length;
            if (matchCount > bestMatchCount) {
                bestMatchCount = matchCount;
                bestHeaderRow = i;
            }
        }

        if (bestHeaderRow === -1 || bestMatchCount < 2) {
            const sampleHeaders = allRows.slice(0, 5).map((r, i) => `Fila ${i+1}: [${(r || []).slice(0, 5).join(', ')}...]`).join(' | ');
            return res.status(400).json({ 
                error: `No se encontró una fila de encabezados válida en el Excel. Columnas esperadas: ${dbColumnsFiltered.slice(0, 8).join(', ')}...`
            });
        }

        const headerRow = allRows[bestHeaderRow].map(cell => {
            if (cell == null) return null;
            const sanitized = sanitize(String(cell));
            if (dbColumnsFiltered.includes(sanitized)) return sanitized;
            if (sanitized.length >= 10) {
                const match = dbColumnsFiltered.find(col => col.startsWith(sanitized) || sanitized.startsWith(col));
                if (match) return match;
            }
            return sanitized;
        });
        const dataRows = allRows.slice(bestHeaderRow + 1);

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
            .filter(r => {
                const region = (r.region || '').toLowerCase();
                const estado = (r.estado || '').toLowerCase();
                const ano = (r.ano_entrega || '').toLowerCase();
                return !['total', 'total general', 'gran total'].includes(region)
                    && !['total', 'total general', 'gran total'].includes(estado)
                    && !['total', 'total general', 'gran total'].includes(ano);
            });
        
        if (finalData.length === 0) {
            return res.status(400).json({ error: 'El archivo tiene encabezados válidos pero no contiene filas de datos.' });
        }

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
                [type, req.file.originalname, uploadedBy, uploadedEmail, finalData.length]
            );
            await client.query('COMMIT');
            res.json({ message: `Cargados ${finalData.length} registros exitosamente en ${tableName}` });
        } catch (e) {
            await client.query('ROLLBACK');
            res.status(500).json({ error: e.message });
        } finally {
            client.release();
        }
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Exportar la app para Vercel
export default app;

// Iniciar Servidor local si es necesario
if (process.env.NODE_ENV !== 'production' && !process.env.VERCEL) {
    const port = process.env.PORT || 3000;
    app.listen(port, () => console.log(`🚀 Servidor local en puerto ${port}`));
}
