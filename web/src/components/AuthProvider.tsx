'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { GraphQLRequestError, graphqlRequest } from '@/lib/graphql';
import type { AuthPayload, User } from '@/lib/types';

interface AuthContextValue {
  user: User | null;
  accessToken: string | null;
  initializing: boolean;
  login: (email: string, password: string) => Promise<User>;
  logout: () => Promise<void>;
  /** Executes an authenticated GraphQL request, silently rotating the token once on expiry. */
  gql: <T>(query: string, variables?: Record<string, unknown>) => Promise<T>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const REFRESH_MUTATION = `
  mutation RefreshToken {
    refreshToken {
      accessToken
      expiresIn
      user {
        id
        email
        name
        role
        instituteId
        instituteName
        classId
      }
    }
  }
`;

const LOGIN_MUTATION = `
  mutation Login($email: String!, $password: String!) {
    login(email: $email, password: $password) {
      accessToken
      expiresIn
      user {
        id
        email
        name
        role
        instituteId
        instituteName
        classId
      }
    }
  }
`;

const LOGOUT_MUTATION = `
  mutation Logout {
    logout
  }
`;

const SESSION_HINT_KEY = 'eduzo_session_hint';

function hasSessionHint(): boolean {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(SESSION_HINT_KEY) === '1';
  } catch {
    return false;
  }
}

function setSessionHint(active: boolean): void {
  try {
    if (typeof window === 'undefined') return;
    if (active) {
      window.localStorage.setItem(SESSION_HINT_KEY, '1');
    } else {
      window.localStorage.removeItem(SESSION_HINT_KEY);
    }
  } catch {
    // Ignore storage access errors (e.g. private browsing restrictions).
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [initializing, setInitializing] = useState(true);

  const tokenRef = useRef<string | null>(null);
  const refreshPromiseRef = useRef<Promise<string | null> | null>(null);

  const setSession = useCallback((payload: AuthPayload | null) => {
    tokenRef.current = payload?.accessToken ?? null;
    setAccessToken(payload?.accessToken ?? null);
    setUser(payload?.user ?? null);
    setSessionHint(payload !== null);
  }, []);

  const refresh = useCallback(async (): Promise<string | null> => {
    if (refreshPromiseRef.current) {
      return refreshPromiseRef.current;
    }

    const promise = (async () => {
      try {
        const data = await graphqlRequest<{ refreshToken: AuthPayload }>(REFRESH_MUTATION);
        setSession(data.refreshToken);
        return data.refreshToken.accessToken;
      } catch {
        setSession(null);
        return null;
      } finally {
        refreshPromiseRef.current = null;
      }
    })();

    refreshPromiseRef.current = promise;
    return promise;
  }, [setSession]);

  // Attempt silent session restore on mount only if a previous session exists.
  // This avoids a noisy 401 network error on unauthenticated visits to /login.
  useEffect(() => {
    let active = true;
    (async () => {
      if (hasSessionHint()) {
        await refresh();
      }
      if (active) setInitializing(false);
    })();
    return () => {
      active = false;
    };
  }, [refresh]);

  const login = useCallback(
    async (email: string, password: string): Promise<User> => {
      const data = await graphqlRequest<{ login: AuthPayload }>(LOGIN_MUTATION, {
        email,
        password,
      });
      setSession(data.login);
      return data.login.user;
    },
    [setSession],
  );

  const logout = useCallback(async () => {
    try {
      await graphqlRequest<{ logout: boolean }>(LOGOUT_MUTATION, undefined, tokenRef.current);
    } catch {
      // Clear local session even if the server request fails.
    } finally {
      setSession(null);
    }
  }, [setSession]);

  const gql = useCallback(
    async <T,>(query: string, variables?: Record<string, unknown>): Promise<T> => {
      try {
        return await graphqlRequest<T>(query, variables, tokenRef.current);
      } catch (err) {
        if (err instanceof GraphQLRequestError && err.code === 'UNAUTHENTICATED') {
          const nextToken = await refresh();
          if (nextToken) {
            return graphqlRequest<T>(query, variables, nextToken);
          }
        }
        throw err;
      }
    },
    [refresh],
  );

  const value = useMemo(
    () => ({ user, accessToken, initializing, login, logout, gql }),
    [user, accessToken, initializing, login, logout, gql],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
