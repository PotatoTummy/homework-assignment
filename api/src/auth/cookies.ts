import { env } from '../config/env.js';

export const REFRESH_COOKIE_NAME = 'eduzo_refresh';

export function parseCookies(cookieHeader: string | null): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;

  for (const part of cookieHeader.split(';')) {
    const eqIndex = part.indexOf('=');
    if (eqIndex === -1) continue;
    const key = part.slice(0, eqIndex).trim();
    const val = part.slice(eqIndex + 1).trim();
    if (key) {
      result[key] = decodeURIComponent(val);
    }
  }
  return result;
}

export function buildRefreshCookieHeader(token: string, maxAgeSeconds: number): string {
  const attrs = [
    `${REFRESH_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (env.COOKIE_SECURE) {
    attrs.push('Secure');
  }
  return attrs.join('; ');
}

export function buildClearRefreshCookieHeader(): string {
  const attrs = [
    `${REFRESH_COOKIE_NAME}=`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/',
    'Max-Age=0',
  ];
  if (env.COOKIE_SECURE) {
    attrs.push('Secure');
  }
  return attrs.join('; ');
}
