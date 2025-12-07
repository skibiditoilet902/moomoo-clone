import argon2 from 'argon2';
import { query, generateUserId } from './db.js';

const RANK_NAMES = {
  1: 'player',
  2: 'tester', 
  3: 'helper',
  4: 'staff',
  5: 'admin',
  6: 'zahre'
};

const LOCKOUT_WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILED_ATTEMPTS = 5;

export async function isAccountLocked(accountId) {
  try {
    const windowStart = new Date(Date.now() - LOCKOUT_WINDOW_MS);
    const result = await query(
      `SELECT COUNT(*) as failed_count FROM login_attempts 
       WHERE account_id = $1 AND success = false AND attempt_time > $2`,
      [accountId, windowStart]
    );
    return parseInt(result.rows[0].failed_count) >= MAX_FAILED_ATTEMPTS;
  } catch (err) {
    console.error('[auth] Check account locked error:', err.message);
    return false;
  }
}

async function recordLoginAttempt(accountId, ipAddress, success) {
  try {
    await query(
      `INSERT INTO login_attempts (account_id, attempt_time, ip_address, success)
       VALUES ($1, NOW(), $2, $3)`,
      [accountId, ipAddress || null, success]
    );
  } catch (err) {
    console.error('[auth] Record login attempt error:', err.message);
  }
}

async function clearFailedAttempts(accountId) {
  try {
    await query(
      `DELETE FROM login_attempts WHERE account_id = $1 AND success = false`,
      [accountId]
    );
  } catch (err) {
    console.error('[auth] Clear failed attempts error:', err.message);
  }
}

