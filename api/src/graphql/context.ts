import type { Database } from '../db/index.js';
import type { AccessTokenPayload } from '../auth/jwt.js';

export interface GraphQLContext {
  db: Database;
  user: AccessTokenPayload | null;
  refreshCookie: string | undefined;
  setResponseCookie: (cookieHeader: string) => void;
}
