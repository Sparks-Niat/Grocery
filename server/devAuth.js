import jwt from 'jsonwebtoken';
import bcrypt from 'bcrypt';
import crypto from 'crypto';
import { db } from './db.js';
import { verifyToken as verifyClientAdminToken } from './auth.js';

const ADMIN_BASE_SECRET = process.env.JWT_SECRET || 'sri_manikanta_sai_secure_jwt_secret_key_2026_@9981';
const DEV_JWT_SECRET =
  process.env.DEV_JWT_SECRET || `${ADMIN_BASE_SECRET}::SPARKS_DIGITAL_DEVELOPER_CONSOLE_V1`;

const ALLOWED_DEVELOPER_ROLES = ['DEVELOPER', 'SUPER_ADMIN'];

if (process.env.NODE_ENV === 'production' && !process.env.DEV_JWT_SECRET) {
  console.warn('[DEV AUTH SECURITY WARNING] DEV_JWT_SECRET env var is not explicitly configured; using domain-separated fallback.');
}

// In-memory login rate limiter (key -> { count, firstAttemptAt, blockedUntil })
const loginAttempts = new Map();
const MAX_LOGIN_ATTEMPTS = 5;
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;
const BLOCK_DURATION_MS = 15 * 60 * 1000;

function computeEnvDigest(secretValue) {
  return crypto.createHmac('sha256', DEV_JWT_SECRET).update(String(secretValue)).digest('hex');
}

export function extractBearerToken(req) {
  let token = null;
  const authHeader = req.headers['authorization'] || req.headers['Authorization'];
  if (authHeader) {
    token = authHeader.startsWith('Bearer ')
      ? authHeader.substring(7).trim()
      : authHeader.trim();
  }
  if (!token) {
    token = req.headers['x-dev-token'] || req.headers['x-access-token'] || req.headers['x-auth-token'];
  }
  if (!token && req.query?.token) {
    token = req.query.token;
  }
  return token || null;
}

