import { Pool } from 'pg';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load env vars
dotenv.config({ path: path.join(__dirname, '..', '.env') });

const dbConfig = process.env.DATABASE_URL 
    ? { connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } }
    : {
        host: process.env.PGHOST || process.env.PG_HOST || '127.0.0.1',
        port: process.env.PGPORT || process.env.PG_PORT || 5432,
        database: process.env.PGDATABASE || process.env.PG_DATABASE || 'db_gpon',
        user: process.env.PGUSER || process.env.PG_USER || 'postgres',
        password: process.env.PGPASSWORD || process.env.PG_PASSWORD || '',
        ssl: { rejectUnauthorized: false }
    };

const pool = new Pool(dbConfig);

async function createTable() {
    console.log("Conectando a la base de datos...");
    const client = await pool.connect();
    
    try {
        await client.query('BEGIN');
        
        console.log("Creando tabla shared_views si no existe...");
        await client.query(`
            CREATE TABLE IF NOT EXISTS shared_views (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                view_name VARCHAR(100) NOT NULL,
                filters JSONB NOT NULL DEFAULT '{}',
                created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
            );
        `);
        
        console.log("Creando índice para limpieza automática o búsqueda rápida (opcional)...");
        await client.query(`
            CREATE INDEX IF NOT EXISTS idx_shared_views_created_at ON shared_views(created_at);
        `);
        
        await client.query('COMMIT');
        console.log("¡Tabla shared_views creada con éxito!");
    } catch (e) {
        await client.query('ROLLBACK');
        console.error("Error al crear tabla:", e);
    } finally {
        client.release();
        await pool.end();
    }
}

createTable();
