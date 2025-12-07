import express from 'express';
import rateLimit from 'express-rate-limit';
import { createAccount, loginAccount, getAccountById, getAccountByUserId, getPreferences, updatePreferences } from './auth.js';

const router = express.Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: { success: false, error: 'Too many requests, please try again later' },
  standardHeaders: true,
  legacyHeaders: false
});

const activeSessions = new Map();

function generateSessionToken() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let token = '';
  for (let i = 0; i < 64; i++) {
    token += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return token;
}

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
  const preferences = await getPreferences(session.accountId);
  
  res.json({ success: true, preferences });
});

router.put('/preferences', async (req, res) => {
  const token = req.headers.authorization?.replace('Bearer ', '');
  
  if (!token || !activeSessions.has(token)) {
    return res.status(401).json({ success: false, error: 'Not authenticated' });
  }
  
  const session = activeSessions.get(token);
  const { settings, keybinds } = req.body;
  
  const result = await updatePreferences(session.accountId, settings, keybinds);
  
  if (!result.success) {
    return res.status(500).json(result);
  }
  
  res.json(result);
});

export function getSessionAccount(token) {
  if (!token || !activeSessions.has(token)) return null;
  return activeSessions.get(token);
}

export function setSessionAccount(token, accountId) {
  activeSessions.set(token, { accountId, createdAt: Date.now() });
}

export function deleteSession(token) {
  activeSessions.delete(token);
}

setInterval(() => {
  const now = Date.now();
  const maxAge = 24 * 60 * 60 * 1000;
  for (const [token, session] of activeSessions.entries()) {
    if (now - session.createdAt > maxAge) {
      activeSessions.delete(token);
    }
  }
}, 60 * 60 * 1000);

export default router;
