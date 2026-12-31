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

  app.get('/api/version', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const releaseBase =
      process.env.GITHUB_RELEASE_BASE_URL?.trim() ||
      'https://github.com/lynxskizo/bongo-pathshala/releases/latest/download';
    const parsedVersionCode = Number(process.env.LATEST_APP_VERSION_CODE || 0);
    const parsedMinNativeCode = Number(process.env.MIN_NATIVE_VERSION_CODE || 101);
    res.json({
      version: APP_VERSION,
      releasedAt: '2026-12-28',
      versionCode: Number.isFinite(parsedVersionCode) && parsedVersionCode > 0 ? parsedVersionCode : undefined,
      minNativeVersionCode:
        Number.isFinite(parsedMinNativeCode) && parsedMinNativeCode > 0 ? parsedMinNativeCode : 101,
      releaseMetaUrl: process.env.RELEASE_META_URL?.trim() || `${releaseBase}/version.json`,
      apiBaseUrl: process.env.PUBLIC_APP_URL?.trim() || 'https://bongo-pathshala.ai.studio',
      apkUrl: process.env.LATEST_APK_URL?.trim() || `${releaseBase}/BongoPathshala.apk`,
      otaUrl: process.env.LATEST_OTA_URL?.trim() || `${releaseBase}/dist-ota.zip`,
      titleBn: 'বঙ্গ পাঠশালা ২.৫ — বড় আপডেট',
      titleEn: 'Bongo Pathshala 2.5 — Major Update',
      highlightsBn: [
        'ভাসমান ভয়েস এআই LynX — যেকোনো ভাষায় কথা বলে পুরো অ্যাপ কন্ট্রোল করুন',
        'সিলেবাস থেকে এক ক্লিকে ৫০টি ফ্ল্যাশকার্ড এবং বড় PDF থেকে ফ্ল্যাশকার্ড তৈরি',
        'ভিডিও প্লেয়ারে ল্যান্ডস্কেপ ফুলস্ক্রিন, স্পিড কন্ট্রোল ও এআই সার্চ',
        'দৈনিক ও সাপ্তাহিক রুটিন এবং পারমিশন-ভিত্তিক রিয়েলিস্টিক অ্যালার্ম',
        'রিয়েলিস্টিক ভয়েস, গণিত সমীকরণ পাঠ এবং বাংলাদেশি টেস্ট পেপার আর্কাইভ',
      ],
      highlightsEn: [
        'Floating LynX AI voice assistant — multilingual conversation & full app control',
        'Instant 50 flashcards from syllabus chapters & large PDF uploads',
        'Landscape fullscreen video player with speed controls & AI search assist',
        'Daily & Weekly routines with permission-gated alarm setup',
        'Realistic human voices, math-aware speech & verified BD test paper archives',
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
    const distPath = path.resolve(__dirname, 'dist');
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
