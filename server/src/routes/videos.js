import express, { Router } from 'express';
import { ipKeyGenerator } from 'express-rate-limit';
import { z } from 'zod';
import { env } from '../config/env.js';
import { VIDEO_STATUSES, VideoClip } from '../models/VideoClip.js';
import { HttpError } from '../middleware/errors.js';
import { validate } from '../middleware/validate.js';
import { idParams } from '../validators/interactions.js';
import { sendOk } from '../utils/respond.js';
import { connectionId, limiter } from './verses.js';

/**
 * Videos de «Escribamos entonces» (versos en lengua de señas, hasta 15 s).
 *
 * Para que no afecten al sitio ni al servidor:
 * - La calidad la fija el celular al grabar (480 × 640, 24 cuadros, sin audio,
 *   ~500 kbit/s: hasta unos 900 KB por video). El servidor rechaza más de VIDEO_MAX_BYTES.
 * - Un video por minuto por conexión, y un tope por red.
 * - Tope de videos esperando revisión y de espacio total en la base.
 * - Se verifica que el archivo sea de verdad un video WebM o MP4 (sus primeros bytes).
 * - Moderación previa: nada se muestra hasta que el equipo lo aprueba en el panel.
 * - Los archivos aprobados se sirven con caché, así la sala no los descarga una y otra vez.
 */
export const VIDEO_MAX_SECONDS = 15;
const TIPOS = ['video/webm', 'video/mp4'];
const PUBLICOS = 40;

const urlPublica = (id) => `/api/videos/${id}/archivo`;
const videoPublico = (v) => ({ id: v.id, url: urlPublica(v.id), duration: v.duration ?? null, createdAt: v.createdAt });

/** Los primeros bytes de un WebM (EBML) o de un MP4 (caja "ftyp"). */
function esVideo(buffer, mime) {
  if (buffer.length < 16) return false;
  if (mime === 'video/webm') return buffer.readUInt32BE(0) === 0x1a45dfa3;
  return buffer.toString('latin1', 4, 8) === 'ftyp';
}

/** Responde el archivo, con soporte de rangos (Safari no reproduce un video sin ellos). */
function enviarArchivo(req, res, clip, cacheControl) {
  const total = clip.data.length;
  res.set({ 'Content-Type': clip.mime, 'Accept-Ranges': 'bytes', 'Cache-Control': cacheControl });
  const rango = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
  if (!rango || (!rango[1] && !rango[2])) return res.status(200).end(clip.data);
  let inicio;
  let fin;
  if (rango[1]) {
    inicio = Number(rango[1]);
    fin = rango[2] ? Math.min(Number(rango[2]), total - 1) : total - 1;
  } else {
    inicio = Math.max(0, total - Number(rango[2])); // "bytes=-N": los últimos N
    fin = total - 1;
  }
  if (inicio > fin || inicio >= total) return res.status(416).set('Content-Range', `bytes */${total}`).end();
  res.status(206).set('Content-Range', `bytes ${inicio}-${fin}/${total}`);
  return res.end(clip.data.subarray(inicio, fin + 1));
}

/** Rechaza envíos cuando ya hay demasiados videos esperando o se llegó al espacio total. */
async function hayLugar() {
  const [pendientes, [ocupado]] = await Promise.all([
    VideoClip.countDocuments({ status: 'pendiente' }),
    VideoClip.aggregate([{ $group: { _id: null, bytes: { $sum: '$size' } } }]),
  ]);
  if (pendientes >= env.VIDEO_MAX_PENDING) return false;
  return (ocupado?.bytes ?? 0) < env.VIDEO_TOTAL_MB * 1024 * 1024;
}