function validatePasswordComplexity(password) {
  if (!password || password.length < 8) {
    return { valid: false, error: 'Password must be at least 8 characters and contain at least one uppercase letter, one lowercase letter, and one number' };
  }
  
  const hasUppercase = /[A-Z]/.test(password);
  const hasLowercase = /[a-z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  
  if (!hasUppercase || !hasLowercase || !hasNumber) {
    return { valid: false, error: 'Password must contain at least one uppercase letter, one lowercase letter, and one number' };
  }
  
  return { valid: true };
}

export async function getLeaderboardRank(accountId) {
  try {
    const result = await query(
      `SELECT COUNT(*) + 1 as rank FROM account_stats 
       WHERE score_total > (SELECT score_total FROM account_stats WHERE account_id = $1)`,
      [accountId]
    );
    return parseInt(result.rows[0].rank) || 1;
  } catch (err) {
    console.error('[auth] Get leaderboard rank error:', err.message);
    return null;
  }
}

export async function createAccount(username, password) {
  if (!username || username.length < 3 || username.length > 30) {
    return { success: false, error: 'Username must be 3-30 characters' };
  }
  
  if (!password || password.length < 8) {
    return { success: false, error: 'Password must be at least 8 characters and contain at least one uppercase letter, one lowercase letter, and one number' };
  }
  
  const hasUppercase = /[A-Z]/.test(password);
  const hasLowercase = /[a-z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  
  if (!hasUppercase || !hasLowercase || !hasNumber) {
    return { success: false, error: 'Password must contain at least one uppercase letter, one lowercase letter, and one number' };
  }
  
  const usernameRegex = /^[a-zA-Z0-9_]+$/;
  if (!usernameRegex.test(username)) {
    return { success: false, error: 'Username can only contain letters, numbers, and underscores' };
  }
  
  try {
    const existing = await query('SELECT id FROM accounts WHERE LOWER(username) = LOWER($1)', [username]);
    if (existing.rows.length > 0) {
      return { success: false, error: 'Username already taken' };
    }
    
    const passwordHash = await argon2.hash(password, {
      type: argon2.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 4
    });
    
    let userId;
    let attempts = 0;
    while (attempts < 10) {
      userId = generateUserId();
      const check = await query('SELECT id FROM accounts WHERE user_id = $1', [userId]);
      if (check.rows.length === 0) break;
      attempts++;
    }
    
    if (attempts >= 10) {
      return { success: false, error: 'Failed to generate unique ID, please try again' };
    }
    
    const result = await query(
      `INSERT INTO accounts (user_id, username, password_hash, rank, created_at)
       VALUES ($1, $2, $3, 1, NOW())
       RETURNING id, user_id, username, rank, created_at`,
      [userId, username, passwordHash]
    );
    
    const accountId = result.rows[0].id;
    await query(
      `INSERT INTO account_stats (account_id, score_total, kills, deaths, playtime_seconds, animal_kills, last_seen)
       VALUES ($1, 0, 0, 0, 0, 0, NOW())`,
      [accountId]
    );
    
    const leaderboardRank = await getLeaderboardRank(accountId);
    
    return {
      success: true,
      account: {
        id: result.rows[0].id,
        userId: result.rows[0].user_id,
        username: result.rows[0].username,
        rank: result.rows[0].rank,
        rankName: RANK_NAMES[result.rows[0].rank],
        createdAt: result.rows[0].created_at,
        leaderboardRank: leaderboardRank,
        stats: {
          scoreTotal: 0,
          kills: 0,
          deaths: 0,
          playtimeSeconds: 0,
          animalKills: 0
        }
      }
    };
  } catch (err) {
    console.error('[auth] Create account error:', err.message);
    return { success: false, error: 'Failed to create account' };
  }
}

export async function loginAccount(username, password, ipAddress = null) {
  if (!username || !password) {
    return { success: false, error: 'Username and password required' };
  }
  
  try {
    const result = await query(
      `SELECT a.id, a.user_id, a.username, a.password_hash, a.rank, a.created_at,
              s.score_total, s.kills, s.deaths, s.playtime_seconds, s.animal_kills
       FROM accounts a
       LEFT JOIN account_stats s ON a.id = s.account_id
       WHERE LOWER(a.username) = LOWER($1)`,
      [username]
    );
    
    if (result.rows.length === 0) {
      return { success: false, error: 'Invalid username or password' };
    }
    
    const account = result.rows[0];
    
    const locked = await isAccountLocked(account.id);
    if (locked) {
      return { success: false, error: 'Account is temporarily locked due to too many failed login attempts. Please try again in 15 minutes.' };
    }
    
    const validPassword = await argon2.verify(account.password_hash, password);
    
    if (!validPassword) {
      await recordLoginAttempt(account.id, ipAddress, false);
      return { success: false, error: 'Invalid username or password' };
    }
    
    await recordLoginAttempt(account.id, ipAddress, true);
    await clearFailedAttempts(account.id);
    
    await query('UPDATE account_stats SET last_seen = NOW() WHERE account_id = $1', [account.id]);
    
    const leaderboardRank = await getLeaderboardRank(account.id);
    
    return {
      success: true,
      account: {
        id: account.id,
        userId: account.user_id,
        username: account.username,
        rank: account.rank,
        rankName: RANK_NAMES[account.rank],
        createdAt: account.created_at || null,
        leaderboardRank: leaderboardRank,
        stats: {
          scoreTotal: parseInt(account.score_total) || 0,
          kills: account.kills || 0,
          deaths: account.deaths || 0,
          playtimeSeconds: account.playtime_seconds || 0,
          animalKills: account.animal_kills || 0
        }
      }
    };
  } catch (err) {
    console.error('[auth] Login error:', err.message);
    return { success: false, error: 'Login failed' };
  }
}

export async function getAccountById(accountId) {
  try {
    const result = await query(
      `SELECT a.id, a.user_id, a.username, a.rank, a.created_at,
              s.score_total, s.kills, s.deaths, s.playtime_seconds, s.animal_kills
       FROM accounts a
       LEFT JOIN account_stats s ON a.id = s.account_id
       WHERE a.id = $1`,
      [accountId]
    );
    
    if (result.rows.length === 0) return null;
    
    const account = result.rows[0];
    const leaderboardRank = await getLeaderboardRank(account.id);
    
    return {
      id: account.id,
      userId: account.user_id,
      username: account.username,
      rank: account.rank,
      rankName: RANK_NAMES[account.rank],
      createdAt: account.created_at || new Date().toISOString(),
      leaderboardRank: leaderboardRank,
      stats: {
        scoreTotal: parseInt(account.score_total) || 0,
        kills: account.kills || 0,
        deaths: account.deaths || 0,
        playtimeSeconds: account.playtime_seconds || 0,
        animalKills: account.animal_kills || 0
      }
    };
  } catch (err) {
    console.error('[auth] Get account error:', err.message);
    return null;
  }
}

export async function getAccountByUserId(userId) {
  try {
    const result = await query(
      `SELECT a.id, a.user_id, a.username, a.rank, a.created_at,
              s.score_total, s.kills, s.deaths, s.playtime_seconds, s.animal_kills
       FROM accounts a
       LEFT JOIN account_stats s ON a.id = s.account_id
       WHERE a.user_id = $1`,
      [userId]
    );
    
    if (result.rows.length === 0) return null;
    
    const account = result.rows[0];
    const leaderboardRank = await getLeaderboardRank(account.id);
    
    return {
      id: account.id,
      userId: account.user_id,
      username: account.username,
      rank: account.rank,
      rankName: RANK_NAMES[account.rank],
      createdAt: account.created_at || new Date().toISOString(),
      leaderboardRank: leaderboardRank,
      stats: {
        scoreTotal: parseInt(account.score_total) || 0,
        kills: account.kills || 0,
        deaths: account.deaths || 0,
        playtimeSeconds: account.playtime_seconds || 0,
        animalKills: account.animal_kills || 0
      }
    };
  } catch (err) {
    console.error('[auth] Get account by userId error:', err.message);
    return null;
  }
}

export async function updateStats(accountId, { score = 0, kills = 0, deaths = 0, playtime = 0, animalKills = 0 }) {
  try {
    await query(
      `UPDATE account_stats 
       SET score_total = score_total + $1,
           kills = kills + $2,
           deaths = deaths + $3,
           playtime_seconds = playtime_seconds + $4,
           animal_kills = animal_kills + $5,
           last_seen = NOW()
       WHERE account_id = $6`,
      [score, kills, deaths, playtime, animalKills, accountId]
    );
    return true;
  } catch (err) {
    console.error('[auth] Update stats error:', err.message);
    return false;
  }
}

export async function promoteAccount(promoterRank, targetUserId, newRank) {
  if (promoterRank < 5) {
    return { success: false, error: 'Only admins and zahre can promote users' };
  }
  
  if (newRank < 1 || newRank > 6) {
    return { success: false, error: 'Rank must be between 1 and 6' };
  }
  
  if (newRank >= promoterRank && promoterRank < 6) {
    return { success: false, error: 'Cannot promote to your rank or higher' };
  }
  
  try {
    const result = await query(
      'UPDATE accounts SET rank = $1 WHERE user_id = $2 RETURNING id, user_id, username, rank',
      [newRank, targetUserId]
    );
    
    if (result.rows.length === 0) {
      return { success: false, error: 'Account not found' };
    }
    
    return {
      success: true,
      account: {
        userId: result.rows[0].user_id,
        username: result.rows[0].username,
        rank: result.rows[0].rank,
        rankName: RANK_NAMES[result.rows[0].rank]
      }
    };
  } catch (err) {
    console.error('[auth] Promote error:', err.message);
    return { success: false, error: 'Failed to promote account' };
  }
}

export async function getPreferences(accountId) {
  try {
    const result = await query(
      `SELECT settings, keybinds FROM account_preferences WHERE account_id = $1`,
      [accountId]
    );
    
    if (result.rows.length === 0) {
      return { settings: {}, keybinds: {} };
    }
    
    return {
      settings: result.rows[0].settings || {},
      keybinds: result.rows[0].keybinds || {}
    };
  } catch (err) {
    console.error('[auth] Get preferences error:', err.message);
    return { settings: {}, keybinds: {} };
  }
}

export async function updatePreferences(accountId, settings, keybinds) {
  try {
    const result = await query(
      `INSERT INTO account_preferences (account_id, settings, keybinds, updated_at)
       VALUES ($1, $2, $3, NOW())
       ON CONFLICT (account_id) 
       DO UPDATE SET 
         settings = COALESCE($2, account_preferences.settings),
         keybinds = COALESCE($3, account_preferences.keybinds),
         updated_at = NOW()
       RETURNING settings, keybinds`,
      [accountId, settings ? JSON.stringify(settings) : null, keybinds ? JSON.stringify(keybinds) : null]
    );
    
    return {
      success: true,
      preferences: {
        settings: result.rows[0].settings || {},
        keybinds: result.rows[0].keybinds || {}
      }
    };
  } catch (err) {
    console.error('[auth] Update preferences error:', err.message);
    return { success: false, error: 'Failed to update preferences' };
  }
}

export async function changePassword(accountId, currentPassword, newPassword) {
  try {
    const result = await query(
      'SELECT password_hash FROM accounts WHERE id = $1',
      [accountId]
    );
    
    if (result.rows.length === 0) {
      return { success: false, error: 'Account not found' };
    }
    
    const validPassword = await argon2.verify(result.rows[0].password_hash, currentPassword);
    if (!validPassword) {
      return { success: false, error: 'Current password is incorrect' };
    }
    
    const validation = validatePasswordComplexity(newPassword);
    if (!validation.valid) {
      return { success: false, error: validation.error };
    }
    
    const newPasswordHash = await argon2.hash(newPassword, {
      type: argon2.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 4
    });
    
    await query(
      'UPDATE accounts SET password_hash = $1 WHERE id = $2',
      [newPasswordHash, accountId]
    );
    
    return { success: true };
  } catch (err) {
    console.error('[auth] Change password error:', err.message);
    return { success: false, error: 'Failed to change password' };
  }
}

export async function deleteAccount(accountId, password) {
  try {
    const result = await query(
      'SELECT password_hash FROM accounts WHERE id = $1',
      [accountId]
    );
    
    if (result.rows.length === 0) {
      return { success: false, error: 'Account not found' };
    }
    
    const validPassword = await argon2.verify(result.rows[0].password_hash, password);
    if (!validPassword) {
      return { success: false, error: 'Password is incorrect' };
    }
    
    await query('DELETE FROM login_attempts WHERE account_id = $1', [accountId]);
    await query('DELETE FROM account_preferences WHERE account_id = $1', [accountId]);
    await query('DELETE FROM account_stats WHERE account_id = $1', [accountId]);
    await query('DELETE FROM accounts WHERE id = $1', [accountId]);
    
    return { success: true };
  } catch (err) {
    console.error('[auth] Delete account error:', err.message);
    return { success: false, error: 'Failed to delete account' };
  }
}

export async function createBan(accountId, bannedBy, reason, expiresAt) {
  try {
    const result = await query(
      `INSERT INTO bans (account_id, banned_by, reason, expires_at, created_at)
       VALUES ($1, $2, $3, $4, NOW())
       RETURNING id`,
      [accountId, bannedBy, reason, expiresAt]
    );
    return { success: true, banId: result.rows[0].id };
  } catch (err) {
    console.error('[auth] Create ban error:', err.message);
    return { success: false, error: 'Failed to create ban' };
  }
}

export async function checkBan(accountId) {
  try {
    const result = await query(
      `SELECT id, banned_by, reason, expires_at, created_at 
       FROM bans 
       WHERE account_id = $1 
       AND (expires_at IS NULL OR expires_at > NOW())
       ORDER BY created_at DESC
       LIMIT 1`,
      [accountId]
    );
    
    if (result.rows.length === 0) {
      return { banned: false };
    }
    
    const ban = result.rows[0];
    return {
      banned: true,
      bannedBy: ban.banned_by,
      reason: ban.reason,
      expiresAt: ban.expires_at,
      createdAt: ban.created_at
    };
  } catch (err) {
    console.error('[auth] Check ban error:', err.message);
    return { banned: false };
  }
}

export async function clearExpiredBans() {
  try {
    const result = await query(
      `DELETE FROM bans WHERE expires_at IS NOT NULL AND expires_at <= NOW()`
    );
    return { success: true, deleted: result.rowCount };
  } catch (err) {
    console.error('[auth] Clear expired bans error:', err.message);
    return { success: false, error: 'Failed to clear expired bans' };
  }
}

export async function getAccountIdByAccountId(dbAccountId) {
  try {
    const result = await query(
      `SELECT id, user_id FROM accounts WHERE id = $1`,
      [dbAccountId]
    );
    if (result.rows.length === 0) return null;
    return { id: result.rows[0].id, userId: result.rows[0].user_id };
  } catch (err) {
    console.error('[auth] Get account by account id error:', err.message);
    return null;
  }
}

export { RANK_NAMES };
