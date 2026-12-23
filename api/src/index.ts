import { createServer } from 'node:http';
import { createApp } from './app.js';
import { db } from './db/index.js';
import { env } from './config/env.js';

const { handleRequest } = createApp(db);

const server = createServer(async (req, res) => {
  try {
    const protocol = 'http';
    const host = req.headers.host ?? `localhost:${env.API_PORT}`;
    const url = new URL(req.url ?? '/', `${protocol}://${host}`);

    const headers = new Headers();
    for (const [key, value] of Object.entries(req.headers)) {
      if (value === undefined) continue;
      if (Array.isArray(value)) {
        for (const v of value) headers.append(key, v);
      } else {
        headers.set(key, value);
      }
    }

    const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
    const bodyChunks: Buffer[] = [];
    if (hasBody) {
      for await (const chunk of req) {
        bodyChunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      }
    }

    const request = new Request(url.toString(), {
      method: req.method,
      headers,
      body: hasBody ? Buffer.concat(bodyChunks) : undefined,
    });

    const response = await handleRequest(request);

    res.statusCode = response.status;
    response.headers.forEach((value, key) => {
      if (key.toLowerCase() === 'set-cookie') return;
      res.setHeader(key, value);
    });

    const setCookies = response.headers.getSetCookie();
    if (setCookies.length > 0) {
      res.setHeader('Set-Cookie', setCookies);
    }

    const arrayBuffer = await response.arrayBuffer();
    res.end(Buffer.from(arrayBuffer));
  } catch (err) {
    console.error('Unhandled HTTP error:', err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: 'Internal server error' }));
    }
  }
});

server.listen(env.API_PORT, () => {
  console.log(`Eduzo GraphQL API listening on http://localhost:${env.API_PORT}/graphql`);
});
