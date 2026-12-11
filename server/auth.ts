import crypto from 'crypto';
import type { Request, Response, NextFunction } from 'express';
import { db } from './db.ts';

const TOKEN_SECRET = process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
  ? process.env.SESSION_SECRET
  : crypto.randomBytes(32).toString('hex');

const TOKEN_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  phone: string;
  role: 'ADMIN' | 'CLIENT';
  notifyEmail: boolean;
  notifyInApp: boolean;
}

export interface AuthedRequest extends Request {
  user?: AuthUser;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

export function timingSafeCompareString(a: string, b: string): boolean {
  const aHash = crypto.createHash('sha256').update(a).digest();
  const bHash = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(aHash, bHash);
}

interface TokenPayload {
  uid: number;
  role: 'ADMIN' | 'CLIENT';
  exp: number;
}

export function signToken(userId: number, role: 'ADMIN' | 'CLIENT'): string {
  const payload: TokenPayload = {
    uid: userId,
    role,
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', TOKEN_SECRET)
    .update(payloadB64)
    .digest('base64url');
  return `${payloadB64}.${sig}`;
}

export function verifyToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', TOKEN_SECRET)
    .update(payloadB64)
    .digest('base64url');
  if (!timingSafeCompareString(sig, expectedSig)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as TokenPayload;
    if (!parsed || typeof parsed.uid !== 'number' || typeof parsed.exp !== 'number') return null;
    if (Date.now() > parsed.exp) return null;
    if (parsed.role !== 'ADMIN' && parsed.role !== 'CLIENT') return null;
    return parsed;
  } catch {
    return null;
  }
}

export function hasEnvAdminPasscode(): boolean {
  return Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
}

export function getClaimedAdminUser(): { id: number; name: string; email: string; phone: string; password_hash: string; notify_email: number; notify_in_app: number } | undefined {
  return db
    .prepare("SELECT id, name, email, phone, password_hash, notify_email, notify_in_app FROM users WHERE role = 'ADMIN' ORDER BY id ASC LIMIT 1")
    .get() as { id: number; name: string; email: string; phone: string; password_hash: string; notify_email: number; notify_in_app: number } | undefined;
}

export function ensureEnvAdminUser(): { id: number; name: string; email: string; phone: string; notify_email: number; notify_in_app: number } {
  const existing = getClaimedAdminUser();
  if (existing) return existing;
  // Create a locked placeholder record whose auth is verified exclusively against process.env.ADMIN_PASSCODE
  const info = db
    .prepare(
      "INSERT INTO users (name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, 'ADMIN')"
    )
    .run('HORNET95 Admin', 'admin@hornet95.local', '+91 98450 00095', 'ENV_OVERRIDE_ONLY');
  return {
    id: info.lastInsertRowid as number,
    name: 'HORNET95 Admin',
    email: 'admin@hornet95.local',
    phone: '+91 98450 00095',
    notify_email: 1,
    notify_in_app: 1,
  };
}

export function getUserById(id: number): AuthUser | null {
  const row = db
    .prepare('SELECT id, name, email, phone, role, notify_email, notify_in_app FROM users WHERE id = ?')
    .get(id) as
    | {
        id: number;
        name: string;
        email: string;
        phone: string;
        role: 'ADMIN' | 'CLIENT';
        notify_email: number;
        notify_in_app: number;
      }
    | undefined;
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    role: row.role,
    notifyEmail: Boolean(row.notify_email),
    notifyInApp: Boolean(row.notify_in_app),
  };
}

function extractBearer(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token.length > 0 ? token : null;
}

export function optionalAuth(req: AuthedRequest, _res: Response, next: NextFunction): void {
  const token = extractBearer(req);
  if (token) {
    const payload = verifyToken(token);
    if (payload) {
      const user = getUserById(payload.uid);
      if (user && user.role === payload.role) {
        req.user = user;
      }
    }
  }
  next();
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = extractBearer(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  const payload = verifyToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    return;
  }
  const user = getUserById(payload.uid);
  if (!user || user.role !== payload.role) {
    res.status(401).json({ error: 'Account not found or session invalid.' });
    return;
  }
  req.user = user;
  next();
}

export function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    if (req.user?.role !== 'ADMIN') {
      res.status(403).json({ error: 'Administrator permission required for this action.' });
      return;
    }
    next();
  });
}
