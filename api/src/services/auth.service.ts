import { eq } from 'drizzle-orm';
import type { Database } from '../db/index.js';
import { institutes, users, type UserRole } from '../db/schema.js';
import { verifyPassword } from '../auth/password.js';
import { signAccessToken } from '../auth/jwt.js';
import {
  getRefreshTtlSeconds,
  issueRefreshToken,
  revokeRefreshToken,
  rotateRefreshToken,
} from '../auth/refresh.js';
import { env } from '../config/env.js';
import { badInput, unauthorized } from './errors.js';

export interface SafeUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  instituteId: string;
  instituteName: string;
  classId: string | null;
}

export async function getSafeUserById(db: Database, userId: string): Promise<SafeUser | null> {
  const rows = await db
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      role: users.role,
      instituteId: users.instituteId,
      instituteName: institutes.name,
      classId: users.classId,
    })
    .from(users)
    .innerJoin(institutes, eq(users.instituteId, institutes.id))
    .where(eq(users.id, userId))
    .limit(1);

  return rows[0] ?? null;
}

export interface AuthSessionResult {
  accessToken: string;
  expiresIn: number;
  user: SafeUser;
  refreshToken: string;
  refreshMaxAgeSeconds: number;
}

export async function loginUser(
  db: Database,
  email: string,
  password: string,
): Promise<AuthSessionResult> {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail || !password) {
    throw badInput('Email and password are required');
  }

  const rows = await db
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      role: users.role,
      passwordHash: users.passwordHash,
      instituteId: users.instituteId,
      instituteName: institutes.name,
      classId: users.classId,
    })
    .from(users)
    .innerJoin(institutes, eq(users.instituteId, institutes.id))
    .where(eq(users.email, normalizedEmail))
    .limit(1);

  const row = rows[0];
  if (!row) {
    throw unauthorized('Invalid email or password');
  }

  const valid = await verifyPassword(password, row.passwordHash);
  if (!valid) {
    throw unauthorized('Invalid email or password');
  }

  const accessToken = await signAccessToken({
    sub: row.id,
    role: row.role,
    instituteId: row.instituteId,
    classId: row.classId,
    email: row.email,
    name: row.name,
  });

  const refresh = await issueRefreshToken(db, row.id);

  return {
    accessToken,
    expiresIn: env.JWT_ACCESS_TTL_SECONDS,
    user: {
      id: row.id,
      email: row.email,
      name: row.name,
      role: row.role,
      instituteId: row.instituteId,
      instituteName: row.instituteName,
      classId: row.classId,
    },
    refreshToken: refresh.rawToken,
    refreshMaxAgeSeconds: getRefreshTtlSeconds(),
  };
}

export async function refreshSession(
  db: Database,
  rawRefreshToken: string | undefined,
): Promise<AuthSessionResult> {
  if (!rawRefreshToken) {
    throw unauthorized('Missing refresh token');
  }

  const rotated = await rotateRefreshToken(db, rawRefreshToken);
  if (!rotated) {
    throw unauthorized('Invalid or expired refresh token');
  }

  const safeUser = await getSafeUserById(db, rotated.user.id);
  if (!safeUser) {
    throw unauthorized('User not found');
  }

  const accessToken = await signAccessToken({
    sub: safeUser.id,
    role: safeUser.role,
    instituteId: safeUser.instituteId,
    classId: safeUser.classId,
    email: safeUser.email,
    name: safeUser.name,
  });

  return {
    accessToken,
    expiresIn: env.JWT_ACCESS_TTL_SECONDS,
    user: safeUser,
    refreshToken: rotated.rawToken,
    refreshMaxAgeSeconds: getRefreshTtlSeconds(),
  };
}

export async function logoutSession(
  db: Database,
  rawRefreshToken: string | undefined,
): Promise<void> {
  if (!rawRefreshToken) return;
  await revokeRefreshToken(db, rawRefreshToken);
}
