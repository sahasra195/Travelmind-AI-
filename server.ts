import express, { type NextFunction, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import path from 'path';
import { fileURLToPath } from 'url';
import * as dotenv from 'dotenv';
import destinationsRouter from './src/routes/destinations.ts';
import tripsRouter from './src/routes/trips.ts';
import savedPlacesRouter from './src/routes/savedPlaces.ts';
import assistantRouter from './src/routes/assistant.ts';
import profileRouter from './src/routes/profile.ts';
import weatherRouter from './src/routes/weather.ts';
import currencyRouter from './src/routes/currency.ts';
import authRouter from './src/routes/auth.ts';
import placesRouter from './src/routes/places.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function isValidHostHeader(host: string): boolean {
  return /^[a-z0-9.-]{1,253}(:\d{1,5})?$/i.test(host);
}

function isOriginAllowed(origin: string | undefined, req: Request): boolean {
  if (!origin) return true; // Non-browser or same-origin requests without Origin header

  try {
    const originUrl = new URL(origin);
    const rawForwardedHost = (req.get('x-forwarded-host') || '').split(',')[0].trim();
    const forwardedHost = isValidHostHeader(rawForwardedHost) ? rawForwardedHost : '';
    const requestHost = forwardedHost || req.get('host') || '';
    if (requestHost && originUrl.host === requestHost) {
      return true;
    }

    const appUrl = process.env.APP_URL;
    if (appUrl) {
      try {
        if (new URL(appUrl).origin === originUrl.origin) {
          return true;
        }
      } catch {
        // Ignore malformed APP_URL
      }
    }

    if (
      process.env.NODE_ENV !== 'production' &&
      (originUrl.hostname === 'localhost' || originUrl.hostname === '127.0.0.1')
    ) {
      return true;
    }
  } catch {
    return false;
  }

  return false;
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Security headers (iFrame-compatible and Google Sign-In popup-compatible)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    res.setHeader('X-DNS-Prefetch-Control', 'off');
    if (process.env.NODE_ENV === 'production') {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  });

  // Explicit CORS enforcement for API routes (never wildcard '*' on authenticated endpoints)
  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    const origin = req.get('origin');
    if (origin) {
      if (!isOriginAllowed(origin, req)) {
        return res.status(403).json({ error: 'Cross-origin request denied.' });
      }
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      res.setHeader('Access-Control-Max-Age', '600');
    }

    if (req.method === 'OPTIONS') {
      return res.status(204).end();
    }
    next();
  });

  app.use(express.json({ limit: '5mb' }));

  const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 120,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests. Please slow down and try again shortly.' },
  });

  const aiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'AI generation rate limit reached. Please wait a minute.' },
  });

  app.use('/api', apiLimiter);
  app.use('/api/trips/generate', aiLimiter);
  app.use('/api/assistant/chat', aiLimiter);

  app.use('/api/destinations', destinationsRouter);
  app.use('/api/trips', tripsRouter);
  app.use('/api/saved-places', savedPlacesRouter);
  app.use('/api/assistant', assistantRouter);
  app.use('/api/profile', profileRouter);
  app.use('/api/weather', weatherRouter);
  app.use('/api/currency', currencyRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/places', placesRouter);

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'TravelMind AI' });
  });

  // Unmatched API routes return structured JSON 404 rather than HTML SPA fallback
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  // Centralized error handler (malformed JSON & unexpected failures without leaking stack traces)
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (
      err instanceof SyntaxError &&
      typeof (err as { status?: number }).status === 'number' &&
      (err as { status?: number }).status === 400
    ) {
      return res.status(400).json({ error: 'Malformed JSON request body.' });
    }
    console.error('Unhandled server error:', err);
    return res.status(500).json({ error: 'An unexpected server error occurred.' });
  });

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TravelMind AI server listening on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start TravelMind AI server:', err);
  process.exit(1);
});
