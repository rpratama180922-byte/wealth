import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { adminAuth } from '../lib/firebase-admin.ts';
import { getOrCreateUser } from '../db/users.ts';
import { ensureUserWorkspaceSeeded } from '../services/marketData/syncService.ts';

export interface AuthRequest extends Request {
  firebaseUser?: DecodedIdToken;
  dbUser?: {
    id: string;
    uid: string;
    email: string;
    displayName: string | null;
    role: string;
  };
}

export const requireAuth = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      error: 'UNAUTHORIZED',
      message: 'Autentikasi diperlukan. Silakan masuk dengan akun Google Anda.',
    });
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return res.status(401).json({ error: 'UNAUTHORIZED', message: 'Token autentikasi kosong.' });
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const email = decoded.email || '';

    const authorizedEmail = process.env.AUTHORIZED_USER_EMAIL?.trim().toLowerCase();
    if (authorizedEmail && email.toLowerCase() !== authorizedEmail) {
      return res.status(403).json({
        error: 'FORBIDDEN',
        message: 'Akses ditolak: terminal ini dibatasi untuk satu pengguna pribadi yang terotorisasi.',
      });
    }

    const dbUser = await getOrCreateUser(decoded.uid, email, decoded.name);
    await ensureUserWorkspaceSeeded(dbUser.id);

    req.firebaseUser = decoded;
    req.dbUser = dbUser;
    return next();
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    return res.status(401).json({
      error: 'INVALID_TOKEN',
      message: 'Sesi autentikasi tidak valid atau telah kedaluwarsa.',
    });
  }
};

export const optionalAuth = async (req: AuthRequest, _res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next();
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) return next();

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const email = decoded.email || '';
    const authorizedEmail = process.env.AUTHORIZED_USER_EMAIL?.trim().toLowerCase();
    if (!authorizedEmail || email.toLowerCase() === authorizedEmail) {
      const dbUser = await getOrCreateUser(decoded.uid, email, decoded.name);
      await ensureUserWorkspaceSeeded(dbUser.id);
      req.firebaseUser = decoded;
      req.dbUser = dbUser;
    }
  } catch {
    // Ignore optional auth errors
  }
  return next();
};

const buckets = new Map<string, { count: number; resetAt: number }>();

export function rateLimit(maxRequests = 120, windowMs = 60_000) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.ip || 'local'}:${req.path.split('/')[2] || 'api'}`;
    const now = Date.now();
    const entry = buckets.get(key);
    if (!entry || entry.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    entry.count++;
    if (entry.count > maxRequests) {
      return res.status(429).json({
        error: 'RATE_LIMITED',
        message: 'Terlalu banyak permintaan dalam waktu singkat. Coba lagi beberapa saat.',
      });
    }
    return next();
  };
}
