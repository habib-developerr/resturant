import { eq, sql } from 'drizzle-orm';
import type { NextFunction, Request, Response } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { db } from '../db/index.ts';
import { staffInvites, users, type StaffPermissions } from '../db/schema.ts';
import { adminAuth } from '../lib/firebase-admin.ts';

export const FULL_PERMISSIONS: StaffPermissions = {
  orders: true,
  menu: true,
  promotions: true,
  reservations: true,
  delivery: true,
  content: true,
  customers: true,
  reviews: true,
  reports: true,
  settings: true,
};

export const EMPTY_PERMISSIONS: StaffPermissions = {
  orders: false,
  menu: false,
  promotions: false,
  reservations: false,
  delivery: false,
  content: false,
  customers: false,
  reviews: false,
  reports: false,
  settings: false,
};

export type AppUserRecord = typeof users.$inferSelect;

export interface AuthRequest extends Request {
  decodedToken?: DecodedIdToken;
  appUser?: AppUserRecord;
}

const INITIAL_OWNER_EMAIL = 'habib.373916@gmail.com';

export async function syncAppUser(decoded: DecodedIdToken): Promise<AppUserRecord> {
  const email = (decoded.email ?? '').trim().toLowerCase();
  const uid = decoded.uid;
  const displayName = decoded.name ?? '';
  const photoUrl = decoded.picture ?? '';

  try {
    const existing = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    if (existing.length > 0) {
      const current = existing[0];
      // Promote configured initial owner email if somehow not owner yet
      let role = current.role;
      let permissions = current.permissions;
      if (email === INITIAL_OWNER_EMAIL && role !== 'owner') {
        role = 'owner';
        permissions = FULL_PERMISSIONS;
      }
      const updated = await db
        .update(users)
        .set({
          email: email || current.email,
          displayName: displayName || current.displayName,
          photoUrl: photoUrl || current.photoUrl,
          role,
          permissions,
          updatedAt: new Date(),
        })
        .where(eq(users.id, current.id))
        .returning();
      return updated[0];
    }

    // Check if an account with the same email already exists
    const byEmail = email
      ? await db.select().from(users).where(eq(users.email, email)).limit(1)
      : [];
    if (byEmail.length > 0) {
      const updated = await db
        .update(users)
        .set({
          uid,
          displayName: displayName || byEmail[0].displayName,
          photoUrl: photoUrl || byEmail[0].photoUrl,
          updatedAt: new Date(),
        })
        .where(eq(users.id, byEmail[0].id))
        .returning();
      return updated[0];
    }

    // Check invite list
    let role: 'owner' | 'staff' | 'customer' = 'customer';
    let permissions: StaffPermissions = EMPTY_PERMISSIONS;

    if (email === INITIAL_OWNER_EMAIL) {
      role = 'owner';
      permissions = FULL_PERMISSIONS;
    } else if (email) {
      const invites = await db
        .select()
        .from(staffInvites)
        .where(eq(staffInvites.email, email))
        .limit(1);
      if (invites.length > 0) {
        role = invites[0].role === 'owner' ? 'owner' : 'staff';
        permissions = role === 'owner' ? FULL_PERMISSIONS : invites[0].permissions;
      } else {
        // Check if zero owners exist yet
        const ownerCountRes = await db
          .select({ count: sql<number>`count(*)::int` })
          .from(users)
          .where(eq(users.role, 'owner'));
        if ((ownerCountRes[0]?.count ?? 0) === 0) {
          role = 'owner';
          permissions = FULL_PERMISSIONS;
        }
      }
    }

    const inserted = await db
      .insert(users)
      .values({
        uid,
        email: email || `${uid}@firebase.local`,
        displayName,
        photoUrl,
        role,
        permissions,
        isActive: true,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: email || `${uid}@firebase.local`,
          displayName,
          photoUrl,
          updatedAt: new Date(),
        },
      })
      .returning();

    return inserted[0];
  } catch (error) {
    console.error('Database user sync failed:', error);
    throw new Error('Failed to synchronize user account.', { cause: error });
  }
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized: Missing authentication token' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Unauthorized: Empty authentication token' });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.decodedToken = decoded;
    req.appUser = await syncAppUser(decoded);
    if (!req.appUser.isActive) {
      res.status(403).json({ error: 'Account has been deactivated by the owner.' });
      return;
    }
    next();
  } catch (error) {
    console.error('Auth middleware error:', error);
    res.status(401).json({ error: 'Unauthorized: Invalid or expired token' });
  }
};

export const requireAdmin = (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): void => {
  const user = req.appUser;
  if (!user || (user.role !== 'owner' && user.role !== 'staff')) {
    res.status(403).json({ error: 'Forbidden: Admin or staff access required.' });
    return;
  }
  next();
};

export const requireOwner = (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): void => {
  const user = req.appUser;
  if (!user || user.role !== 'owner') {
    res.status(403).json({ error: 'Forbidden: Owner privileges required.' });
    return;
  }
  next();
};

export const requirePermission = (permission: keyof StaffPermissions) => {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    const user = req.appUser;
    if (!user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    if (user.role === 'owner') {
      next();
      return;
    }
    if (user.role === 'staff' && user.permissions?.[permission]) {
      next();
      return;
    }
    res.status(403).json({ error: `Forbidden: Missing '${permission}' permission.` });
  };
};
