import type { NextFunction, Request, Response } from 'express';
import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { distributorProfiles, farmerProfiles, users } from '../db/schema.ts';
import { adminAuth } from '../lib/firebase-admin.ts';

export type AppUser = typeof users.$inferSelect;

export interface AuthRequest extends Request {
  firebaseUid?: string;
  firebaseEmail?: string;
  firebaseName?: string;
  appUser?: AppUser;
}

function getAdminEmails(): Set<string> {
  const raw = process.env['ADMIN_EMAILS'] ?? '';
  return new Set(
    raw
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );
}

export async function syncFirebaseUser(
  uid: string,
  email: string,
  displayName?: string,
  requestedRole?: 'farmer' | 'distributor',
): Promise<AppUser> {
  const normalizedEmail = (email || '').trim().toLowerCase();
  const isAdminEmail = normalizedEmail !== '' && getAdminEmails().has(normalizedEmail);

  const existing = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
  if (existing[0]) {
    const updates: Partial<typeof users.$inferInsert> = {
      email: normalizedEmail || existing[0].email,
      updatedAt: new Date(),
    };
    if (isAdminEmail && existing[0].role !== 'admin') {
      updates.role = 'admin';
      updates.isVerified = true;
    }
    if (!existing[0].fullName && displayName) {
      updates.fullName = displayName;
    }
    const [updated] = await db
      .update(users)
      .set(updates)
      .where(eq(users.id, existing[0].id))
      .returning();
    return updated;
  }

  const initialRole = isAdminEmail
    ? 'admin'
    : requestedRole === 'distributor'
      ? 'distributor'
      : 'farmer';

  const [created] = await db
    .insert(users)
    .values({
      uid,
      email: normalizedEmail,
      fullName: (displayName || normalizedEmail.split('@')[0] || 'AgriConnect User').slice(0, 120),
      role: initialRole,
      isVerified: isAdminEmail,
    })
    .onConflictDoUpdate({
      target: users.uid,
      set: {
        email: normalizedEmail,
        updatedAt: new Date(),
      },
    })
    .returning();

  if (created.role === 'farmer') {
    await db
      .insert(farmerProfiles)
      .values({ userId: created.id, state: 'Telangana', district: '' })
      .onConflictDoNothing();
  } else if (created.role === 'distributor') {
    await db
      .insert(distributorProfiles)
      .values({ userId: created.id, state: 'Telangana', district: '', businessName: '' })
      .onConflictDoNothing();
  }

  return created;
}

export async function requireAuth(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Authentication token is missing.' });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.firebaseUid = decoded.uid;
    req.firebaseEmail = decoded.email ?? '';
    req.firebaseName = typeof decoded.name === 'string' ? decoded.name : '';

    const appUser = await syncFirebaseUser(req.firebaseUid, req.firebaseEmail, req.firebaseName);
    if (appUser.isSuspended) {
      res.status(403).json({ error: 'This account has been suspended. Contact support.' });
      return;
    }
    req.appUser = appUser;
    next();
  } catch (error) {
    console.error('Token verification failed:', error);
    res.status(401).json({ error: 'Invalid or expired session. Please sign in again.' });
  }
}

export async function optionalAuth(
  req: AuthRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    next();
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    next();
    return;
  }
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.firebaseUid = decoded.uid;
    req.firebaseEmail = decoded.email ?? '';
    req.firebaseName = typeof decoded.name === 'string' ? decoded.name : '';
    const existing = await db.select().from(users).where(eq(users.uid, decoded.uid)).limit(1);
    if (existing[0] && !existing[0].isSuspended) {
      req.appUser = existing[0];
    }
  } catch {
    // Public endpoints gracefully continue without authentication
  }
  next();
}

export function requireRole(...allowedRoles: Array<'farmer' | 'distributor' | 'admin'>) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.appUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!allowedRoles.includes(req.appUser.role as 'farmer' | 'distributor' | 'admin')) {
      res.status(403).json({ error: 'You do not have permission to perform this action.' });
      return;
    }
    next();
  };
}
