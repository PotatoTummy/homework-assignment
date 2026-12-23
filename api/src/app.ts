import { createYoga, type Plugin } from 'graphql-yoga';
import { schema } from './graphql/schema.js';
import type { GraphQLContext } from './graphql/context.js';
import type { Database } from './db/index.js';
import { verifyAccessToken, type AccessTokenPayload } from './auth/jwt.js';
import { parseCookies, REFRESH_COOKIE_NAME } from './auth/cookies.js';
import { env } from './config/env.js';
import { exportHomeworkResultsCsv } from './services/homework.service.js';
import { AppError } from './services/errors.js';

async function extractUser(request: Request): Promise<AccessTokenPayload | null> {
  const authHeader = request.headers.get('authorization');
  if (!authHeader) return null;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) return null;
  return verifyAccessToken(match[1].trim());
}

function corsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get('origin');
  const allowedOrigins = env.CORS_ORIGIN.split(',').map((o) => o.trim());
  const allowOrigin =
    origin && allowedOrigins.includes(origin) ? origin : allowedOrigins[0] ?? 'http://localhost:3000';

  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  };
}

export function createApp(db: Database) {
  const pendingCookies = new WeakMap<Request, string[]>();

  const cookiePlugin: Plugin = {
    onResponse({ request, response }) {
      const cookies = pendingCookies.get(request);
      if (cookies && cookies.length > 0) {
        for (const cookie of cookies) {
          response.headers.append('Set-Cookie', cookie);
        }
        pendingCookies.delete(request);
      }
    },
  };

  const yoga = createYoga<{ request: Request }, GraphQLContext>({
    schema,
    graphqlEndpoint: '/graphql',
    plugins: [cookiePlugin],
    cors: (request) => {
      const origin = request.headers.get('origin');
      const allowedOrigins = env.CORS_ORIGIN.split(',').map((o) => o.trim());
      return {
        origin: origin && allowedOrigins.includes(origin) ? origin : allowedOrigins[0],
        credentials: true,
        allowedHeaders: ['Content-Type', 'Authorization'],
        methods: ['POST', 'GET', 'OPTIONS'],
      };
    },
    maskedErrors: env.NODE_ENV === 'production',
    context: async ({ request }) => {
      const cookies = parseCookies(request.headers.get('cookie'));
      const user = await extractUser(request);

      const list: string[] = [];
      pendingCookies.set(request, list);

      return {
        db,
        user,
        refreshCookie: cookies[REFRESH_COOKIE_NAME],
        setResponseCookie: (cookieHeader: string) => {
          list.push(cookieHeader);
        },
      };
    },
  });

  async function handleRequest(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const headers = corsHeaders(request);

    if (request.method === 'OPTIONS' && url.pathname.startsWith('/api/')) {
      return new Response(null, { status: 204, headers });
    }

    if (url.pathname === '/health' && request.method === 'GET') {
      return new Response(JSON.stringify({ status: 'ok' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json', ...headers },
      });
    }

    // CSV export bonus endpoint: GET /api/homework/:id/results.csv
    const csvMatch = url.pathname.match(/^\/api\/homework\/([^/]+)\/results\.csv$/);
    if (csvMatch && request.method === 'GET') {
      const user = await extractUser(request);
      if (!user) {
        return new Response(JSON.stringify({ error: 'Authentication required' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json', ...headers },
        });
      }

      try {
        const { filename, csv } = await exportHomeworkResultsCsv(db, user, csvMatch[1]);
        return new Response(csv, {
          status: 200,
          headers: {
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition': `attachment; filename="${filename}"`,
            ...headers,
          },
        });
      } catch (err) {
        if (err instanceof AppError) {
          return new Response(JSON.stringify({ error: err.message, code: err.code }), {
            status: err.httpStatus,
            headers: { 'Content-Type': 'application/json', ...headers },
          });
        }
        console.error('CSV export error:', err);
        return new Response(JSON.stringify({ error: 'Internal server error' }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...headers },
        });
      }
    }

    return yoga.fetch(request);
  }

  return { handleRequest, yoga };
}
