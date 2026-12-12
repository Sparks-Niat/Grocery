import express from 'express';
import bcrypt from 'bcrypt';
import { db } from './db.js';
import { realtime } from './realtime.js';
import {
  authenticateDeveloper,
  clearFailedDevLogins,
  devLoginRateLimiter,
  generateDeveloperToken,
  recordFailedDevLogin,
  revokeDeveloperToken,
  verifyDeveloperLogin
} from './devAuth.js';

const router = express.Router();

const ALLOWED_PAYMENT_STATUSES = ['Pending', 'Partially Paid', 'Overdue', 'Paid'];

function sanitizeText(value, maxLen = 1000) {
  if (typeof value !== 'string') return undefined;
  return value.trim().slice(0, maxLen);
}

// POST /api/developer/auth/login
router.post('/auth/login', devLoginRateLimiter, async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ error: 'Developer email and password are required.' });
    }

    const developer = await verifyDeveloperLogin(email, password);
    if (!developer) {
      recordFailedDevLogin(req);
      return res.status(401).json({ error: 'Invalid developer credentials.' });
    }

    clearFailedDevLogins(req);
    const token = generateDeveloperToken(developer);
    await db.addDeveloperLog(
      'DEVELOPER_LOGIN',
      `Developer ${developer.email} logged into Sparks Digital Developer Console`,
      developer.email
    );

    return res.json({
      success: true,
      token,
      developer
    });
  } catch (err) {
    console.error('[DEV AUTH] Login error:', err.message);
    return res.status(500).json({ error: 'Authentication service error.' });
  }
});

// POST /api/developer/auth/logout
router.post('/auth/logout', authenticateDeveloper, async (req, res) => {
  await revokeDeveloperToken(req.devToken);
  await db.addDeveloperLog(
    'DEVELOPER_LOGOUT',
    `Developer ${req.developer.email} ended session`,
    req.developer.email
  );
  return res.json({ success: true, message: 'Logged out securely.' });
});

// GET /api/developer/auth/me
router.get('/auth/me', authenticateDeveloper, (req, res) => {
  return res.json({
    valid: true,
    developer: {
      id: req.developer.id,
      email: req.developer.email,
      name: req.developer.name,
      role: req.developer.role,
      brand: req.developer.brand,
      lastLoginAt: req.developer.lastLoginAt
    }
  });
});

// POST /api/developer/auth/change-password
router.post('/auth/change-password', authenticateDeveloper, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    if (!currentPassword || typeof currentPassword !== 'string') {
      return res.status(400).json({ error: 'Current password is required.' });
    }
    if (!newPassword || typeof newPassword !== 'string' || newPassword.length < 8) {
      return res.status(400).json({ error: 'New developer password must be at least 8 characters long.' });
    }

    const developers = db.getDevelopers();
    const index = developers.findIndex(d => d.id === req.developer.id);
    if (index === -1) {
      return res.status(404).json({ error: 'Developer account not found.' });
    }

    const valid = await bcrypt.compare(currentPassword, developers[index].passwordHash);
    if (!valid) {
      return res.status(401).json({ error: 'Current password is incorrect.' });
    }

    const salt = bcrypt.genSaltSync(10);
    developers[index].passwordHash = bcrypt.hashSync(newPassword, salt);
    developers[index].tokenVersion = (Number(developers[index].tokenVersion) || 1) + 1;
    developers[index].updatedAt = new Date().toISOString();

    await db.saveDevelopers(developers);
    await revokeDeveloperToken(req.devToken);

    const newToken = generateDeveloperToken(developers[index]);
    await db.addDeveloperLog(
      'DEVELOPER_PASSWORD_CHANGED',
      `Developer ${req.developer.email} updated console password`,
      req.developer.email
    );

    return res.json({
      success: true,
      message: 'Developer password updated successfully.',
      token: newToken
    });
  } catch (err) {
    console.error('[DEV AUTH] Password change error:', err.message);
    return res.status(500).json({ error: 'Failed to update developer password.' });
  }
});

// GET /api/developer/dashboard
router.get('/dashboard', authenticateDeveloper, (req, res) => {
  const settings = db.getDeveloperSettings();
  const logs = db.getDeveloperLogs().slice(0, 25);

  return res.json({
    developer: {
      id: req.developer.id,
      email: req.developer.email,
      name: req.developer.name,
      role: req.developer.role,
      brand: req.developer.brand,
      lastLoginAt: req.developer.lastLoginAt
    },
    websiteSettings: settings,
    recentLogs: logs,
    securitySummary: {
      postgresConnected: db.isPostgresConnected(),
      realtimeClients: realtime.getClientCount(),
      rateLimitingEnabled: true,
      roleIsolationEnforced: true
    }
  });
});

