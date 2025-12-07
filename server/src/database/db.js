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
        animal_kills INTEGER DEFAULT 0,
        last_seen TIMESTAMP DEFAULT NOW(),
        PRIMARY KEY (account_id)
      )
    `);
    
    // Add animal_kills column if it doesn't exist (for existing databases)
    await query(`
      DO $$ 
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                       WHERE table_name = 'account_stats' AND column_name = 'animal_kills') THEN
          ALTER TABLE account_stats ADD COLUMN animal_kills INTEGER DEFAULT 0;
        END IF;
      END $$;
    `);
    
    // Create account_preferences table for settings and keybinds
    await query(`
      CREATE TABLE IF NOT EXISTS account_preferences (
        account_id INTEGER REFERENCES accounts(id) ON DELETE CASCADE,
        settings JSONB DEFAULT '{}',
        keybinds JSONB DEFAULT '{}',
        updated_at TIMESTAMP DEFAULT NOW(),
        PRIMARY KEY (account_id)
      )
    `);
    
    // Create login_attempts table for tracking failed login attempts (account lockout system)
    await query(`
      CREATE TABLE IF NOT EXISTS login_attempts (
        id SERIAL PRIMARY KEY,
        account_id INTEGER REFERENCES accounts(id) ON DELETE CASCADE,
        attempt_time TIMESTAMP DEFAULT NOW(),
        ip_address VARCHAR(45),
        success BOOLEAN NOT NULL
      )
    `);
    
    // Create index for efficient lockout queries
    await query(`
      CREATE INDEX IF NOT EXISTS idx_login_attempts_account_time 
      ON login_attempts(account_id, attempt_time)
    `);
    
    // Create bans table for moderation
    await query(`
      CREATE TABLE IF NOT EXISTS bans (
        id SERIAL PRIMARY KEY,
        account_id INTEGER REFERENCES accounts(id) ON DELETE CASCADE,
        banned_by VARCHAR(30),
        reason TEXT,
        expires_at TIMESTAMP,
        created_at TIMESTAMP DEFAULT NOW()
      )
    `);
    
    // Create index for efficient ban lookup
    await query(`
      CREATE INDEX IF NOT EXISTS idx_bans_account_id 
      ON bans(account_id)
    `);
    
    console.log('[database] Tables initialized successfully');
    return true;
  } catch (err) {
    console.error('[database] Failed to initialize tables:', err.message);
    return false;
  }
}

export default { query, getClient, generateUserId, initDatabase };