/** GET y POST /api/videos, y el archivo de un video aprobado. Una instancia por app (límites aislados en tests). */
export function createVideosRouter() {
  const router = Router();
  const porConexion = limiter({
    windowMs: env.VIDEO_INTERVAL_SECONDS * 1000,
    limit: 1,
    prefix: 'video',
    key: (req) => `${ipKeyGenerator(req.ip)}|${req.connectionId}`,
    message: `Ya enviaste un video. Esperá ${env.VIDEO_INTERVAL_SECONDS} segundos para enviar otro.`,
    skipFailedRequests: true,
  });
  const porRed = limiter({
    windowMs: 10 * 60 * 1000,
    limit: env.VIDEO_NETWORK_LIMIT,
    prefix: 'video-red',
    key: (req) => ipKeyGenerator(req.ip),
    message: 'Llegaron muchos videos desde esta red. Esperá unos minutos y volvé a intentar.',
    skipFailedRequests: true,
  });
  const cuerpo = express.raw({ type: TIPOS, limit: env.VIDEO_MAX_BYTES });

  router.get('/', async (_req, res) => {
    const ultimos = await VideoClip.find({ status: 'aprobado' }).sort({ createdAt: -1 }).limit(PUBLICOS);
    // En orden de llegada, como el poema escrito.
    sendOk(res, ultimos.reverse().map(videoPublico));
  });

  router.get('/:id/archivo', validate({ params: idParams }), async (req, res) => {
    const clip = await VideoClip.findOne({ _id: req.valid.params.id, status: 'aprobado' }).select('+data');
    if (!clip) throw new HttpError(404, 'No encontramos ese video', { code: 'NOT_FOUND' });
    // Un video aprobado no cambia: caché de una hora en el navegador y en Vercel.
    enviarArchivo(req, res, clip, 'public, max-age=3600, s-maxage=3600');
  });

  router.post(
    '/',
    connectionId,
    porConexion,
    porRed,
    (req, res, next) =>
      cuerpo(req, res, (err) => {
        if (err?.type === 'entity.too.large') {
          return next(new HttpError(413, `El video es demasiado pesado. Grabalo de nuevo, de hasta ${VIDEO_MAX_SECONDS} segundos.`, { code: 'VIDEO_TOO_LARGE' }));
        }
        next(err);
      }),
    async (req, res) => {
      const mime = String(req.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase();
      if (!TIPOS.includes(mime) || !Buffer.isBuffer(req.body) || !esVideo(req.body, mime)) {
        throw new HttpError(415, 'El archivo no es un video que podamos recibir.', { code: 'UNSUPPORTED_MEDIA' });
      }
      const duration = Number(req.headers['x-duracion']);
      if (!Number.isFinite(duration) || duration <= 0 || duration > VIDEO_MAX_SECONDS + 0.5) {
        throw new HttpError(400, `El video tiene que durar hasta ${VIDEO_MAX_SECONDS} segundos.`, { code: 'VIDEO_TOO_LONG' });
      }
      if (!(await hayLugar())) {
        throw new HttpError(503, 'Por ahora no estamos recibiendo más videos. Podés escribir tu verso.', { code: 'VIDEOS_FULL' });
      }
      const clip = await VideoClip.create({ data: req.body, mime, size: req.body.length, duration: Math.round(duration * 10) / 10 });
      sendOk(res, { id: clip.id, status: clip.status }, { status: 201 });
    },
  );

  return router;
}

// /api/admin/videos (editor): moderación.
export const adminVideosRouter = Router();

adminVideosRouter.get('/', async (_req, res) => {
  const [videos, [ocupado]] = await Promise.all([
    VideoClip.find().sort({ createdAt: -1 }).limit(300),
    VideoClip.aggregate([{ $group: { _id: null, bytes: { $sum: '$size' } } }]),
  ]);
  sendOk(res, videos, { meta: { bytes: ocupado?.bytes ?? 0, maxBytes: env.VIDEO_TOTAL_MB * 1024 * 1024 } });
});

adminVideosRouter.get('/:id/archivo', validate({ params: idParams }), async (req, res) => {
  const clip = await VideoClip.findById(req.valid.params.id).select('+data');
  if (!clip) throw new HttpError(404, 'No encontramos ese video', { code: 'NOT_FOUND' });
  enviarArchivo(req, res, clip, 'private, no-store');
});

adminVideosRouter.patch(
  '/:id',
  validate({ params: idParams, body: z.object({ status: z.enum(VIDEO_STATUSES, { error: 'Elegí aprobar u ocultar' }) }) }),
  async (req, res) => {
    const clip = await VideoClip.findByIdAndUpdate(req.valid.params.id, { status: req.valid.body.status }, { returnDocument: 'after' });
    if (!clip) throw new HttpError(404, 'No encontramos ese video', { code: 'NOT_FOUND' });
    sendOk(res, clip);
  },
);

// Eliminar libera espacio (a diferencia de ocultar).
adminVideosRouter.delete('/:id', validate({ params: idParams }), async (req, res) => {
  const clip = await VideoClip.findByIdAndDelete(req.valid.params.id);
  if (!clip) throw new HttpError(404, 'No encontramos ese video', { code: 'NOT_FOUND' });
  sendOk(res, { id: clip.id });
});
