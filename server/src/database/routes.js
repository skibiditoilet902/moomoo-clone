import crypto from 'crypto';
import express from 'express';
import rateLimit from 'express-rate-limit';
import { createAccount, loginAccount, getAccountById, getAccountByUserId, getPreferences, updatePreferences, changePassword, deleteAccount, checkBan } from './auth.js';

const router = express.Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: { success: false, error: 'Too many requests, please try again later' },
  standardHeaders: true,
  legacyHeaders: false
});

const activeSessions = new Map();
const SESSION_EXPIRY_MS = 7 * 24 * 60 * 60 * 1000;

function generateSessionToken() {
  return crypto.randomBytes(32).toString('hex');
}

function isSessionExpired(session) {
  return Date.now() - session.createdAt > SESSION_EXPIRY_MS;
}

function cleanupExpiredSessions() {
  const now = Date.now();
  for (const [token, session] of activeSessions.entries()) {
    if (now - session.createdAt > SESSION_EXPIRY_MS) {
      activeSessions.delete(token);
    }
  }
}

setInterval(cleanupExpiredSessions, 5 * 60 * 1000);

router.post('/signup', authLimiter, async (req, res) => {
  const { username, password } = req.body;
  
  const result = await createAccount(username, password);
  
  if (!result.success) {
    return res.status(400).json(result);
  }
  
  const token = generateSessionToken();
  activeSessions.set(token, {
    accountId: result.account.id,
    createdAt: Date.now()
  });
  
  res.json({
    success: true,
    token,
    account: result.account
  });
});

router.post('/login', authLimiter, async (req, res) => {
  const { username, password } = req.body;
  
  const result = await loginAccount(username, password);
  
  if (!result.success) {
    return res.status(401).json(result);
  }
  
  const banCheck = await checkBan(result.account.id);
  if (banCheck.banned) {
    return res.status(403).json({
      success: false,
      error: 'banned',
      banned: true,
      banInfo: {
        reason: banCheck.reason,
        expiresAt: banCheck.expiresAt ? new Date(banCheck.expiresAt).toISOString() : null,
        bannedBy: banCheck.bannedBy
      }
    });
  }
  
  const token = generateSessionToken();
  activeSessions.set(token, {
    accountId: result.account.id,
    createdAt: Date.now()
  });
  
  res.json({
    success: true,
    token,
    account: result.account
  });
});

router.post('/logout', async (req, res) => {
  const token = req.headers.authorization?.replace('Bearer ', '');
  
  if (token && activeSessions.has(token)) {
    activeSessions.delete(token);
  }
  
  res.json({ success: true });
});

router.get('/me', async (req, res) => {
  const token = req.headers.authorization?.replace('Bearer ', '');
  
  if (!token || !activeSessions.has(token)) {
    return res.status(401).json({ success: false, error: 'Not authenticated' });
  }
  
  const session = activeSessions.get(token);
  
  if (isSessionExpired(session)) {
    activeSessions.delete(token);
    return res.status(401).json({ success: false, error: 'Session expired, please login again' });
  }
  
  const account = await getAccountById(session.accountId);
  
  if (!account) {
    activeSessions.delete(token);
    return res.status(401).json({ success: false, error: 'Account not found' });
  }
  
  res.json({ success: true, account });
});

router.get('/user/:userId', async (req, res) => {
  const account = await getAccountByUserId(req.params.userId);
  
  if (!account) {
    return res.status(404).json({ success: false, error: 'Account not found' });
  }
  
  res.json({
    success: true,
    account: {
      userId: account.userId,
      username: account.username,
      rank: account.rank,
      rankName: account.rankName,
      stats: account.stats
    }
  });
});

router.get('/preferences', async (req, res) => {
  const token = req.headers.authorization?.replace('Bearer ', '');
  
  if (!token || !activeSessions.has(token)) {
    return res.status(401).json({ success: false, error: 'Not authenticated' });
  }
  
  const session = activeSessions.get(token);
  
  if (isSessionExpired(session)) {
    activeSessions.delete(token);
    return res.status(401).json({ success: false, error: 'Session expired, please login again' });
  }
  
  const preferences = await getPreferences(session.accountId);
  
  res.json({ success: true, preferences });
});

router.put('/preferences', async (req, res) => {
  const token = req.headers.authorization?.replace('Bearer ', '');
  
  if (!token || !activeSessions.has(token)) {
    return res.status(401).json({ success: false, error: 'Not authenticated' });
  }
  
  const session = activeSessions.get(token);
  
  if (isSessionExpired(session)) {
    activeSessions.delete(token);
    return res.status(401).json({ success: false, error: 'Session expired, please login again' });
  }
  
  const { settings, keybinds } = req.body;
  
  const result = await updatePreferences(session.accountId, settings, keybinds);
  
  if (!result.success) {
    return res.status(500).json(result);
  }
  
  res.json(result);
});

router.post('/change-password', async (req, res) => {
  const token = req.headers.authorization?.replace('Bearer ', '');
  
  if (!token || !activeSessions.has(token)) {
    return res.status(401).json({ success: false, error: 'Not authenticated' });
  }
  
  const session = activeSessions.get(token);
  
  if (isSessionExpired(session)) {
    activeSessions.delete(token);
    return res.status(401).json({ success: false, error: 'Session expired, please login again' });
  }
  
  const { currentPassword, newPassword } = req.body;
  
  if (!currentPassword || !newPassword) {
    return res.status(400).json({ success: false, error: 'Current password and new password are required' });
  }
  
  const result = await changePassword(session.accountId, currentPassword, newPassword);
  
  if (!result.success) {
    return res.status(400).json(result);
  }
  
  res.json(result);
});

router.delete('/account', async (req, res) => {
  const token = req.headers.authorization?.replace('Bearer ', '');
  
  if (!token || !activeSessions.has(token)) {
    return res.status(401).json({ success: false, error: 'Not authenticated' });
  }
  
  const session = activeSessions.get(token);
  
  if (isSessionExpired(session)) {
    activeSessions.delete(token);
    return res.status(401).json({ success: false, error: 'Session expired, please login again' });
  }
  
  const { password } = req.body;
  
  if (!password) {
    return res.status(400).json({ success: false, error: 'Password is required' });
  }
  
  const result = await deleteAccount(session.accountId, password);
  
  if (!result.success) {
    return res.status(400).json(result);
  }
  
  activeSessions.delete(token);
  
  res.json(result);
});

export function getSessionAccount(token) {
  if (!token || !activeSessions.has(token)) return null;
  const session = activeSessions.get(token);
  if (isSessionExpired(session)) {
    activeSessions.delete(token);
    return null;
  }
  return session;
}

export function setSessionAccount(token, accountId) {
  activeSessions.set(token, { accountId, createdAt: Date.now() });
}

export function deleteSession(token) {
  activeSessions.delete(token);
}

export default router;
