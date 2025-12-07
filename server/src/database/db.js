import pg from 'pg';

const { Pool } = pg;

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false
});

pool.on('error', (err) => {
  console.error('[database] Unexpected error on idle client', err);
});

export async function query(text, params) {
  const start = Date.now();
  try {
    const res = await pool.query(text, params);
    const duration = Date.now() - start;
    if (duration > 1000) {
      console.log('[database] Slow query:', { text, duration, rows: res.rowCount });
    }
    return res;
  } catch (err) {
    console.error('[database] Query error:', err.message);
    throw err;
  }
}

export async function getClient() {
  const client = await pool.connect();
  return client;
}

export function generateUserId() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*';
  let id = '';
  for (let i = 0; i < 9; i++) {
    id += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return id;
}

export async function initDatabase() {
  try {
    await query(`
      CREATE TABLE IF NOT EXISTS accounts (
        id SERIAL PRIMARY KEY,
        user_id VARCHAR(9) UNIQUE NOT NULL,
        username VARCHAR(30) UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        rank INTEGER DEFAULT 1,
        created_at TIMESTAMP DEFAULT NOW()
      )
    `);
    
    await query(`
      CREATE TABLE IF NOT EXISTS account_stats (
        account_id INTEGER REFERENCES accounts(id) ON DELETE CASCADE,
        score_total BIGINT DEFAULT 0,
        kills INTEGER DEFAULT 0,
        deaths INTEGER DEFAULT 0,
        playtime_seconds INTEGER DEFAULT 0,
        last_seen TIMESTAMP DEFAULT NOW(),
        PRIMARY KEY (account_id)
      )
    `);
    
    console.log('[database] Tables initialized successfully');
    return true;
  } catch (err) {
    console.error('[database] Failed to initialize tables:', err.message);
    return false;
  }
}

export default { query, getClient, generateUserId, initDatabase };
