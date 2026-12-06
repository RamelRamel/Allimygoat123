import express, { type NextFunction, type Request, type Response } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import {
  getApp as getAdminApp,
  getApps as getAdminApps,
  initializeApp as initializeAdminApp,
  type App as FirebaseAdminApp,
} from 'firebase-admin/app';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type RegistrationResponseJSON,
} from '@simplewebauthn/server';
import { getDb, makeId, saveDb, type StoredUser } from './server/db.js';
import {
  generateBackupCodes,
  generateBase32Secret,
  generateCaptchaChallenge,
  generateOtpCode,
  generateQrDataUrl,
  generateTotpUri,
  hashPassword,
  hashTokenValue,
  sanitizeHttpUrl,
  signToken,
  validatePasswordStrength,
  verifyHashedTokenValue,
  verifyPassword,
  verifySignedToken,
  verifyTotpToken,
} from './server/security.js';
import type {
  PhilippineRegion,
  UserProfileView,
  UserRole,
  VerifiedSourceRecord,
} from './src/types/civic.js';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const VALID_REGIONS: PhilippineRegion[] = [
  'NCR (Metro Manila)',
  'Northern & Central Luzon',
  'Southern Luzon & Bicol',
  'Visayas',
  'Mindanao & BARMM',
];

const VALID_DOC_TYPES: VerifiedSourceRecord['documentType'][] = [
  'COMELEC Filing',
  'Senate Journal',
  'House Record',
  'COA Audit Report',
  'Official Gazette',
  'DBM Disclosure',
  'Field Survey',
];

interface AuthedRequest extends Request {
  authUser?: StoredUser;
  authSessionId?: string;
}

function getFirebaseConfigProjectId(): string | null {
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(cfgPath)) return null;
    const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { projectId?: string };
    const projectId = raw?.projectId?.trim();
    if (!projectId || projectId === 'remixed-project-id') return null;
    return projectId;
  } catch {
    return null;
  }
}

function getFirebaseAdminApp(): FirebaseAdminApp | null {
  const projectId = getFirebaseConfigProjectId();
  if (!projectId) return null;
  return getAdminApps().length ? getAdminApp() : initializeAdminApp({ projectId });
}

function recordSecurityEvent(user: StoredUser, eventType: string, detail: string, method: string): void {
  user.securityEvents.unshift({
    id: makeId('sec'),
    eventType,
    detail,
    method,
    createdAt: new Date().toISOString(),
  });
  if (user.securityEvents.length > 25) {
    user.securityEvents = user.securityEvents.slice(0, 25);
  }
}

function toUserProfileView(user: StoredUser, currentSessionId: string): UserProfileView {
  const db = getDb();
  const now = Date.now();
  const activeSessions = db.sessions
    .filter((s) => s.userId === user.id && s.expiresAt > now)
    .map((s) => ({
      id: s.id,
      authMethod: s.authMethod,
      mfaVerified: s.mfaVerified,
      createdAt: s.createdAt,
      lastActiveAt: s.lastActiveAt,
      isCurrent: s.id === currentSessionId,
    }));

  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    civicHandle: user.civicHandle,
    role: user.role,
    totpEnabled: user.totpEnabled,
    passkeys: user.passkeys.map((pk) => ({
      id: pk.id,
      label: pk.label,
      deviceType: pk.deviceType,
      backedUp: pk.backedUp,
      createdAt: pk.createdAt,
      lastUsedAt: pk.lastUsedAt,
    })),
    privacy: { ...user.privacy },
    activeSessions,
    securityEvents: user.securityEvents.slice(0, 15),
    createdAt: user.createdAt,
  };
}

function createUserSession(
  user: StoredUser,
  authMethod: 'password' | 'password+2fa' | 'otp' | 'passkey' | 'google' | 'apple',
  mfaVerified: boolean
): { token: string; sessionId: string } {
  const db = getDb();
  const sessionId = makeId('sess');
  const nowIso = new Date().toISOString();
  const expiresAt = Date.now() + 24 * 60 * 60 * 1000;

  db.sessions.push({
    id: sessionId,
    userId: user.id,
    authMethod,
    mfaVerified,
    createdAt: nowIso,
    lastActiveAt: nowIso,
    expiresAt,
  });

  // Prune expired sessions
  const now = Date.now();
  db.sessions = db.sessions.filter((s) => s.expiresAt > now);
  saveDb();

  const token = signToken({
    sid: sessionId,
    uid: user.id,
    purpose: 'session',
    exp: expiresAt,
  });

  return { token, sessionId };
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const rawToken = header.slice('Bearer '.length).trim();
  const payload = verifySignedToken(rawToken);
  if (!payload || payload.purpose !== 'session') {
    res.status(401).json({ error: 'Invalid or expired session token.' });
    return;
  }

  const db = getDb();
  const session = db.sessions.find((s) => s.id === payload.sid && s.userId === payload.uid);
  if (!session || session.expiresAt <= Date.now()) {
    res.status(401).json({ error: 'Session has been revoked or expired.' });
    return;
  }

  const user = db.users.find((u) => u.id === payload.uid);
  if (!user) {
    res.status(401).json({ error: 'User account not found.' });
    return;
  }

  session.lastActiveAt = new Date().toISOString();
  req.authUser = user;
  req.authSessionId = session.id;
  next();
}

function getAuthenticatedUser(req: Request): StoredUser | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const rawToken = header.slice('Bearer '.length).trim();
  const payload = verifySignedToken(rawToken);
  if (!payload || payload.purpose !== 'session') return null;
  const db = getDb();
  const session = db.sessions.find((s) => s.id === payload.sid && s.userId === payload.uid);
  if (!session || session.expiresAt <= Date.now()) return null;
  return db.users.find((u) => u.id === payload.uid) || null;
}

function verifyAndConsumeCaptcha(
  captchaId: unknown,
  captchaAnswer: unknown
): { ok: true } | { ok: false; error: string } {
  if (typeof captchaId !== 'string' || !captchaId.trim() || typeof captchaAnswer !== 'string' || !captchaAnswer.trim()) {
    return { ok: false, error: 'Please complete the CAPTCHA security check.' };
  }

  const db = getDb();
  const now = Date.now();
  const record = db.captchaChallenges.find((c) => c.id === captchaId.trim());
  db.captchaChallenges = db.captchaChallenges.filter(
    (c) => c.id !== captchaId.trim() && c.expiresAt > now
  );
  saveDb();

  if (!record || record.expiresAt <= now) {
    return { ok: false, error: 'CAPTCHA challenge expired. Please enter the new security code.' };
  }

  const normalized = captchaAnswer.trim().toUpperCase().replace(/\s+/g, '');
  if (!verifyHashedTokenValue(normalized, record.salt, record.hash)) {
    return { ok: false, error: 'Incorrect CAPTCHA code. Please try the refreshed security image.' };
  }

  return { ok: true };
}

function getWebAuthnContext(req: Request): { rpID: string; expectedOrigins: string[] } {
  const originHeader = typeof req.headers.origin === 'string' ? req.headers.origin : '';
  const forwardedHost =
    typeof req.headers['x-forwarded-host'] === 'string'
      ? req.headers['x-forwarded-host'].split(',')[0].trim()
      : '';
  const rawHost = forwardedHost || (typeof req.headers.host === 'string' ? req.headers.host : `localhost:${PORT}`);
  const hostWithoutPort = rawHost.split(':')[0];

  let rpID = hostWithoutPort || 'localhost';
  const origins = new Set<string>();

  if (originHeader) {
    try {
      const parsedOrigin = new URL(originHeader);
      if (parsedOrigin.protocol === 'https:' || parsedOrigin.hostname === 'localhost' || parsedOrigin.hostname === '127.0.0.1') {
        origins.add(parsedOrigin.origin);
        rpID = parsedOrigin.hostname;
      }
    } catch {
      // ignore invalid origin header
    }
  }

  if (process.env.APP_URL) {
    try {
      const appUrl = new URL(process.env.APP_URL);
      origins.add(appUrl.origin);
      if (!originHeader) {
        rpID = appUrl.hostname;
      }
    } catch {
      // ignore invalid APP_URL
    }
  }

  const proto =
    typeof req.headers['x-forwarded-proto'] === 'string'
      ? req.headers['x-forwarded-proto'].split(',')[0].trim()
      : req.protocol || 'http';
  origins.add(`${proto}://${rawHost}`);
  origins.add(`http://localhost:${PORT}`);

  return { rpID, expectedOrigins: Array.from(origins) };
}

