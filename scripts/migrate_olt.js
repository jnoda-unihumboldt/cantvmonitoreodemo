import { Pool } from 'pg';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.join(__dirname, '../.env') });

const dbConfig = process.env.DATABASE_URL 
    ? { connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } }
    : {
        host: process.env.PGHOST || '127.0.0.1',
        port: process.env.PGPORT || 5432,
        database: process.env.PGDATABASE || 'db_gpon',
        user: process.env.PGUSER || 'postgres',
        password: process.env.PGPASSWORD || '',
        ssl: { rejectUnauthorized: false }
    };

const pool = new Pool(dbConfig);

async function runMigration() {
    try {
        console.log("Connecting to the database...");
        const client = await pool.connect();
        
        try {
            await client.query('BEGIN');

            console.log("Renaming column 'proveedor' to 'proveedor_original'...");
            await client.query('ALTER TABLE avance_olt RENAME COLUMN proveedor TO proveedor_original;');

            console.log("Renaming column 'modelo' to 'modelo_original'...");
            await client.query('ALTER TABLE avance_olt RENAME COLUMN modelo TO modelo_original;');

            console.log("Adding column 'proveedor_actual'...");
            await client.query('ALTER TABLE avance_olt ADD COLUMN IF NOT EXISTS proveedor_actual TEXT;');

            console.log("Adding column 'modelo_actual'...");
            await client.query('ALTER TABLE avance_olt ADD COLUMN IF NOT EXISTS modelo_actual TEXT;');

            await client.query('COMMIT');
            console.log("Migration successful!");
        } catch (error) {
            await client.query('ROLLBACK');
            console.error("Error during migration:", error);
        } finally {
            client.release();
        }
    } catch (err) {
        console.error("Connection error:", err);
    } finally {
        await pool.end();
    }
}

runMigration();
