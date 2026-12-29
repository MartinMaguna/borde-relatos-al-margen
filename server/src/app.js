import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import { env } from './config/env.js';
import healthRouter from './routes/health.js';
import { createAuthRouter } from './routes/auth.js';
import postsRouter from './routes/posts.js';
import adminPostsRouter from './routes/adminPosts.js';
import { adminPagesRouter, publicPagesRouter } from './routes/pages.js';
import { adminImagesRouter, publicImagesRouter } from './routes/images.js';
import previewRouter from './routes/preview.js';
import { adminInteractionsRouter, createPublicInteractionsRouter } from './routes/interactions.js';
import { adminSupportersRouter, publicSupportersRouter } from './routes/supporters.js';
import { adminMessagesRouter, createContactRouter } from './routes/contact.js';
import { adminSettingsRouter, publicSettingsRouter } from './routes/settings.js';
import { adminVersesRouter, createVersesRouter } from './routes/verses.js';
import { adminVideosRouter, createVideosRouter } from './routes/videos.js';
import { adminLsuVideosRouter, lsuVideosRouter } from './routes/lsuVideos.js';
import { lecturaDePostRouter, lecturasRouter } from './routes/lecturas.js';
import { borrarCacheAlGuardar, cachePublica } from './middleware/cachePublica.js';
import { requireAuth, requireRole } from './middleware/auth.js';
import { notFound, errorHandler } from './middleware/errors.js';

/**
 * Crea la app de Express sin levantar el servidor, para poder testearla
 * con supertest. Cada llamada crea su propio rate limiter (tests aislados).
 */
export function createApp() {
  const app = express();

  // En producción la API está detrás del borde de Vercel, que pone la IP de quien
  // navega en X-Forwarded-For: hay que indicarlo para que req.ip sea esa IP
  // (límites de intentos) y las cookies Secure funcionen.
  app.set('trust proxy', env.TRUST_PROXY);

  app.use(helmet());
  // En producción las peticiones llegan same-origin vía rewrite de Vercel;
  // CORS queda para el desarrollo local cuando no se usa el proxy de Vite.
  app.use(cors({ origin: env.CLIENT_ORIGIN, credentials: true }));
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  if (env.NODE_ENV !== 'test') app.use(morgan(env.isProduction ? 'combined' : 'dev'));

  // Las respuestas de la API no se cachean en el navegador ni en proxies intermedios.
  // Las lecturas públicas sí se guardan en la red de Vercel (ver middleware/cachePublica.js).
  app.use('/api', (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  // Públicas
  app.use('/api/health', healthRouter);
  app.use('/api/auth', createAuthRouter());
  app.use('/api/posts', cachePublica, postsRouter);
  app.use('/api/posts', cachePublica, lecturaDePostRouter);
  app.use('/api/posts', createPublicInteractionsRouter());
  app.use('/api/pages', cachePublica, publicPagesRouter);
  app.use('/api/images', publicImagesRouter);
  app.use('/api/supporters', cachePublica, publicSupportersRouter);
  app.use('/api/settings', cachePublica, publicSettingsRouter);
  app.use('/api/contact', createContactRouter());
  app.use('/api/verses', createVersesRouter());
  app.use('/api/videos', createVideosRouter());
  app.use('/api/lsu-videos', lsuVideosRouter);
  app.use('/api/lecturas', lecturasRouter);

  // Panel del editor: todo lo que cuelga de /api/admin exige sesión y rol.
  app.use('/api/admin', requireAuth, requireRole('editor'));
  // Lo que cambia el sitio público renueva la caché al guardarse.
  app.use(['/api/admin/posts', '/api/admin/pages', '/api/admin/supporters', '/api/admin/settings'], borrarCacheAlGuardar());
  app.use('/api/admin/posts', adminPostsRouter);
  app.use('/api/admin/pages', adminPagesRouter);
  app.use('/api/admin/images', adminImagesRouter);
  app.use('/api/admin/preview', previewRouter);
  app.use('/api/admin/supporters', adminSupportersRouter);
  app.use('/api/admin/settings', adminSettingsRouter);
  app.use('/api/admin/messages', adminMessagesRouter);
  app.use('/api/admin/verses', adminVersesRouter);
  app.use('/api/admin/videos', adminVideosRouter);
  app.use('/api/admin/lsu-videos', adminLsuVideosRouter);
  app.use('/api/admin', adminInteractionsRouter);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