function getAppBaseUrl(req: Request): string {
  const envUrl = process.env.APP_URL?.trim();
  if (envUrl && envUrl !== 'MY_APP_URL') {
    try {
      return new URL(envUrl).origin;
    } catch {
      // fall through
    }
  }
  const forwardedHost =
    typeof req.headers['x-forwarded-host'] === 'string'
      ? req.headers['x-forwarded-host'].split(',')[0].trim()
      : '';
  const host = forwardedHost || (typeof req.headers.host === 'string' ? req.headers.host : `localhost:${PORT}`);
  const proto =
    typeof req.headers['x-forwarded-proto'] === 'string'
      ? req.headers['x-forwarded-proto'].split(',')[0].trim()
      : req.protocol || 'http';
  return `${proto}://${host}`;
}

async function verifyAppleIdToken(
  idToken: string,
  expectedNonce: string,
  expectedClientId: string
): Promise<{ email: string; emailVerified: boolean; sub: string }> {
  const parts = idToken.split('.');
  if (parts.length !== 3) throw new Error('Invalid Apple ID token format.');
  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as {
    kid?: string;
    alg?: string;
  };
  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported Apple ID token algorithm.');
  }

  const jwksRes = await fetch('https://appleid.apple.com/auth/keys');
  if (!jwksRes.ok) throw new Error('Unable to fetch Apple verification keys.');
  const jwks = (await jwksRes.json()) as { keys?: Array<Record<string, unknown> & { kid?: string }> };
  const jwk = jwks.keys?.find((k) => k.kid === header.kid);
  if (!jwk) throw new Error('Matching Apple signing key not found.');

  const publicKey = crypto.createPublicKey({ key: jwk as unknown as crypto.JsonWebKey, format: 'jwk' });
  const verified = crypto.verify(
    'RSA-SHA256',
    Buffer.from(`${headerB64}.${payloadB64}`),
    publicKey,
    Buffer.from(sigB64, 'base64url')
  );
  if (!verified) throw new Error('Invalid Apple ID token signature.');

  const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
    iss?: string;
    aud?: string;
    exp?: number;
    nonce?: string;
    email?: string;
    email_verified?: boolean | string;
    sub?: string;
  };

  if (payload.iss !== 'https://appleid.apple.com') throw new Error('Invalid Apple token issuer.');
  if (payload.aud !== expectedClientId) throw new Error('Invalid Apple token audience.');
  if (typeof payload.exp !== 'number' || payload.exp * 1000 <= Date.now()) {
    throw new Error('Expired Apple ID token.');
  }
  if (payload.nonce && payload.nonce !== expectedNonce) {
    throw new Error('Apple token nonce mismatch.');
  }
  if (!payload.email) throw new Error('Apple account did not share an email address.');

  return {
    email: payload.email.toLowerCase(),
    emailVerified: payload.email_verified === true || payload.email_verified === 'true',
    sub: payload.sub || '',
  };
}

function findOrCreateOAuthUser(
  email: string,
  displayName: string,
  provider: 'google' | 'apple',
  role: UserRole
): StoredUser {
  const db = getDb();
  const normalizedEmail = email.trim().toLowerCase();
  const existing = db.users.find((u) => u.email === normalizedEmail);
  if (existing) {
    existing.emailVerified = true;
    recordSecurityEvent(
      existing,
      `Sign In (${provider === 'google' ? 'Google' : 'Apple'})`,
      `Authenticated via ${provider} OAuth`,
      provider
    );
    saveDb();
    return existing;
  }

  const userId = makeId('usr');
  const handleSuffix = userId.slice(-4).toUpperCase();
  const chosenRole: UserRole = role === 'gatherer' ? 'gatherer' : 'citizen';

  const newUser: StoredUser = {
    id: userId,
    email: normalizedEmail,
    emailVerified: true,
    authProvider: provider,
    displayName: displayName.trim().slice(0, 60) || normalizedEmail.split('@')[0],
    civicHandle: `Civic-${handleSuffix}`,
    role: chosenRole,
    passwordHash: hashPassword(crypto.randomBytes(24).toString('hex')),
    totpEnabled: false,
    totpSecret: null,
    pendingTotpSecret: null,
    backupCodes: [],
    passkeys: [],
    privacy: {
      usePseudonymousHandleInForums: false,
      hideEmailFromDirectory: true,
      showGathererCredential: chosenRole === 'gatherer',
    },
    securityEvents: [],
    createdAt: new Date().toISOString(),
  };

  recordSecurityEvent(
    newUser,
    'Account Created (OAuth)',
    `Registered verified ${provider} account as ${chosenRole}`,
    provider
  );
  db.users.push(newUser);
  saveDb();
  return newUser;
}

