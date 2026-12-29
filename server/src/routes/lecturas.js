import { Router } from 'express';
import { z } from 'zod';
import { Post } from '../models/Post.js';
import { LecturaAudio } from '../models/LecturaAudio.js';
import { HttpError } from '../middleware/errors.js';
import { validate } from '../middleware/validate.js';
import { categorySlugParams } from '../validators/posts.js';
import { CATEGORIAS_CON_LECTURA, segmentosDe } from '../utils/lectura.js';
import { generarFaltantes, listos } from '../utils/voz.js';
import { sendOk } from '../utils/respond.js';

/** Sigue trabajando después de responder (solo en Vercel; en local y en tests no se genera voz). */
async function despuesDeResponder(tarea) {
  if (!process.env.VERCEL) return;
  const { waitUntil } = await import('@vercel/functions');
  waitUntil(tarea().catch((err) => console.warn('⚠️  Voz de lectura:', err.message)));
}

/**
 * GET /api/posts/:category/:slug/lectura → { segmentos: [{ id, texto, audio }] }
 * `audio` viene solo si están todos listos, para no mezclar dos voces. Si faltan,
 * se generan por detrás y mientras tanto se usa la voz del dispositivo.
 */
export const lecturaDePostRouter = Router();
lecturaDePostRouter.get('/:category/:slug/lectura', validate({ params: categorySlugParams }), async (req, res) => {
  const { category, slug } = req.valid.params;
  const post = CATEGORIAS_CON_LECTURA.includes(category) && (await Post.findOne({ status: 'published', category, slug }));
  if (!post) throw new HttpError(404, 'No encontramos esa publicación', { code: 'NOT_FOUND' });
  const segmentos = segmentosDe(post);
  const hechos = await listos(segmentos);
  const completa = segmentos.every((s) => hechos.has(s.id));
  if (!completa) await despuesDeResponder(() => generarFaltantes(post._id, segmentos, req.headers['x-vercel-oidc-token']));
  sendOk(res, {
    // Con las fechas, la copia guardada en la red no pasa de la próxima apertura o cierre.
    slug,
    opensAt: post.opensAt,
    deadline: post.deadline,
    segmentos: segmentos.map((s) => ({ ...s, audio: completa ? `/api/lecturas/${s.id}` : null })),
  });
});

/** GET /api/lecturas/:id — el audio. No cambia nunca (el id depende del texto). */
export const lecturasRouter = Router();
const params = z.object({ id: z.string().regex(/^[a-f0-9]{24}$/) });
lecturasRouter.get('/:id', validate({ params }), async (req, res) => {
  const audio = await LecturaAudio.findOne({ _id: req.valid.params.id, size: { $gt: 0 } });
  if (!audio) throw new HttpError(404, 'No encontramos ese audio', { code: 'NOT_FOUND' });
  const total = audio.data.length;
  res.set({ 'Content-Type': audio.mime, 'Accept-Ranges': 'bytes', 'Cache-Control': 'public, max-age=31536000, immutable' });
  // Safari pide el audio por rangos.
  const rango = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '');
  if (!rango) return res.end(audio.data);
  const inicio = Number(rango[1]);
  const fin = rango[2] ? Math.min(Number(rango[2]), total - 1) : total - 1;
  if (inicio > fin) return res.status(416).set('Content-Range', `bytes */${total}`).end();
  return res.status(206).set('Content-Range', `bytes ${inicio}-${fin}/${total}`).end(audio.data.subarray(inicio, fin + 1));
});
