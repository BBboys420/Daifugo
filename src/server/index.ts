import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { createApp } from './app.js';
import { log } from './log.js';

const port = Number(process.env.PORT ?? 3000);
const host = process.env.HOST ?? '127.0.0.1';
const origin = process.env.PUBLIC_ORIGIN;
const trustLoopbackProxy = process.env.TRUST_LOOPBACK_PROXY === '1';
if (origin) {
  const url = new URL(origin);
  if (url.protocol !== 'https:' || url.origin !== origin) throw new Error('PUBLIC_ORIGIN must be an exact HTTPS origin.');
}
if (process.env.NODE_ENV === 'production' && !origin) throw new Error('PUBLIC_ORIGIN is required in production.');
if (trustLoopbackProxy && host !== '127.0.0.1' && host !== '::1') throw new Error('The trusted proxy requires a loopback bind.');

const app = express();
app.disable('x-powered-by');
const http = createServer(app);
const dist = fileURLToPath(new URL('../web/', import.meta.url));
const { router } = createApp(http, { origin, secure: Boolean(origin), trustLoopbackProxy });
app.use((_request, response, next) => {
  const socketOrigin = origin?.replace(/^https:/, 'wss:') ?? '';
  response.set({
    'Content-Security-Policy': `default-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' ${socketOrigin}; form-action 'self'; worker-src 'self'; manifest-src 'self'`,
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    ...(origin ? { 'Strict-Transport-Security': 'max-age=31536000' } : {}),
  });
  next();
});
app.use(router);
app.use(express.static(dist, { index: false }));
app.get(['/', '/guide', '/room/:code'], (_request, response) => {
  response.sendFile('index.html', { root: dist, headers: { 'Cache-Control': 'no-cache' } });
});
http.listen(port, host, () => log('info', 'server.listen', { host, port }));