function renderOAuthCallbackHtml(messagePayload: Record<string, unknown>, titleText: string): string {
  const safeJson = JSON.stringify(messagePayload).replace(/</g, '\\u003c');
  const safeTitle = titleText.replace(/[<>&"]/g, '');
  return `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8" /><title>${safeTitle}</title></head>
  <body style="font-family:sans-serif;padding:24px;color:#0B1F3A;">
    <p>${safeTitle}. Returning to KnowYourRep...</p>
    <script>
      (function() {
        var payload = ${safeJson};
        if (window.opener) {
          window.opener.postMessage(payload, '*');
          window.close();
        }
      })();
    </script>
  </body>
</html>`;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, timestamp: new Date().toISOString() });
  });

  // Public Civic Overview
  app.get('/api/civic/overview', (_req, res) => {
    const db = getDb();
    res.json({
      candidates: db.candidates,
      sources: db.sources,
      submissions: db.submissions,
      forums: db.forums,
      reviewerClaimed: db.reviewerClaimed || Boolean(process.env.ADMIN_PASSCODE?.trim()),
    });
  });

  // Issue single-use visual CAPTCHA challenge
  app.get('/api/auth/captcha', (_req, res) => {
    const db = getDb();
    const now = Date.now();
    const { code, svgMarkup } = generateCaptchaChallenge();
    const { salt, hash } = hashTokenValue(code);
    const captchaId = makeId('cap');

    db.captchaChallenges = db.captchaChallenges
      .filter((c) => c.expiresAt > now)
      .slice(-150);
    db.captchaChallenges.push({
      id: captchaId,
      salt,
      hash,
      svgMarkup,
      expiresAt: now + 5 * 60 * 1000,
    });
    saveDb();

    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.json({
      captchaId,
      imageUrl: `/api/auth/captcha/${captchaId}/image`,
      expiresInSeconds: 300,
    });
  });

  // Serve CAPTCHA SVG image without leaking answer in JSON
  app.get('/api/auth/captcha/:id/image', (req, res) => {
    const db = getDb();
    const record = db.captchaChallenges.find(
      (c) => c.id === req.params.id && c.expiresAt > Date.now()
    );
    if (!record) {
      res.status(404).type('text/plain').send('CAPTCHA challenge not found or expired.');
      return;
    }
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(record.svgMarkup);
  });

  // Step 1 of Registration: Validate fields + CAPTCHA & send email verification code before creating account
  app.post('/api/auth/register/request-verification', (req, res) => {
    const { email, password, displayName, role, captchaId, captchaAnswer } = req.body ?? {};
    const captchaCheck = verifyAndConsumeCaptcha(captchaId, captchaAnswer);
    if (!captchaCheck.ok) {
      res.status(400).json({ error: captchaCheck.error });
      return;
    }
    if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      res.status(400).json({ error: 'Please provide a valid email address.' });
      return;
    }
    if (typeof displayName !== 'string' || displayName.trim().length < 2 || displayName.trim().length > 60) {
      res.status(400).json({ error: 'Display name must be between 2 and 60 characters.' });
      return;
    }
    if (typeof password !== 'string') {
      res.status(400).json({ error: 'Password is required.' });
      return;
    }
    const strength = validatePasswordStrength(password);
    if (!strength.valid) {
      res.status(400).json({ error: strength.reason });
      return;
    }

    const db = getDb();
    const normalizedEmail = email.trim().toLowerCase();
    if (db.users.some((u) => u.email === normalizedEmail)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const chosenRole: UserRole = role === 'gatherer' ? 'gatherer' : 'citizen';
    const verificationCode = generateOtpCode();
    const { salt, hash } = hashTokenValue(verificationCode);
    const verificationId = makeId('regv');
    const now = Date.now();

    db.pendingRegistrations = db.pendingRegistrations.filter(
      (p) => p.email !== normalizedEmail && p.expiresAt > now
    );

    db.pendingRegistrations.push({
      id: verificationId,
      email: normalizedEmail,
      displayName: displayName.trim(),
      role: chosenRole,
      passwordHash: hashPassword(password),
      salt,
      codeHash: hash,
      attempts: 0,
      expiresAt: now + 10 * 60 * 1000,
      createdAt: new Date(now).toISOString(),
    });
    saveDb();

    res.json({
      verificationId,
      maskedEmail: normalizedEmail.replace(/(^.).+(@.*$)/, '$1***$2'),
      expiresInSeconds: 600,
      previewDispatchCode: verificationCode,
    });
  });

  // Step 1b of Registration: Resend email verification code (rate-limited)
  app.post('/api/auth/register/resend', (req, res) => {
    const { verificationId } = req.body ?? {};
    if (typeof verificationId !== 'string' || !verificationId) {
      res.status(400).json({ error: 'Verification ID is required.' });
      return;
    }

    const db = getDb();
    const pending = db.pendingRegistrations.find((p) => p.id === verificationId);
    const now = Date.now();
    if (!pending || pending.expiresAt <= now) {
      res.status(401).json({ error: 'Verification session expired. Please submit your details again.' });
      return;
    }

    const lastSentMs = new Date(pending.createdAt).getTime();
    if (now - lastSentMs < 10_000) {
      res.status(429).json({ error: 'Please wait a few seconds before requesting another code.' });
      return;
    }

    const verificationCode = generateOtpCode();
    const { salt, hash } = hashTokenValue(verificationCode);
    pending.salt = salt;
    pending.codeHash = hash;
    pending.attempts = 0;
    pending.expiresAt = now + 10 * 60 * 1000;
    pending.createdAt = new Date(now).toISOString();
    saveDb();

    res.json({
      verificationId: pending.id,
      maskedEmail: pending.email.replace(/(^.).+(@.*$)/, '$1***$2'),
      expiresInSeconds: 600,
      previewDispatchCode: verificationCode,
    });
  });

  // Step 2 of Registration: Verify email code, then create account
  app.post('/api/auth/register/verify', (req, res) => {
    const { verificationId, code } = req.body ?? {};
    if (typeof verificationId !== 'string' || typeof code !== 'string') {
      res.status(400).json({ error: 'Verification ID and 6-digit email code are required.' });
      return;
    }

    const db = getDb();
    const pending = db.pendingRegistrations.find((p) => p.id === verificationId);
    if (!pending || pending.expiresAt <= Date.now()) {
      res.status(401).json({ error: 'Email verification code expired. Please request a new code.' });
      return;
    }

    if (pending.attempts >= 5) {
      db.pendingRegistrations = db.pendingRegistrations.filter((p) => p.id !== verificationId);
      saveDb();
      res.status(429).json({ error: 'Too many invalid attempts. Please restart registration.' });
      return;
    }

    if (!verifyHashedTokenValue(code.trim(), pending.salt, pending.codeHash)) {
      pending.attempts += 1;
      saveDb();
      res.status(401).json({
        error: `Incorrect email verification code. ${5 - pending.attempts} attempt(s) remaining.`,
      });
      return;
    }

    if (db.users.some((u) => u.email === pending.email)) {
      db.pendingRegistrations = db.pendingRegistrations.filter((p) => p.id !== verificationId);
      saveDb();
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    db.pendingRegistrations = db.pendingRegistrations.filter((p) => p.id !== verificationId);
    const userId = makeId('usr');
    const handleSuffix = userId.slice(-4).toUpperCase();

    const newUser: StoredUser = {
      id: userId,
      email: pending.email,
      emailVerified: true,
      authProvider: 'local',
      displayName: pending.displayName,
      civicHandle: `Civic-${handleSuffix}`,
      role: pending.role,
      passwordHash: pending.passwordHash,
      totpEnabled: false,
      totpSecret: null,
      pendingTotpSecret: null,
      backupCodes: [],
      passkeys: [],
      privacy: {
        usePseudonymousHandleInForums: false,
        hideEmailFromDirectory: true,
        showGathererCredential: pending.role === 'gatherer',
      },
      securityEvents: [],
      createdAt: new Date().toISOString(),
    };

    recordSecurityEvent(
      newUser,
      'Email Verified & Account Created',
      `Verified ${pending.email} and registered as ${pending.role}`,
      'password'
    );
    db.users.push(newUser);
    const { token, sessionId } = createUserSession(newUser, 'password', false);
    saveDb();

    res.status(201).json({
      token,
      user: toUserProfileView(newUser, sessionId),
    });
  });

  // Lightweight OAuth mode & Firebase console metadata (for synchronous popup launch)
  app.get('/api/auth/oauth/status', (req, res) => {
    const baseUrl = getAppBaseUrl(req);
    const firebaseProjectId = getFirebaseConfigProjectId();
    const googleDirect = Boolean(process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim());
    const appleDirect = Boolean(process.env.APPLE_CLIENT_ID?.trim());

    res.json({
      google: {
        configured: googleDirect || Boolean(firebaseProjectId),
        mode: googleDirect ? 'direct' : firebaseProjectId ? 'firebase' : 'unconfigured',
        callbackUrl: `${baseUrl}/api/auth/oauth/google/callback`,
      },
      apple: {
        configured: appleDirect || Boolean(firebaseProjectId),
        mode: appleDirect ? 'direct' : firebaseProjectId ? 'firebase' : 'unconfigured',
        callbackUrl: `${baseUrl}/api/auth/oauth/apple/callback`,
      },
      projectId: firebaseProjectId,
      firebaseSettingsUrl: firebaseProjectId
        ? `https://console.firebase.google.com/project/${firebaseProjectId}/authentication/settings`
        : null,
      firebaseProvidersUrl: firebaseProjectId
        ? `https://console.firebase.google.com/project/${firebaseProjectId}/authentication/providers`
        : null,
      firebaseCallbackUrl: firebaseProjectId
        ? `https://${firebaseProjectId}.firebaseapp.com/__/auth/handler`
        : null,
    });
  });

  // Google & Apple Quick Login OAuth URL / mode builder
  app.get('/api/auth/oauth/:provider/url', (req, res) => {
    const provider = req.params.provider;
    if (provider !== 'google' && provider !== 'apple') {
      res.status(400).json({ error: 'Unsupported OAuth provider.' });
      return;
    }

    const baseUrl = getAppBaseUrl(req);
    const callbackUrl = `${baseUrl}/api/auth/oauth/${provider}/callback`;
    const chosenRole: UserRole = req.query.role === 'gatherer' ? 'gatherer' : 'citizen';
    const firebaseProjectId = getFirebaseConfigProjectId();

    const db = getDb();
    const now = Date.now();
    db.oauthStates = db.oauthStates.filter((s) => s.expiresAt > now);

    if (provider === 'google') {
      const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
      const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
      if (clientId && clientSecret) {
        const state = crypto.randomBytes(20).toString('hex');
        const nonce = crypto.randomBytes(16).toString('hex');
        db.oauthStates.push({
          state,
          provider: 'google',
          nonce,
          role: chosenRole,
          expiresAt: now + 10 * 60 * 1000,
        });
        saveDb();

        const params = new URLSearchParams({
          client_id: clientId,
          redirect_uri: callbackUrl,
          response_type: 'code',
          scope: 'openid email profile',
          state,
          prompt: 'select_account',
        });
        res.json({
          configured: true,
          mode: 'direct',
          url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
          callbackUrl,
        });
        return;
      }

      if (firebaseProjectId) {
        res.json({
          configured: true,
          mode: 'firebase',
          projectId: firebaseProjectId,
        });
        return;
      }

      res.json({
        configured: false,
        provider: 'google',
        callbackUrl,
        requiredEnvVars: ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'],
        error: 'Google OAuth credentials are not configured yet in Settings -> Secrets.',
      });
      return;
    }

    const appleClientId = process.env.APPLE_CLIENT_ID?.trim();
    if (appleClientId) {
      const state = crypto.randomBytes(20).toString('hex');
      const nonce = crypto.randomBytes(16).toString('hex');
      db.oauthStates.push({
        state,
        provider: 'apple',
        nonce,
        role: chosenRole,
        expiresAt: now + 10 * 60 * 1000,
      });
      saveDb();

      const params = new URLSearchParams({
        client_id: appleClientId,
        redirect_uri: callbackUrl,
        response_type: 'code id_token',
        response_mode: 'form_post',
        scope: 'name email',
        state,
        nonce,
      });
      res.json({
        configured: true,
        mode: 'direct',
        url: `https://appleid.apple.com/auth/authorize?${params.toString()}`,
        callbackUrl,
      });
      return;
    }

    if (firebaseProjectId) {
      res.json({
        configured: true,
        mode: 'firebase',
        projectId: firebaseProjectId,
        firebaseProvidersUrl: `https://console.firebase.google.com/project/${firebaseProjectId}/authentication/providers`,
        firebaseCallbackUrl: `https://${firebaseProjectId}.firebaseapp.com/__/auth/handler`,
        directCallbackUrl: callbackUrl,
      });
      return;
    }

    res.json({
      configured: false,
      provider: 'apple',
      callbackUrl,
      requiredEnvVars: ['APPLE_CLIENT_ID'],
      error: 'Apple Sign-In Services ID (APPLE_CLIENT_ID) is not configured yet in Settings -> Secrets.',
    });
  });

  // Google OAuth Callback
  app.get(['/api/auth/oauth/google/callback', '/api/auth/oauth/google/callback/'], async (req, res) => {
    const code = typeof req.query.code === 'string' ? req.query.code : '';
    const state = typeof req.query.state === 'string' ? req.query.state : '';
    const errParam = typeof req.query.error === 'string' ? req.query.error : '';

    if (errParam) {
      res.send(renderOAuthCallbackHtml({ type: 'KYR_OAUTH_ERROR', error: `Google sign-in cancelled: ${errParam}` }, 'Google Sign-In Cancelled'));
      return;
    }

    const db = getDb();
    const stateRecord = db.oauthStates.find(
      (s) => s.state === state && s.provider === 'google' && s.expiresAt > Date.now()
    );
    if (!stateRecord || !code) {
      res.status(400).send(renderOAuthCallbackHtml({ type: 'KYR_OAUTH_ERROR', error: 'Invalid or expired Google OAuth state.' }, 'OAuth State Error'));
      return;
    }
    db.oauthStates = db.oauthStates.filter((s) => s.state !== state);

    const clientId = process.env.GOOGLE_CLIENT_ID?.trim() || '';
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim() || '';
    const redirectUri = `${getAppBaseUrl(req)}/api/auth/oauth/google/callback`;

    try {
      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code,
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: redirectUri,
          grant_type: 'authorization_code',
        }),
      });
      const tokenData = (await tokenRes.json()) as { access_token?: string; error?: string };
      if (!tokenRes.ok || !tokenData.access_token) {
        throw new Error(tokenData.error || 'Failed to exchange Google authorization code.');
      }

      const profileRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      });
      const profile = (await profileRes.json()) as {
        email?: string;
        email_verified?: boolean;
        name?: string;
      };
      if (!profileRes.ok || !profile.email || !profile.email_verified) {
        throw new Error('Google account email could not be verified.');
      }

      const user = findOrCreateOAuthUser(
        profile.email,
        profile.name || profile.email.split('@')[0],
        'google',
        stateRecord.role
      );
      const exchangeCode = crypto.randomBytes(24).toString('hex');
      db.oauthExchangeCodes = db.oauthExchangeCodes.filter((c) => c.expiresAt > Date.now());
      db.oauthExchangeCodes.push({
        code: exchangeCode,
        userId: user.id,
        provider: 'google',
        expiresAt: Date.now() + 60 * 1000,
      });
      saveDb();

      res.send(
        renderOAuthCallbackHtml(
          { type: 'KYR_OAUTH_SUCCESS', exchangeCode, provider: 'google' },
          'Google Sign-In Complete'
        )
      );
    } catch (err) {
      res.status(400).send(
        renderOAuthCallbackHtml(
          {
            type: 'KYR_OAUTH_ERROR',
            error: err instanceof Error ? err.message : 'Google authentication failed.',
          },
          'Google Sign-In Failed'
        )
      );
    }
  });

  // Apple OAuth Callback (response_mode=form_post)
  app.post(['/api/auth/oauth/apple/callback', '/api/auth/oauth/apple/callback/'], async (req, res) => {
    const state = typeof req.body?.state === 'string' ? req.body.state : '';
    const idToken = typeof req.body?.id_token === 'string' ? req.body.id_token : '';
    const errParam = typeof req.body?.error === 'string' ? req.body.error : '';

    if (errParam) {
      res.send(renderOAuthCallbackHtml({ type: 'KYR_OAUTH_ERROR', error: `Apple sign-in cancelled: ${errParam}` }, 'Apple Sign-In Cancelled'));
      return;
    }

    const db = getDb();
    const stateRecord = db.oauthStates.find(
      (s) => s.state === state && s.provider === 'apple' && s.expiresAt > Date.now()
    );
    if (!stateRecord || !idToken) {
      res.status(400).send(renderOAuthCallbackHtml({ type: 'KYR_OAUTH_ERROR', error: 'Invalid or expired Apple OAuth state.' }, 'OAuth State Error'));
      return;
    }
    db.oauthStates = db.oauthStates.filter((s) => s.state !== state);

    const appleClientId = process.env.APPLE_CLIENT_ID?.trim() || '';
    try {
      const verified = await verifyAppleIdToken(idToken, stateRecord.nonce, appleClientId);
      if (!verified.emailVerified) {
        throw new Error('Apple account email is not verified.');
      }

      let fullName = verified.email.split('@')[0];
      if (typeof req.body?.user === 'string') {
        try {
          const parsedUser = JSON.parse(req.body.user) as {
            name?: { firstName?: string; lastName?: string };
          };
          const combined = [parsedUser.name?.firstName, parsedUser.name?.lastName]
            .filter(Boolean)
            .join(' ')
            .trim();
          if (combined) fullName = combined;
        } catch {
          // ignore malformed optional user JSON
        }
      }

      const user = findOrCreateOAuthUser(verified.email, fullName, 'apple', stateRecord.role);
      const exchangeCode = crypto.randomBytes(24).toString('hex');
      db.oauthExchangeCodes = db.oauthExchangeCodes.filter((c) => c.expiresAt > Date.now());
      db.oauthExchangeCodes.push({
        code: exchangeCode,
        userId: user.id,
        provider: 'apple',
        expiresAt: Date.now() + 60 * 1000,
      });
      saveDb();

      res.send(
        renderOAuthCallbackHtml(
          { type: 'KYR_OAUTH_SUCCESS', exchangeCode, provider: 'apple' },
          'Apple Sign-In Complete'
        )
      );
    } catch (err) {
      res.status(400).send(
        renderOAuthCallbackHtml(
          {
            type: 'KYR_OAUTH_ERROR',
            error: err instanceof Error ? err.message : 'Apple authentication failed.',
          },
          'Apple Sign-In Failed'
        )
      );
    }
  });

  // Exchange single-use OAuth popup code for Bearer token
  app.post('/api/auth/oauth/exchange', (req, res) => {
    const { exchangeCode } = req.body ?? {};
    if (typeof exchangeCode !== 'string' || !exchangeCode) {
      res.status(400).json({ error: 'Exchange code is required.' });
      return;
    }

    const db = getDb();
    const record = db.oauthExchangeCodes.find(
      (c) => c.code === exchangeCode && c.expiresAt > Date.now()
    );
    if (!record) {
      res.status(401).json({ error: 'OAuth exchange code expired or already used.' });
      return;
    }

    db.oauthExchangeCodes = db.oauthExchangeCodes.filter((c) => c.code !== exchangeCode);
    const user = db.users.find((u) => u.id === record.userId);
    if (!user) {
      saveDb();
      res.status(404).json({ error: 'User account not found.' });
      return;
    }

    const { token, sessionId } = createUserSession(user, record.provider, true);
    saveDb();

    res.json({
      token,
      user: toUserProfileView(user, sessionId),
    });
  });

  // Verify Firebase Auth ID token (Google / Apple) and issue KnowYourRep Bearer session
  app.post('/api/auth/oauth/firebase', async (req, res) => {
    const { idToken, provider, role, displayName } = req.body ?? {};
    if (typeof idToken !== 'string' || !idToken.trim()) {
      res.status(400).json({ error: 'Firebase ID token is required.' });
      return;
    }
    if (provider !== 'google' && provider !== 'apple') {
      res.status(400).json({ error: 'Unsupported OAuth provider.' });
      return;
    }

    const adminApp = getFirebaseAdminApp();
    if (!adminApp) {
      res.status(503).json({ error: 'Firebase Authentication is not provisioned yet.' });
      return;
    }

    try {
      const decoded = await getAdminAuth(adminApp).verifyIdToken(idToken.trim());
      const expectedSignInProvider = provider === 'google' ? 'google.com' : 'apple.com';
      if (decoded.firebase?.sign_in_provider !== expectedSignInProvider) {
        res.status(403).json({ error: 'Token sign-in provider does not match requested provider.' });
        return;
      }

      if (!decoded.email || !decoded.email_verified) {
        res.status(400).json({ error: 'Account email must be verified before signing in.' });
        return;
      }

      const chosenRole: UserRole = role === 'gatherer' ? 'gatherer' : 'citizen';
      const resolvedName =
        (typeof decoded.name === 'string' && decoded.name.trim()) ||
        (typeof displayName === 'string' && displayName.trim()) ||
        decoded.email.split('@')[0];

      const user = findOrCreateOAuthUser(decoded.email, resolvedName, provider, chosenRole);
      const { token, sessionId } = createUserSession(user, provider, true);
      saveDb();

      res.json({
        token,
        user: toUserProfileView(user, sessionId),
      });
    } catch (err) {
      res.status(401).json({
        error: err instanceof Error ? err.message : 'Unable to verify sign-in token.',
      });
    }
  });

  // Password Sign In (triggers 2FA challenge if enabled)
  app.post('/api/auth/login', (req, res) => {
    const { email, password, captchaId, captchaAnswer } = req.body ?? {};
    if (typeof email !== 'string' || typeof password !== 'string') {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const captchaCheck = verifyAndConsumeCaptcha(captchaId, captchaAnswer);
    if (!captchaCheck.ok) {
      res.status(400).json({ error: captchaCheck.error });
      return;
    }

    const db = getDb();
    const user = db.users.find((u) => u.email === email.trim().toLowerCase());
    if (!user || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    if (user.totpEnabled && user.totpSecret) {
      const mfaChallengeToken = signToken({
        sid: makeId('mfa'),
        uid: user.id,
        purpose: 'mfa_pending',
        exp: Date.now() + 5 * 60 * 1000,
      });
      res.json({
        mfaRequired: true,
        mfaChallengeToken,
        email: user.email,
      });
      return;
    }

    recordSecurityEvent(user, 'Sign In', 'Authenticated with password', 'password');
    const { token, sessionId } = createUserSession(user, 'password', false);
    saveDb();

    res.json({
      mfaRequired: false,
      token,
      user: toUserProfileView(user, sessionId),
    });
  });

  // Complete 2FA TOTP or Backup Code Sign In
  app.post('/api/auth/login/2fa', (req, res) => {
    const { mfaChallengeToken, code } = req.body ?? {};
    if (typeof mfaChallengeToken !== 'string' || typeof code !== 'string') {
      res.status(400).json({ error: 'Challenge token and verification code are required.' });
      return;
    }

    const payload = verifySignedToken(mfaChallengeToken);
    if (!payload || payload.purpose !== 'mfa_pending') {
      res.status(401).json({ error: '2FA challenge expired. Please sign in again.' });
      return;
    }

    const db = getDb();
    const user = db.users.find((u) => u.id === payload.uid);
    if (!user || !user.totpEnabled || !user.totpSecret) {
      res.status(401).json({ error: '2FA is not active on this account.' });
      return;
    }

    const trimmed = code.trim().toUpperCase();
    let verified = verifyTotpToken(user.totpSecret, trimmed);
    let usedBackup = false;

    if (!verified) {
      const backupIdx = user.backupCodes.findIndex(
        (b) => !b.used && verifyHashedTokenValue(trimmed, b.salt, b.hash)
      );
      if (backupIdx !== -1) {
        user.backupCodes[backupIdx].used = true;
        verified = true;
        usedBackup = true;
      }
    }

    if (!verified) {
      res.status(401).json({ error: 'Invalid 2FA authenticator or backup code.' });
      return;
    }

    recordSecurityEvent(
      user,
      'Sign In (2FA)',
      usedBackup ? 'Authenticated with password + single-use backup code' : 'Authenticated with password + TOTP',
      'password+2fa'
    );
    const { token, sessionId } = createUserSession(user, 'password+2fa', true);
    saveDb();

    res.json({
      token,
      user: toUserProfileView(user, sessionId),
    });
  });

  // Request 6-digit OTP Code (login or step-up)
  app.post('/api/auth/otp/request', (req, res) => {
    const { email, purpose, captchaId, captchaAnswer } = req.body ?? {};
    if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      res.status(400).json({ error: 'Enter a valid registered email address.' });
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    const otpPurpose = purpose === 'step_up' ? 'step_up' : 'login';

    if (otpPurpose === 'step_up') {
      const authedUser = getAuthenticatedUser(req);
      if (!authedUser || authedUser.email !== normalizedEmail) {
        res.status(401).json({ error: 'Active session required for step-up OTP.' });
        return;
      }
    } else {
      const captchaCheck = verifyAndConsumeCaptcha(captchaId, captchaAnswer);
      if (!captchaCheck.ok) {
        res.status(400).json({ error: captchaCheck.error });
        return;
      }
    }

    const db = getDb();
    const user = db.users.find((u) => u.email === normalizedEmail);
    if (!user) {
      res.status(404).json({ error: 'No KnowYourRep account is registered with that email yet.' });
      return;
    }

    const otpCode = generateOtpCode();
    const { salt, hash } = hashTokenValue(otpCode);
    const challengeId = makeId('otp');
    const expiresAt = Date.now() + 5 * 60 * 1000;

    // Remove previous challenges for this email & purpose
    db.otpChallenges = db.otpChallenges.filter(
      (c) => !(c.email === normalizedEmail && c.purpose === otpPurpose) && c.expiresAt > Date.now()
    );

    db.otpChallenges.push({
      id: challengeId,
      email: normalizedEmail,
      purpose: otpPurpose,
      salt,
      hash,
      attempts: 0,
      expiresAt,
      createdAt: new Date().toISOString(),
    });

    recordSecurityEvent(user, 'OTP Issued', `6-digit ${otpPurpose} verification code generated`, 'otp');
    saveDb();

    // Sandbox verification dispatch notice: returns previewDispatchCode so users without external SMTP can test real hashed OTP verification
    res.json({
      challengeId,
      expiresInSeconds: 300,
      maskedEmail: normalizedEmail.replace(/(^.).+(@.*$)/, '$1***$2'),
      previewDispatchCode: otpCode,
    });
  });

  // Verify 6-digit OTP Code
  app.post('/api/auth/otp/verify', (req, res) => {
    const { challengeId, code } = req.body ?? {};
    if (typeof challengeId !== 'string' || typeof code !== 'string') {
      res.status(400).json({ error: 'OTP challenge ID and 6-digit code are required.' });
      return;
    }

    const db = getDb();
    const challenge = db.otpChallenges.find((c) => c.id === challengeId);
    if (!challenge || challenge.expiresAt <= Date.now()) {
      res.status(401).json({ error: 'OTP code expired or not found. Request a new code.' });
      return;
    }

    if (challenge.attempts >= 5) {
      db.otpChallenges = db.otpChallenges.filter((c) => c.id !== challengeId);
      saveDb();
      res.status(429).json({ error: 'Too many incorrect OTP attempts. Request a fresh code.' });
      return;
    }

    const cleanCode = code.trim();
    if (!verifyHashedTokenValue(cleanCode, challenge.salt, challenge.hash)) {
      challenge.attempts += 1;
      saveDb();
      res.status(401).json({
        error: `Incorrect OTP code. ${5 - challenge.attempts} attempt(s) remaining.`,
      });
      return;
    }

    const user = db.users.find((u) => u.email === challenge.email);
    db.otpChallenges = db.otpChallenges.filter((c) => c.id !== challengeId);

    if (!user) {
      saveDb();
      res.status(404).json({ error: 'Account not found.' });
      return;
    }

    if (challenge.purpose === 'step_up') {
      recordSecurityEvent(user, 'OTP Verified', 'Completed step-up OTP verification', 'otp');
      saveDb();
      res.json({ verified: true, purpose: 'step_up' });
      return;
    }

    recordSecurityEvent(user, 'Sign In (OTP)', 'Authenticated via one-time 6-digit verification code', 'otp');
    const { token, sessionId } = createUserSession(user, 'otp', true);
    saveDb();

    res.json({
      verified: true,
      token,
      user: toUserProfileView(user, sessionId),
    });
  });

  // Current authenticated user profile & security state
  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    res.json({ user: toUserProfileView(req.authUser!, req.authSessionId!) });
  });

  // Logout current session
  app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res) => {
    const db = getDb();
    db.sessions = db.sessions.filter((s) => s.id !== req.authSessionId);
    saveDb();
    res.json({ ok: true });
  });

  // Revoke all other active sessions
  app.post('/api/auth/sessions/revoke-others', requireAuth, (req: AuthedRequest, res) => {
    const db = getDb();
    const user = req.authUser!;
    const beforeCount = db.sessions.filter((s) => s.userId === user.id).length;
    db.sessions = db.sessions.filter(
      (s) => s.userId !== user.id || s.id === req.authSessionId
    );
    const revokedCount = Math.max(0, beforeCount - 1);
    recordSecurityEvent(
      user,
      'Sessions Revoked',
      `Signed out ${revokedCount} other active session(s)`,
      'session'
    );
    saveDb();
    res.json({ user: toUserProfileView(user, req.authSessionId!), revokedCount });
  });

  // Change password (requires current password)
  app.post('/api/auth/password/change', requireAuth, (req: AuthedRequest, res) => {
    const { currentPassword, newPassword } = req.body ?? {};
    const user = req.authUser!;

    if (typeof currentPassword !== 'string' || typeof newPassword !== 'string') {
      res.status(400).json({ error: 'Current and new passwords are required.' });
      return;
    }
    if (!verifyPassword(currentPassword, user.passwordHash)) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }
    const strength = validatePasswordStrength(newPassword);
    if (!strength.valid) {
      res.status(400).json({ error: strength.reason });
      return;
    }

    user.passwordHash = hashPassword(newPassword);
    const db = getDb();
    db.sessions = db.sessions.filter(
      (s) => s.userId !== user.id || s.id === req.authSessionId
    );
    recordSecurityEvent(
      user,
      'Password Updated',
      'Changed account password and revoked other sessions',
      'password'
    );
    saveDb();

    res.json({ user: toUserProfileView(user, req.authSessionId!) });
  });

  // Setup 2FA TOTP (generates secret + QR code data URL)
  app.post('/api/auth/2fa/setup', requireAuth, async (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const secret = generateBase32Secret(20);
    user.pendingTotpSecret = secret;
    saveDb();

    const otpauthUri = generateTotpUri(user.email, secret);
    const qrDataUrl = await generateQrDataUrl(otpauthUri);

    res.json({
      secret,
      otpauthUri,
      qrDataUrl,
    });
  });

  // Enable 2FA TOTP after verifying first 6-digit code
  app.post('/api/auth/2fa/enable', requireAuth, (req: AuthedRequest, res) => {
    const { code } = req.body ?? {};
    const user = req.authUser!;
    if (typeof code !== 'string' || !user.pendingTotpSecret) {
      res.status(400).json({ error: 'Start 2FA setup and enter the 6-digit authenticator code.' });
      return;
    }

    if (!verifyTotpToken(user.pendingTotpSecret, code)) {
      res.status(401).json({ error: 'The 6-digit authenticator code did not match. Check device time and retry.' });
      return;
    }

    const { plain, hashed } = generateBackupCodes(6);
    user.totpSecret = user.pendingTotpSecret;
    user.pendingTotpSecret = null;
    user.totpEnabled = true;
    user.backupCodes = hashed.map((h) => ({ ...h, used: false }));
    recordSecurityEvent(user, '2FA Enabled', 'Activated TOTP authenticator app and generated 6 backup codes', '2fa');
    saveDb();

    res.json({
      backupCodes: plain,
      user: toUserProfileView(user, req.authSessionId!),
    });
  });

  // Disable 2FA TOTP (requires current password verification)
  app.post('/api/auth/2fa/disable', requireAuth, (req: AuthedRequest, res) => {
    const { password } = req.body ?? {};
    const user = req.authUser!;
    if (typeof password !== 'string' || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: 'Verify your current password to disable 2FA.' });
      return;
    }

    user.totpEnabled = false;
    user.totpSecret = null;
    user.pendingTotpSecret = null;
    user.backupCodes = [];
    recordSecurityEvent(user, '2FA Disabled', 'Disabled TOTP authenticator protection', '2fa');
    saveDb();

    res.json({ user: toUserProfileView(user, req.authSessionId!) });
  });

  // Passkey Registration Options (WebAuthn)
  app.post('/api/auth/passkey/register/options', requireAuth, async (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const db = getDb();
    const { rpID } = getWebAuthnContext(req);

    const options = await generateRegistrationOptions({
      rpName: 'KnowYourRep',
      rpID,
      userName: user.email,
      userDisplayName: user.displayName,
      attestationType: 'none',
      excludeCredentials: user.passkeys.map((pk) => ({
        id: pk.id,
        transports: pk.transports,
      })),
      authenticatorSelection: {
        residentKey: 'preferred',
        userVerification: 'preferred',
      },
    });

    db.webauthnChallenges = db.webauthnChallenges.filter((c) => c.expiresAt > Date.now());
    db.webauthnChallenges.push({
      challenge: options.challenge,
      userId: user.id,
      purpose: 'register',
      expiresAt: Date.now() + 5 * 60 * 1000,
    });
    saveDb();

    res.json(options);
  });

  // Passkey Registration Verify (WebAuthn)
  app.post('/api/auth/passkey/register/verify', requireAuth, async (req: AuthedRequest, res) => {
    const { response, label } = req.body ?? {};
    const user = req.authUser!;
    const db = getDb();
    const { rpID, expectedOrigins } = getWebAuthnContext(req);

    const challengeIdx = db.webauthnChallenges.findIndex(
      (c) => c.userId === user.id && c.purpose === 'register' && c.expiresAt > Date.now()
    );
    if (challengeIdx === -1) {
      res.status(400).json({ error: 'Passkey registration challenge expired. Please try again.' });
      return;
    }
    const expectedChallenge = db.webauthnChallenges[challengeIdx].challenge;
    db.webauthnChallenges.splice(challengeIdx, 1);

    try {
      const verification = await verifyRegistrationResponse({
        response: response as RegistrationResponseJSON,
        expectedChallenge,
        expectedOrigin: expectedOrigins,
        expectedRPID: rpID,
        requireUserVerification: false,
      });

      if (!verification.verified || !verification.registrationInfo) {
        res.status(400).json({ error: 'Passkey registration could not be verified.' });
        return;
      }

      const { credential, credentialDeviceType, credentialBackedUp } = verification.registrationInfo;
      const cleanLabel =
        typeof label === 'string' && label.trim().length > 0
          ? label.trim().slice(0, 48)
          : `Device Passkey ${user.passkeys.length + 1}`;

      user.passkeys.push({
        id: credential.id,
        label: cleanLabel,
        publicKeyB64: Buffer.from(credential.publicKey).toString('base64'),
        counter: credential.counter,
        deviceType: credentialDeviceType,
        backedUp: credentialBackedUp,
        transports: credential.transports,
        createdAt: new Date().toISOString(),
      });

      recordSecurityEvent(user, 'Passkey Registered', `Added WebAuthn passkey "${cleanLabel}"`, 'passkey');
      saveDb();

      res.json({ user: toUserProfileView(user, req.authSessionId!) });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Passkey registration failed.',
      });
    }
  });

  // Passkey Authentication Options (WebAuthn)
  app.post('/api/auth/passkey/login/options', async (req, res) => {
    const { email } = req.body ?? {};
    const db = getDb();
    const { rpID } = getWebAuthnContext(req);

    let allowCredentials: Array<{ id: string; transports?: string[] }> | undefined;
    if (typeof email === 'string' && email.trim().length > 0) {
      const user = db.users.find((u) => u.email === email.trim().toLowerCase());
      if (!user || user.passkeys.length === 0) {
        res.status(404).json({ error: 'No passkey is registered for that email address.' });
        return;
      }
      allowCredentials = user.passkeys.map((pk) => ({
        id: pk.id,
        transports: pk.transports,
      }));
    }

    const options = await generateAuthenticationOptions({
      rpID,
      allowCredentials,
      userVerification: 'preferred',
    });

    db.webauthnChallenges = db.webauthnChallenges.filter((c) => c.expiresAt > Date.now());
    db.webauthnChallenges.push({
      challenge: options.challenge,
      purpose: 'login',
      expiresAt: Date.now() + 5 * 60 * 1000,
    });
    saveDb();

    res.json(options);
  });

  // Passkey Authentication Verify (WebAuthn)
  app.post('/api/auth/passkey/login/verify', async (req, res) => {
    const { response } = req.body ?? {};
    const authResponse = response as AuthenticationResponseJSON;
    if (!authResponse || typeof authResponse.id !== 'string') {
      res.status(400).json({ error: 'Invalid passkey assertion payload.' });
      return;
    }

    const db = getDb();
    const { rpID, expectedOrigins } = getWebAuthnContext(req);

    const matchedUser = db.users.find((u) => u.passkeys.some((pk) => pk.id === authResponse.id));
    if (!matchedUser) {
      res.status(404).json({ error: 'Passkey credential is not recognized.' });
      return;
    }
    const storedPasskey = matchedUser.passkeys.find((pk) => pk.id === authResponse.id)!;

    const challengeRecords = db.webauthnChallenges.filter(
      (c) => c.purpose === 'login' && c.expiresAt > Date.now()
    );
    if (challengeRecords.length === 0) {
      res.status(400).json({ error: 'Passkey login challenge expired. Please try again.' });
      return;
    }

    let verifiedResult: Awaited<ReturnType<typeof verifyAuthenticationResponse>> | null = null;
    for (const ch of challengeRecords) {
      try {
        const result = await verifyAuthenticationResponse({
          response: authResponse,
          expectedChallenge: ch.challenge,
          expectedOrigin: expectedOrigins,
          expectedRPID: rpID,
          requireUserVerification: false,
          credential: {
            id: storedPasskey.id,
            publicKey: new Uint8Array(Buffer.from(storedPasskey.publicKeyB64, 'base64')),
            counter: storedPasskey.counter,
            transports: storedPasskey.transports as never,
          },
        });
        if (result.verified) {
          verifiedResult = result;
          db.webauthnChallenges = db.webauthnChallenges.filter((item) => item.challenge !== ch.challenge);
          break;
        }
      } catch {
        // Try next active challenge if multiple tabs initiated
      }
    }

    if (!verifiedResult || !verifiedResult.verified) {
      res.status(401).json({ error: 'Passkey signature verification failed.' });
      return;
    }

    storedPasskey.counter = verifiedResult.authenticationInfo.newCounter;
    storedPasskey.lastUsedAt = new Date().toISOString();
    recordSecurityEvent(
      matchedUser,
      'Sign In (Passkey)',
      `Authenticated with WebAuthn passkey "${storedPasskey.label}"`,
      'passkey'
    );
    const { token, sessionId } = createUserSession(matchedUser, 'passkey', true);
    saveDb();

    res.json({
      token,
      user: toUserProfileView(matchedUser, sessionId),
    });
  });

  // Delete a passkey
  app.delete('/api/auth/passkeys/:credId', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const credId = req.params.credId;
    const before = user.passkeys.length;
    user.passkeys = user.passkeys.filter((pk) => pk.id !== credId);
    if (user.passkeys.length === before) {
      res.status(404).json({ error: 'Passkey not found.' });
      return;
    }
    recordSecurityEvent(user, 'Passkey Removed', 'Revoked a registered WebAuthn passkey', 'passkey');
    saveDb();
    res.json({ user: toUserProfileView(user, req.authSessionId!) });
  });

  // Privacy & Safety settings
  app.patch('/api/auth/privacy', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const { usePseudonymousHandleInForums, hideEmailFromDirectory, showGathererCredential } =
      req.body ?? {};

    if (typeof usePseudonymousHandleInForums === 'boolean') {
      user.privacy.usePseudonymousHandleInForums = usePseudonymousHandleInForums;
    }
    if (typeof hideEmailFromDirectory === 'boolean') {
      user.privacy.hideEmailFromDirectory = hideEmailFromDirectory;
    }
    if (typeof showGathererCredential === 'boolean') {
      user.privacy.showGathererCredential = showGathererCredential;
    }

    recordSecurityEvent(user, 'Privacy Updated', 'Updated forum identity and privacy preferences', 'privacy');
    saveDb();
    res.json({ user: toUserProfileView(user, req.authSessionId!) });
  });

  // Reviewer/Moderator Claim or Passcode Verification (follows first-run bootstrap pattern)
  app.post('/api/auth/claim-reviewer', requireAuth, (req: AuthedRequest, res) => {
    const { passcode } = req.body ?? {};
    const user = req.authUser!;
    const db = getDb();

    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    if (envPasscode) {
      if (typeof passcode !== 'string' || passcode !== envPasscode) {
        res.status(403).json({ error: 'Invalid verification reviewer passcode.' });
        return;
      }
      user.role = 'reviewer';
      recordSecurityEvent(user, 'Reviewer Credential Verified', 'Elevated to Editorial Verification Reviewer', 'passcode');
      saveDb();
      res.json({ user: toUserProfileView(user, req.authSessionId!), reviewerClaimed: true });
      return;
    }

    if (!db.reviewerClaimed) {
      if (typeof passcode !== 'string' || passcode.trim().length < 8) {
        res.status(400).json({ error: 'Choose a reviewer passcode of at least 8 characters to claim initial Reviewer authority.' });
        return;
      }
      db.reviewerPasscodeHash = hashPassword(passcode.trim());
      db.reviewerClaimed = true;
      user.role = 'reviewer';
      recordSecurityEvent(user, 'Reviewer Seat Claimed', 'Claimed initial Editorial Verification Reviewer authority', 'passcode');
      saveDb();
      res.json({ user: toUserProfileView(user, req.authSessionId!), reviewerClaimed: true });
      return;
    }

    if (
      typeof passcode !== 'string' ||
      !db.reviewerPasscodeHash ||
      !verifyPassword(passcode.trim(), db.reviewerPasscodeHash)
    ) {
      res.status(403).json({ error: 'Reviewer authority is already claimed. Enter the configured reviewer passcode.' });
      return;
    }

    user.role = 'reviewer';
    recordSecurityEvent(user, 'Reviewer Credential Verified', 'Elevated to Editorial Verification Reviewer', 'passcode');
    saveDb();
    res.json({ user: toUserProfileView(user, req.authSessionId!), reviewerClaimed: true });
  });

  // Public Forums — Create Topic
  app.post('/api/forums', requireAuth, (req: AuthedRequest, res) => {
    const { title, category, candidateId, summary } = req.body ?? {};
    const user = req.authUser!;

    if (typeof title !== 'string' || title.trim().length < 10 || title.trim().length > 180) {
      res.status(400).json({ error: 'Topic title must be between 10 and 180 characters.' });
      return;
    }
    if (typeof summary !== 'string' || summary.trim().length < 15 || summary.trim().length > 800) {
      res.status(400).json({ error: 'Topic summary must be between 15 and 800 characters.' });
      return;
    }

    const db = getDb();
    const validCategories = [
      'Governance & Accountability',
      'Agriculture & Food Security',
      'Healthcare & Social Services',
      'Infrastructure & Climate',
      'Education & Labor',
    ];
    const finalCategory = validCategories.includes(category) ? category : 'Governance & Accountability';
    const matchedCandidate =
      typeof candidateId === 'string' && candidateId.trim().length > 0
        ? db.candidates.find((c) => c.id === candidateId)
        : undefined;

    const authorDisplay = user.privacy.usePseudonymousHandleInForums
      ? user.civicHandle
      : user.displayName;

    const newTopic = {
      id: makeId('forum'),
      title: title.trim(),
      category: finalCategory,
      candidateId: matchedCandidate?.id,
      candidateName: matchedCandidate?.fullName,
      summary: summary.trim(),
      authorId: user.id,
      authorDisplay,
      authorRole: user.role,
      createdAt: new Date().toISOString(),
      upvotes: 1,
      upvotedByUserIds: [user.id],
      posts: [],
    };

    db.forums.unshift(newTopic);
    saveDb();
    res.status(201).json({ topic: newTopic, forums: db.forums });
  });

  // Public Forums — Reply to Topic
  app.post('/api/forums/:topicId/posts', requireAuth, (req: AuthedRequest, res) => {
    const { body } = req.body ?? {};
    const user = req.authUser!;
    if (typeof body !== 'string' || body.trim().length < 5 || body.trim().length > 1200) {
      res.status(400).json({ error: 'Comment must be between 5 and 1,200 characters.' });
      return;
    }

    const db = getDb();
    const topic = db.forums.find((f) => f.id === req.params.topicId);
    if (!topic) {
      res.status(404).json({ error: 'Forum topic not found.' });
      return;
    }

    const isPseudonymous = user.privacy.usePseudonymousHandleInForums;
    const newPost = {
      id: makeId('post'),
      authorId: user.id,
      authorDisplay: isPseudonymous ? user.civicHandle : user.displayName,
      authorRole: user.role,
      isPseudonymous,
      body: body.trim(),
      createdAt: new Date().toISOString(),
      upvotes: 1,
      upvotedByUserIds: [user.id],
      reportCount: 0,
      reportedByUserIds: [],
    };

    topic.posts.push(newPost);
    saveDb();
    res.status(201).json({ topic, forums: db.forums });
  });

  // Public Forums — Upvote Topic
  app.post('/api/forums/:topicId/upvote', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const db = getDb();
    const topic = db.forums.find((f) => f.id === req.params.topicId);
    if (!topic) {
      res.status(404).json({ error: 'Forum topic not found.' });
      return;
    }

    const already = topic.upvotedByUserIds.includes(user.id);
    if (already) {
      topic.upvotedByUserIds = topic.upvotedByUserIds.filter((id) => id !== user.id);
      topic.upvotes = Math.max(0, topic.upvotes - 1);
    } else {
      topic.upvotedByUserIds.push(user.id);
      topic.upvotes += 1;
    }
    saveDb();
    res.json({ topic, forums: db.forums });
  });

  // Public Forums — Report / Safety Flag Post
  app.post('/api/forums/:topicId/posts/:postId/report', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const db = getDb();
    const topic = db.forums.find((f) => f.id === req.params.topicId);
    if (!topic) {
      res.status(404).json({ error: 'Forum topic not found.' });
      return;
    }
    const post = topic.posts.find((p) => p.id === req.params.postId);
    if (!post) {
      res.status(404).json({ error: 'Post not found.' });
      return;
    }
    if (!post.reportedByUserIds.includes(user.id)) {
      post.reportedByUserIds.push(user.id);
      post.reportCount += 1;
      saveDb();
    }
    res.json({ topic, forums: db.forums });
  });

  // Submit Candidate Evidence or Regional Polling Dataset into 48-Hour Verification Period
  app.post('/api/submissions', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const {
      candidateId,
      submissionType,
      title,
      documentType,
      publisher,
      sourceUrl,
      evidenceSummary,
      proposedRegion,
      proposedSupportPct,
      proposedUndecidedPct,
      proposedOpposedPct,
      proposedSampleSize,
    } = req.body ?? {};

    const db = getDb();
    const candidate = db.candidates.find((c) => c.id === candidateId);
    if (!candidate) {
      res.status(400).json({ error: 'Select a valid candidate.' });
      return;
    }
    if (typeof title !== 'string' || title.trim().length < 8 || title.trim().length > 180) {
      res.status(400).json({ error: 'Submission title must be between 8 and 180 characters.' });
      return;
    }
    if (typeof publisher !== 'string' || publisher.trim().length < 3 || publisher.trim().length > 100) {
      res.status(400).json({ error: 'Primary source publisher is required.' });
      return;
    }
    const cleanUrl = typeof sourceUrl === 'string' ? sanitizeHttpUrl(sourceUrl) : null;
    if (!cleanUrl) {
      res.status(400).json({ error: 'Provide a valid public http(s) primary source URL.' });
      return;
    }
    if (typeof evidenceSummary !== 'string' || evidenceSummary.trim().length < 20 || evidenceSummary.trim().length > 900) {
      res.status(400).json({ error: 'Evidence summary must be between 20 and 900 characters.' });
      return;
    }

    const validSubmissionTypes = ['Dossier Amendment', 'Primary Source Citation', 'Regional Polling Dataset'];
    const finalSubType = validSubmissionTypes.includes(submissionType)
      ? submissionType
      : 'Primary Source Citation';
    const finalDocType = VALID_DOC_TYPES.includes(documentType) ? documentType : 'Field Survey';

    let statFields: Partial<{
      proposedRegion: PhilippineRegion;
      proposedSupportPct: number;
      proposedUndecidedPct: number;
      proposedOpposedPct: number;
      proposedSampleSize: number;
    }> = {};

    if (finalSubType === 'Regional Polling Dataset') {
      if (!VALID_REGIONS.includes(proposedRegion)) {
        res.status(400).json({ error: 'Select a valid Philippine macro-region for polling data.' });
        return;
      }
      const s = Number(proposedSupportPct);
      const u = Number(proposedUndecidedPct);
      const o = Number(proposedOpposedPct);
      const n = Number(proposedSampleSize);
      if (!Number.isFinite(s) || !Number.isFinite(u) || !Number.isFinite(o) || s < 0 || u < 0 || o < 0 || s + u + o !== 100) {
        res.status(400).json({ error: 'Support + Undecided + Opposed percentages must total exactly 100%.' });
        return;
      }
      if (!Number.isInteger(n) || n < 50 || n > 100000) {
        res.status(400).json({ error: 'Sample size must be an integer between 50 and 100,000.' });
        return;
      }
      statFields = {
        proposedRegion,
        proposedSupportPct: s,
        proposedUndecidedPct: u,
        proposedOpposedPct: o,
        proposedSampleSize: n,
      };
    }

    const now = Date.now();
    const submission = {
      id: makeId('sub'),
      candidateId: candidate.id,
      candidateName: candidate.fullName,
      submissionType: finalSubType,
      title: title.trim(),
      documentType: finalDocType,
      publisher: publisher.trim(),
      sourceUrl: cleanUrl,
      evidenceSummary: evidenceSummary.trim(),
      ...statFields,
      submittedByUserId: user.id,
      submittedByName:
        user.role === 'gatherer' || user.role === 'reviewer'
          ? `${user.displayName} (Verified Gatherer)`
          : `${user.displayName} (Contributor)`,
      submittedAt: new Date(now).toISOString(),
      verificationEndsAt: new Date(now + 48 * 3600_000).toISOString(),
      status: 'pending_verification' as const,
      peerAttestations: 1,
      peerFlags: 0,
      attestedByUserIds: [user.id],
      flaggedByUserIds: [],
    };

    db.submissions.unshift(submission);
    saveDb();
    res.status(201).json({ submission, submissions: db.submissions });
  });

  // Peer Attest or Flag a submission during Verification Period
  app.post('/api/submissions/:id/attest', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const { action } = req.body ?? {};
    const db = getDb();
    const submission = db.submissions.find((s) => s.id === req.params.id);
    if (!submission) {
      res.status(404).json({ error: 'Submission not found.' });
      return;
    }
    if (submission.status !== 'pending_verification') {
      res.status(400).json({ error: 'This submission has already completed verification.' });
      return;
    }

    if (action === 'flag') {
      if (!submission.flaggedByUserIds.includes(user.id)) {
        submission.flaggedByUserIds.push(user.id);
        submission.peerFlags += 1;
      }
    } else {
      if (!submission.attestedByUserIds.includes(user.id)) {
        submission.attestedByUserIds.push(user.id);
        submission.peerAttestations += 1;
      }
    }

    saveDb();
    res.json({ submission, submissions: db.submissions });
  });

  // Editorial Reviewer Final Verification Release or Dispute
  app.post('/api/submissions/:id/review', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'reviewer') {
      res.status(403).json({ error: 'Editorial Verification Reviewer credentials required to release material.' });
      return;
    }

    const { decision, note } = req.body ?? {};
    const db = getDb();
    const submission = db.submissions.find((s) => s.id === req.params.id);
    if (!submission) {
      res.status(404).json({ error: 'Submission not found.' });
      return;
    }

    const nowIso = new Date().toISOString();
    submission.reviewedBy = user.displayName;
    submission.reviewedAt = nowIso;
    submission.reviewerNote = typeof note === 'string' ? note.trim().slice(0, 400) : '';

    if (decision === 'dispute') {
      submission.status = 'disputed';
      saveDb();
      res.json({
        submission,
        submissions: db.submissions,
        sources: db.sources,
        candidates: db.candidates,
      });
      return;
    }

    submission.status = 'verified';
    const nextAccNum = `KYR-SRC-2026-${String(db.sources.length + 1).padStart(3, '0')}`;
    const newSource: VerifiedSourceRecord = {
      id: makeId('src'),
      accessionNumber: nextAccNum,
      candidateId: submission.candidateId,
      title: submission.title,
      documentType: submission.documentType,
      publisher: submission.publisher,
      url: submission.sourceUrl,
      publishedDate: submission.submittedAt.slice(0, 10),
      verifiedDate: nowIso.slice(0, 10),
      gathererName: submission.submittedByName,
      summary: submission.evidenceSummary,
    };
    db.sources.unshift(newSource);

    const candidate = db.candidates.find((c) => c.id === submission.candidateId);
    if (candidate) {
      candidate.lastVerifiedAt = nowIso;
      candidate.verificationCount += 1;
      if (
        submission.submissionType === 'Regional Polling Dataset' &&
        submission.proposedRegion &&
        typeof submission.proposedSupportPct === 'number' &&
        typeof submission.proposedUndecidedPct === 'number' &&
        typeof submission.proposedOpposedPct === 'number' &&
        typeof submission.proposedSampleSize === 'number'
      ) {
        const idx = candidate.regionalStats.findIndex((r) => r.region === submission.proposedRegion);
        const updatedStat = {
          region: submission.proposedRegion,
          supportPct: submission.proposedSupportPct,
          undecidedPct: submission.proposedUndecidedPct,
          opposedPct: submission.proposedOpposedPct,
          sampleSize: submission.proposedSampleSize,
          marginOfError: `±${Math.max(1.2, Math.round((98 / Math.sqrt(submission.proposedSampleSize)) * 10) / 10)}%`,
          periodLabel: 'Verified Update',
          sourceAccession: nextAccNum,
        };
        if (idx !== -1) {
          candidate.regionalStats[idx] = updatedStat;
        } else {
          candidate.regionalStats.push(updatedStat);
        }
      }
    }

    saveDb();
    res.json({
      submission,
      submissions: db.submissions,
      sources: db.sources,
      candidates: db.candidates,
    });
  });

  // Vite middleware in dev / static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`KnowYourRep server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start KnowYourRep server:', err);
  process.exit(1);
});
