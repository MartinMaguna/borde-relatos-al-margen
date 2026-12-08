import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { z } from 'zod';
import { env } from '../config/env.js';
import { Verse } from '../models/Verse.js';
import { HttpError } from '../middleware/errors.js';
import { validate } from '../middleware/validate.js';
import { idParams } from '../validators/interactions.js';
import { rateLimitStore } from '../utils/rateLimitStore.js';
import { sendOk } from '../utils/respond.js';
import { tieneEnlacesOCuentas, tieneInsultos, unaLinea } from '../utils/versos.js';

export const VERSO_MIN = 3;
export const VERSO_MAX = 140;
/** Cuántos versos se muestran (los más recientes): el muro y la página no necesitan más. */
const VISIBLES = 200;
const COOKIE = 'conexion_versos';

const verseInput = z.object({
  text: z
    .string({ error: 'Escribí tu verso' })
    .transform(unaLinea)
    .pipe(
      z
        .string()
        .min(1, 'Escribí tu verso')
        .min(VERSO_MIN, `El verso tiene que tener al menos ${VERSO_MIN} caracteres`)
        .max(VERSO_MAX, `El verso admite hasta ${VERSO_MAX} caracteres`)
        .refine((t) => !tieneEnlacesOCuentas(t), 'Los versos no pueden llevar enlaces, correos ni cuentas de redes')
        .refine((t) => !tieneInsultos(t), 'Ese verso tiene palabras que no publicamos. Probá decirlo de otra manera'),
    ),
  // Campo trampa: las personas no lo ven; si viene completo, es un bot.
  website: z.string().max(200).optional(),
});

const publicVerse = (v) => ({ id: v.id, text: v.text, createdAt: v.createdAt });

/**
 * La "conexión" es una cookie anónima (un número al azar, sin datos de la
 * persona). En la sala todos comparten la red del museo, así que limitar solo
 * por IP frenaría a todo el público a la vez.
 */
export function connectionId(req, res, next) {
  let id = req.cookies?.[COOKIE];
  if (!id || !/^[\w-]{36}$/.test(id)) {
    id = randomUUID();
    res.cookie(COOKIE, id, {
      httpOnly: true,
      secure: env.isProduction || req.secure,
      sameSite: 'lax',
      path: '/api', // la misma conexión para versos y videos
      maxAge: 365 * 24 * 60 * 60 * 1000,
    });
  }
  req.connectionId = id;
  next();
}

export function limiter({ windowMs, limit, prefix, key, message, skipFailedRequests = false }) {
  return rateLimit({
    windowMs,
    limit,
    // Con skipFailedRequests, un envío rechazado (pesado, inválido) no hace esperar.
    skipFailedRequests,
    keyGenerator: key,
    ...rateLimitStore(prefix),
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, _res, next) => next(new HttpError(429, message, { code: 'RATE_LIMITED' })),
  });
}

/** GET y POST /api/verses. Una instancia por app (límites aislados en los tests). */
export function createVersesRouter() {
  const router = Router();
  const porConexion = limiter({
    windowMs: env.VERSE_INTERVAL_SECONDS * 1000,
    limit: 1,
    prefix: 'verso',
    key: (req) => `${ipKeyGenerator(req.ip)}|${req.connectionId}`,
    message: `Ya enviaste un verso. Esperá ${env.VERSE_INTERVAL_SECONDS} segundos para enviar otro.`,
  });
  const porRed = limiter({
    windowMs: 10 * 60 * 1000,
    limit: env.VERSE_NETWORK_LIMIT,
    prefix: 'verso-red',
    key: (req) => ipKeyGenerator(req.ip),
    message: 'Llegaron muchos versos desde esta red. Esperá unos minutos y volvé a intentar.',
  });

  router.get('/', async (_req, res) => {
    const latest = await Verse.find({ hidden: false }).sort({ createdAt: -1 }).limit(VISIBLES);
    // En orden de llegada: el poema crece hacia abajo.
    sendOk(res, latest.reverse().map(publicVerse));
  });

  // Se valida antes de los límites: un verso rechazado no hace esperar 20 segundos.
  router.post('/', validate({ body: verseInput }), connectionId, porConexion, porRed, async (req, res) => {
    const { text, website } = req.valid.body;
    if (website) return sendOk(res, { id: null, text, createdAt: new Date() }, { status: 201 });
    const verse = await Verse.create({ text });
    sendOk(res, publicVerse(verse), { status: 201 });
  });

  return router;
}

// /api/admin/verses (editor): moderación.
export const adminVersesRouter = Router();

adminVersesRouter.get('/', async (_req, res) => {
  const verses = await Verse.find().sort({ createdAt: -1 }).limit(1000);
  sendOk(res, verses);
});

adminVersesRouter.patch('/:id', validate({ params: idParams, body: z.object({ hidden: z.boolean({ error: 'Indicá si el verso se oculta' }) }) }), async (req, res) => {
  const verse = await Verse.findByIdAndUpdate(req.valid.params.id, { hidden: req.valid.body.hidden }, { returnDocument: 'after' });
  if (!verse) throw new HttpError(404, 'No encontramos ese verso', { code: 'NOT_FOUND' });
  sendOk(res, verse);
});

// POST /api/admin/verses/vaciar: el poema vuelve a cero. Oculta todos los versos visibles
// (no borra nada: cualquiera se puede volver a mostrar desde el panel).
adminVersesRouter.post('/vaciar', async (_req, res) => {
  const { modifiedCount } = await Verse.updateMany({ hidden: false }, { $set: { hidden: true } });
  sendOk(res, { hidden: modifiedCount });
});
