import 'dotenv/config';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import http from 'node:http';
import path from 'path';
import { fileURLToPath } from 'url';
import aiRouter from './server/routes/ai.ts';
import examsRouter from './server/routes/exams.ts';
import mediaRouter from './server/routes/media.ts';
import mobileAuthRouter from './server/routes/mobileAuth.ts';
import { attachLiveLynxServer } from './server/services/liveLynx.ts';
import { attachLiveVivaServer } from './server/services/liveViva.ts';
import { getLatestOtaBundle } from './server/services/otaBundle.ts';
import { APP_VERSION } from './shared/appVersion.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
      crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      frameguard: false,
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
      xContentTypeOptions: true,
      xDnsPrefetchControl: { allow: false },
    })
  );

  const ALLOWED_NATIVE_ORIGINS = new Set([
    'https://localhost',
    'http://localhost',
    'capacitor://localhost',
  ]);

  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    const origin = req.headers.origin;
    if (origin && ALLOWED_NATIVE_ORIGINS.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
    }
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    next();
  });

  // Larger JSON body limit strictly for image/PDF/audio base64 AI routes
  app.use('/api/ai/solve-image', express.json({ limit: '10mb' }));
  app.use('/api/ai/tutor', express.json({ limit: '16mb' }));
  app.use('/api/ai/tutor/stream', express.json({ limit: '16mb' }));
  app.use('/api/ai/pdf-tutor', express.json({ limit: '14mb' }));
  app.use('/api/ai/transcribe', express.json({ limit: '10mb' }));
  app.use('/api/ai/lynx-voice-turn', express.json({ limit: '10mb' }));
  app.use('/api/ai/flashcards-from-pdf', express.json({ limit: '14mb' }));
  app.use(express.json({ limit: '1mb' }));

  const aiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many AI requests. Please wait a moment and try again.' },
  });

  const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 120,
    standardHeaders: true,
    legacyHeaders: false,
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'bongo-pathshala', timestamp: new Date().toISOString() });
  });

  const distPath = path.resolve(__dirname, 'dist');

  app.get('/api/ota/latest.zip', (_req: Request, res: Response) => {
    const bundle = getLatestOtaBundle(distPath);
    if (!bundle) {
      res.status(404).json({ error: 'OTA bundle is not built yet.' });
      return;
    }
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="dist-ota.zip"');
    res.setHeader('Content-Length', String(bundle.size));
    res.setHeader('X-Content-SHA256', bundle.sha256);
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.status(200).send(bundle.buffer);
  });

  app.get('/api/version', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const releaseBase =
      process.env.GITHUB_RELEASE_BASE_URL?.trim() ||
      'https://github.com/lynxskizo/bongo-pathshala/releases/latest/download';
    const publicAppUrl = (process.env.PUBLIC_APP_URL?.trim() || 'https://bongo-pathshala.ai.studio').replace(/\/+$/, '');
    const parsedVersionCode = Number(process.env.LATEST_APP_VERSION_CODE || 0);
    const parsedMinNativeCode = Number(process.env.MIN_NATIVE_VERSION_CODE || 101);
    const otaBundle = getLatestOtaBundle(distPath);
    const otaUrl =
      process.env.LATEST_OTA_URL?.trim() ||
      (otaBundle ? `${publicAppUrl}/api/ota/latest.zip` : `${releaseBase}/dist-ota.zip`);

    res.json({
      version: APP_VERSION,
      releasedAt: '2026-12-31',
      versionCode: Number.isFinite(parsedVersionCode) && parsedVersionCode > 0 ? parsedVersionCode : undefined,
      minNativeVersionCode:
        Number.isFinite(parsedMinNativeCode) && parsedMinNativeCode > 0 ? parsedMinNativeCode : 101,
      releaseMetaUrl: process.env.RELEASE_META_URL?.trim() || `${releaseBase}/version.json`,
      apiBaseUrl: publicAppUrl,
      apkUrl: process.env.LATEST_APK_URL?.trim() || `${releaseBase}/BongoPathshala.apk`,
      otaUrl,
      otaSha256: otaBundle?.sha256,
      otaSize: otaBundle?.size,
      titleBn: 'বঙ্গ পাঠশালা ২.৬ — আপডেট ও ফিক্সড',
      titleEn: 'Bongo Pathshala 2.6 — Update & Fixes',
      highlightsBn: [
        'অ্যান্ড্রয়েড অ্যাপ ও পিডব্লিউএ লেআউট নিখুঁত ও ওভারল্যাপ মুক্ত',
        'লিকুইড গ্লাস কার্ড ও রিয়েল ব্যাকগ্রাউন্ড ব্লার আরও উন্নত',
        'এআই টিউটর ও কুইজ মোড সম্পূর্ণ স্ক্রিন ও ফিক্সড কম্পোজার',
        'ইউটিউব ভিডিও হাব ফিড রিফ্রেশ ও রিয়েল-টাইম আপডেট চেক',
        'ভয়েস এআই ও স্টুডিও ক্যারেক্টার আরও উন্নত ও নিখুঁত',
      ],
      highlightsEn: [
        'Perfected Android app & PWA layout with zero overlapping',
        'Enhanced Liquid Glass real background blur across all cards',
        'AI Tutor & Quiz mode full screen with fixed bottom composer',
        'YouTube video hub feed refresh & real-time update check',
        'Upgraded Voice AI & Studio characters with seamless audio',
      ],
    });
  });

  app.use('/api/auth', mobileAuthRouter);
  app.use('/api/ai', aiLimiter, aiRouter);
  app.use('/api', apiLimiter, mediaRouter);
  app.use('/api', apiLimiter, examsRouter);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, ws: false, hmr: false },
      appType: 'spa',
    });

    // Vite 8's /@vite/client still calls transport.connect() unconditionally
    // in middleware mode even with ws/hmr disabled. Keep all real exports
    // (updateStyle, removeStyle, createHotContext, etc.) while disabling the
    // unattached HMR WebSocket connection attempt.
    app.get('/@vite/client', async (_req: Request, res: Response, next: NextFunction) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result?.code) {
          next();
          return;
        }
        const patched = result.code
          .replace(
            'transport.connect(createHMRHandler(handleMessage));',
            '/* HMR WebSocket transport disabled in middleware mode */'
          )
          .replace(
            'setupForwardConsoleHandler(transport, forwardConsole);',
            '/* Forward console disabled without HMR transport */'
          )
          .replace(
            'else throw new SendBeforeConnectError("send was called before connect");',
            'else return;'
          )
          .replace(
            'ws.send(JSON.stringify(data));',
            'if (ws && ws.readyState === ws.OPEN) ws.send(JSON.stringify(data));'
          );
        res.status(200).type('text/javascript').set('Cache-Control', 'no-cache').send(patched);
      } catch (err) {
        next(err);
      }
    });

    app.use(vite.middlewares);
  } else {
    app.use(
      express.static(distPath, {
        dotfiles: 'deny',
        maxAge: '1d',
        setHeaders: (res, filePath) => {
          const base = path.basename(filePath);
          if (base === 'index.html' || base === 'sw.js' || base === 'manifest.webmanifest') {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
          }
        },
      })
    );
    app.get('*', (_req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.use((err: Error & { status?: number; type?: string }, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof SyntaxError && (err.status === 400 || err.type === 'entity.parse.failed')) {
      res.status(400).json({ error: 'Invalid JSON request body.' });
      return;
    }
    console.error('Server error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  });

  const httpServer = http.createServer(app);
  attachLiveLynxServer(httpServer);
  attachLiveVivaServer(httpServer);

  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`Bongo Pathshala server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