// GET /api/developer/website-settings
router.get('/website-settings', authenticateDeveloper, (req, res) => {
  return res.json(db.getDeveloperSettings());
});

// PUT /api/developer/website-settings
router.put('/website-settings', authenticateDeveloper, async (req, res) => {
  try {
    const body = req.body || {};
    const updates = {};

    const stringFields = [
      ['projectName', 150],
      ['clientName', 150],
      ['websiteUrl', 300],
      ['outstandingAmount', 60],
      ['paymentNoticeHeading', 200],
      ['paymentNoticeDescription', 600],
      ['paymentInstructions', 1200],
      ['developerEmail', 150],
      ['developerPhone', 50],
      ['suspensionHeading', 200],
      ['suspensionMessage', 1000],
      ['brandName', 100]
    ];

    for (const [field, maxLen] of stringFields) {
      if (body[field] !== undefined) {
        const clean = sanitizeText(String(body[field]), maxLen);
        if (clean !== undefined) updates[field] = clean;
      }
    }

    if (body.paymentStatus !== undefined) {
      if (!ALLOWED_PAYMENT_STATUSES.includes(body.paymentStatus)) {
        return res.status(400).json({
          error: `Invalid payment status. Allowed values: ${ALLOWED_PAYMENT_STATUSES.join(', ')}.`
        });
      }
      updates.paymentStatus = body.paymentStatus;
    }

    if (updates.developerEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(updates.developerEmail)) {
      return res.status(400).json({ error: 'Please provide a valid developer contact email.' });
    }

    const updated = await db.saveDeveloperSettings(updates);

    await db.addDeveloperLog(
      'DEV_SETTINGS_UPDATED',
      `Updated payment & suspension configuration (Payment status: ${updated.paymentStatus}, Amount: ${updated.outstandingAmount})`,
      req.developer.email
    );

    if (updated.isSuspended) {
      realtime.broadcast('website:status', {
        status: updated.websiteStatus,
        suspended: true,
        notice: db.getPublicSuspensionPayload()
      });
    }

    return res.json({ success: true, settings: updated });
  } catch (err) {
    console.error('[DEV API] Settings update error:', err.message);
    return res.status(500).json({ error: 'Failed to update developer settings.' });
  }
});

// Shared handler for PUT / POST website status toggle
async function handleWebsiteStatusUpdate(req, res) {
  try {
    const body = req.body || {};
    let nextSuspended;

    if (typeof body.isSuspended === 'boolean') {
      nextSuspended = body.isSuspended;
    } else if (body.websiteStatus === 'suspended' || body.websiteStatus === 'active') {
      nextSuspended = body.websiteStatus === 'suspended';
    } else {
      return res.status(400).json({
        error: 'Provide isSuspended (boolean) or websiteStatus ("suspended" | "active").'
      });
    }

    const nextStatus = nextSuspended ? 'suspended' : 'active';
    const updated = await db.saveDeveloperSettings({
      websiteStatus: nextStatus,
      isSuspended: nextSuspended,
      lastStatusChange: new Date().toISOString(),
      lastChangedBy: req.developer.email
    });

    await db.addDeveloperLog(
      nextSuspended ? 'WEBSITE_SUSPENDED' : 'WEBSITE_RESUMED',
      `Public website switched to ${nextStatus.toUpperCase()} by ${req.developer.email}`,
      req.developer.email
    );

    realtime.broadcast('website:status', {
      status: updated.websiteStatus,
      suspended: updated.isSuspended,
      notice: updated.isSuspended ? db.getPublicSuspensionPayload() : null
    });

    return res.json({
      success: true,
      websiteStatus: updated.websiteStatus,
      isSuspended: updated.isSuspended,
      settings: updated
    });
  } catch (err) {
    console.error('[DEV API] Status toggle error:', err.message);
    return res.status(500).json({ error: 'Failed to update website status.' });
  }
}

router.put('/website-status', authenticateDeveloper, handleWebsiteStatusUpdate);
router.post('/website-status', authenticateDeveloper, handleWebsiteStatusUpdate);

// GET /api/developer/logs
router.get('/logs', authenticateDeveloper, (req, res) => {
  return res.json(db.getDeveloperLogs());
});

export default router;
