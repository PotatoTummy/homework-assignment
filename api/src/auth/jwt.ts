import { SignJWT, jwtVerify } from 'jose';
import { env } from '../config/env.js';
import type { UserRole } from '../db/schema.js';

export interface AccessTokenPayload {
  sub: string;
  role: UserRole;
  instituteId: string;
  classId: string | null;
  email: string;
  name: string;
}

const secretKey = new TextEncoder().encode(env.JWT_ACCESS_SECRET);

export async function signAccessToken(payload: AccessTokenPayload): Promise<string> {
  return new SignJWT({
    role: payload.role,
    instituteId: payload.instituteId,
    classId: payload.classId,
    email: payload.email,
    name: payload.name,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime(`${env.JWT_ACCESS_TTL_SECONDS}s`)
    .sign(secretKey);
}

export async function verifyAccessToken(token: string): Promise<AccessTokenPayload | null> {
  try {
    const { payload } = await jwtVerify(token, secretKey, {
      algorithms: ['HS256'],
    });
    if (
      typeof payload.sub !== 'string' ||
      typeof payload.role !== 'string' ||
      typeof payload.instituteId !== 'string' ||
      typeof payload.email !== 'string' ||
      typeof payload.name !== 'string'
    ) {
      return null;
    }

    return {
      sub: payload.sub,
      role: payload.role as UserRole,
      instituteId: payload.instituteId,
      classId: typeof payload.classId === 'string' ? payload.classId : null,
      email: payload.email,
      name: payload.name,
    };
  } catch {
    return null;
  }
}
