import crypto from 'node:crypto';
import { and, eq, isNull } from 'drizzle-orm';
import type { Database } from '../db/index.js';
import { refreshTokens, users } from '../db/schema.js';
import { env } from '../config/env.js';

export function hashRefreshToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function generateRawRefreshToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

export function getRefreshTtlSeconds(): number {
  return env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60;
}

export async function issueRefreshToken(
  db: Database,
  userId: string,
  familyId: string = crypto.randomUUID(),
): Promise<{ rawToken: string; tokenHash: string; familyId: string; expiresAt: Date }> {
  const rawToken = generateRawRefreshToken();
  const tokenHash = hashRefreshToken(rawToken);
  const expiresAt = new Date(Date.now() + getRefreshTtlSeconds() * 1000);

  await db.insert(refreshTokens).values({
    userId,
    tokenHash,
    familyId,
    expiresAt,
  });

  return { rawToken, tokenHash, familyId, expiresAt };
}

export interface RotationResult {
  user: typeof users.$inferSelect;
  rawToken: string;
  expiresAt: Date;
}

/**
 * Rotates a refresh token.
 * If an already-revoked token is replayed, revokes the entire token family
 * to contain potential token theft.
 */
export async function rotateRefreshToken(
  db: Database,
  rawToken: string,
): Promise<RotationResult | null> {
  const tokenHash = hashRefreshToken(rawToken);

  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(refreshTokens)
      .where(eq(refreshTokens.tokenHash, tokenHash))
      .limit(1);

    if (!existing) {
      return null;
    }

    // Reuse detection: a previously revoked token was presented again.
    if (existing.revokedAt !== null) {
      await tx
        .update(refreshTokens)
        .set({ revokedAt: new Date() })
        .where(and(eq(refreshTokens.familyId, existing.familyId), isNull(refreshTokens.revokedAt)));
      return null;
    }

    if (existing.expiresAt.getTime() <= Date.now()) {
      await tx
        .update(refreshTokens)
        .set({ revokedAt: new Date() })
        .where(eq(refreshTokens.id, existing.id));
      return null;
    }

    const [user] = await tx.select().from(users).where(eq(users.id, existing.userId)).limit(1);
    if (!user) {
      return null;
    }

    const nextRaw = generateRawRefreshToken();
    const nextHash = hashRefreshToken(nextRaw);
    const nextExpiresAt = new Date(Date.now() + getRefreshTtlSeconds() * 1000);

    await tx
      .update(refreshTokens)
      .set({ revokedAt: new Date(), replacedByTokenHash: nextHash })
      .where(eq(refreshTokens.id, existing.id));

    await tx.insert(refreshTokens).values({
      userId: user.id,
      tokenHash: nextHash,
      familyId: existing.familyId,
      expiresAt: nextExpiresAt,
    });

    return {
      user,
      rawToken: nextRaw,
      expiresAt: nextExpiresAt,
    };
  });
}

export async function revokeRefreshToken(db: Database, rawToken: string): Promise<void> {
  const tokenHash = hashRefreshToken(rawToken);
  const [existing] = await db
    .select()
    .from(refreshTokens)
    .where(eq(refreshTokens.tokenHash, tokenHash))
    .limit(1);

  if (!existing) return;

  await db
    .update(refreshTokens)
    .set({ revokedAt: new Date() })
    .where(and(eq(refreshTokens.familyId, existing.familyId), isNull(refreshTokens.revokedAt)));
}