export async function ensureDeveloperAccount() {
  try {
    const envEmail = (process.env.DEV_ADMIN_EMAIL || 'joelramireddy@gmail.com').trim().toLowerCase();
    const envPassword = process.env.DEV_ADMIN_PASSWORD || '';

    const developers = db.getDevelopers();
    let existing = developers.find(
      d => d.id === 'dev-sparks-1' || (d.email && d.email.toLowerCase() === envEmail)
    );

    if (!existing) {
      if (!envPassword) {
        console.warn('[DEV AUTH] DEV_ADMIN_PASSWORD not set and no developer account found in database.');
        return;
      }
      const salt = bcrypt.genSaltSync(10);
      const created = {
        id: 'dev-sparks-1',
        email: envEmail,
        name: 'Joel Rami Reddy',
        role: 'DEVELOPER',
        brand: 'Sparks Digital',
        passwordHash: bcrypt.hashSync(envPassword, salt),
        envPasswordDigest: computeEnvDigest(envPassword),
        tokenVersion: 1,
        lastLoginAt: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      await db.saveDevelopers([created]);
      console.log(`[DEV AUTH] Developer account bootstrapped for ${envEmail}.`);
      return;
    }

    let changed = false;

    // Enforce valid developer role and single account hygiene
    if (!ALLOWED_DEVELOPER_ROLES.includes(existing.role)) {
      existing.role = 'DEVELOPER';
      changed = true;
    }
    if (existing.email.toLowerCase() !== envEmail) {
      existing.email = envEmail;
      changed = true;
    }

    // Sync/recover password ONLY when envPassword itself changes in Render env (preserves UI password changes across restarts)
    if (envPassword) {
      const incomingDigest = computeEnvDigest(envPassword);
      if (!existing.envPasswordDigest) {
        existing.envPasswordDigest = incomingDigest;
        changed = true;
      } else if (existing.envPasswordDigest !== incomingDigest) {
        const salt = bcrypt.genSaltSync(10);
        existing.passwordHash = bcrypt.hashSync(envPassword, salt);
        existing.envPasswordDigest = incomingDigest;
        existing.tokenVersion = (Number(existing.tokenVersion) || 1) + 1;
        existing.updatedAt = new Date().toISOString();
        changed = true;
        console.log('[DEV AUTH] Developer password rotated from updated environment configuration.');
      }
    }

    if (changed) {
      await db.saveDevelopers(developers);
    }
    console.log(`[DEV AUTH] Developer account verified (${developers.length} account(s)).`);
  } catch (err) {
    console.error('[DEV AUTH ERROR] Failed to verify developer account:', err.message);
  }
}

export function generateDeveloperToken(dev) {
  return jwt.sign(
    {
      id: dev.id,
      email: dev.email,
      name: dev.name,
      role: dev.role,
      brand: dev.brand || 'Sparks Digital',
      type: 'DEVELOPER_SESSION',
      tokenVersion: Number(dev.tokenVersion) || 1,
      jti: crypto.randomUUID()
    },
    DEV_JWT_SECRET,
    { expiresIn: '12h' }
  );
}

export function verifyDeveloperToken(token) {
  if (!token) return null;
  try {
    const decoded = jwt.verify(token, DEV_JWT_SECRET);

    if (decoded.type !== 'DEVELOPER_SESSION') return null;
    if (!ALLOWED_DEVELOPER_ROLES.includes(decoded.role)) return null;
    if (decoded.jti && db.isDevTokenRevoked(decoded.jti)) return null;

    const developers = db.getDevelopers();
    const devAccount = developers.find(d => d.id === decoded.id);
    if (!devAccount) return null;
    if ((Number(devAccount.tokenVersion) || 1) !== (Number(decoded.tokenVersion) || 1)) {
      return null;
    }

    return {
      id: devAccount.id,
      email: devAccount.email,
      name: devAccount.name,
      role: devAccount.role,
      brand: devAccount.brand || 'Sparks Digital',
      tokenVersion: Number(devAccount.tokenVersion) || 1,
      lastLoginAt: devAccount.lastLoginAt || null,
      jti: decoded.jti,
      exp: decoded.exp
    };
  } catch {
    return null;
  }
}

export async function revokeDeveloperToken(token) {
  if (!token) return false;
  try {
    const decoded = jwt.verify(token, DEV_JWT_SECRET);
    if (decoded?.jti) {
      const expMs = decoded.exp ? decoded.exp * 1000 : Date.now() + 12 * 60 * 60 * 1000;
      await db.revokeDevTokenInDb(decoded.jti, expMs);
      return true;
    }
  } catch {
    // Token already invalid or expired
  }
  return false;
}

export async function verifyDeveloperLogin(email, password) {
  if (!email || !password) return null;
  const cleanEmail = email.trim().toLowerCase();
  const developers = db.getDevelopers();
  const dev = developers.find(d => d.email && d.email.toLowerCase() === cleanEmail);
  if (!dev) return null;
  if (!ALLOWED_DEVELOPER_ROLES.includes(dev.role)) return null;

  const valid = await bcrypt.compare(password, dev.passwordHash);
  if (!valid) return null;

  dev.lastLoginAt = new Date().toISOString();
  await db.saveDevelopers(developers);

  return {
    id: dev.id,
    email: dev.email,
    name: dev.name,
    role: dev.role,
    brand: dev.brand || 'Sparks Digital',
    tokenVersion: Number(dev.tokenVersion) || 1,
    lastLoginAt: dev.lastLoginAt
  };
}

function getRateLimitKey(req) {
  const ip =
    (req.headers['x-forwarded-for'] && String(req.headers['x-forwarded-for']).split(',')[0].trim()) ||
    req.ip ||
    req.socket?.remoteAddress ||
    'unknown';
  const email = (req.body?.email || '').trim().toLowerCase();
  return `${ip}::${email}`;
}

export function devLoginRateLimiter(req, res, next) {
  const key = getRateLimitKey(req);
  const now = Date.now();
  const record = loginAttempts.get(key);

  if (record && record.blockedUntil && record.blockedUntil > now) {
    const retryAfterSeconds = Math.ceil((record.blockedUntil - now) / 1000);
    res.set('Retry-After', String(retryAfterSeconds));
    return res.status(429).json({
      error: `Too many failed developer login attempts. Try again in ${Math.ceil(retryAfterSeconds / 60)} minute(s).`,
      retryAfterSeconds
    });
  }

  next();
}

export function recordFailedDevLogin(req) {
  const key = getRateLimitKey(req);
  const now = Date.now();
  const existing = loginAttempts.get(key);

  if (!existing || now - existing.firstAttemptAt > ATTEMPT_WINDOW_MS) {
    loginAttempts.set(key, { count: 1, firstAttemptAt: now, blockedUntil: null });
    return;
  }

  existing.count += 1;
  if (existing.count >= MAX_LOGIN_ATTEMPTS) {
    existing.blockedUntil = now + BLOCK_DURATION_MS;
  }
  loginAttempts.set(key, existing);
}

export function clearFailedDevLogins(req) {
  const key = getRateLimitKey(req);
  loginAttempts.delete(key);
}

// Strict Server-Side Developer Authorization Middleware
export function authenticateDeveloper(req, res, next) {
  const token = extractBearerToken(req);
  if (!token) {
    return res.status(401).json({
      error: 'Authentication required. Please log in to Sparks Digital Developer Console.'
    });
  }

  // Explicitly block Client Administrator tokens with HTTP 403 Forbidden
  const maybeClientAdmin = verifyClientAdminToken(token);
  if (maybeClientAdmin) {
    return res.status(403).json({
      error: 'Forbidden. Client administrator accounts do not have permission to access Developer Console APIs.'
    });
  }

  const devUser = verifyDeveloperToken(token);
  if (!devUser) {
    return res.status(403).json({
      error: 'Forbidden. Invalid, revoked, or expired developer session.'
    });
  }

  req.developer = devUser;
  req.devToken = token;
  next();
}
