import express, { Router } from 'express';
import { z } from 'zod';
import { LsuVideo, LsuVideoParte, PARTE_BYTES } from '../models/LsuVideo.js';
import { HttpError } from '../middleware/errors.js';
import { validate } from '../middleware/validate.js';
import { idParams } from '../validators/interactions.js';
import { objectId } from '../validators/common.js';
import { faststart } from '../utils/faststart.js';
import { sendOk } from '../utils/respond.js';

/**
 * Videos en lengua de señas subidos desde el panel (ver models/LsuVideo.js).
 *
 * - Hasta LSU_MAX_BYTES por video y LSU_TOTAL_BYTES entre todos, para no llenar
 *   la base gratuita (512 MB, compartida con imágenes, versos y videos del público).
 * - Se verifica que el archivo sea de verdad un MP4 o WebM (sus primeros bytes).
 * - Los MP4 se reordenan (faststart) para que empiecen a verse enseguida.
 * - Se sirven por rangos de hasta 2 MB: así ninguna respuesta pasa el límite de
 *   Vercel, y el navegador pide el resto a medida que reproduce.
 */
export const LSU_MAX_BYTES = 40 * 1024 * 1024;
export const LSU_TOTAL_BYTES = 150 * 1024 * 1024;
const TIPOS = ['video/mp4', 'video/webm'];

export const urlLsuVideo = (id) => `/api/lsu-videos/${id}`;
const partesDe = (size) => Math.ceil(size / PARTE_BYTES);
const mb = (bytes) => `${Math.round(bytes / (1024 * 1024))} MB`;

function esVideo(buffer, mime) {
  if (buffer.length < 16) return false;
  if (mime === 'video/webm') return buffer.readUInt32BE(0) === 0x1a45dfa3;
  return buffer.toString('latin1', 4, 8) === 'ftyp';
}

async function bytesOcupados(excepto) {
  const [r] = await LsuVideo.aggregate([
    { $match: excepto ? { _id: { $ne: excepto } } : {} },
    { $group: { _id: null, bytes: { $sum: '$size' } } },
  ]);
  return r?.bytes ?? 0;
}

/** Bytes [inicio, fin] del video, leyendo solo las partes necesarias. */
async function leer(video, inicio, fin) {
  const desde = Math.floor(inicio / PARTE_BYTES);
  const hasta = Math.floor(fin / PARTE_BYTES);
  const partes = await LsuVideoParte.find({ video: video._id, n: { $gte: desde, $lte: hasta } }).sort({ n: 1 });
  const buf = Buffer.concat(partes.map((p) => p.data));
  return buf.subarray(inicio - desde * PARTE_BYTES, fin - desde * PARTE_BYTES + 1);
}

async function enviar(req, res, video, cacheControl) {
  const total = video.size;
  res.set({ 'Content-Type': video.mime, 'Accept-Ranges': 'bytes', 'Cache-Control': cacheControl });
  const rango = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
  let inicio = 0;
  let fin = total - 1;
  if (rango && (rango[1] || rango[2])) {
    if (rango[1]) {
      inicio = Number(rango[1]);
      fin = rango[2] ? Math.min(Number(rango[2]), total - 1) : total - 1;
    } else {
      inicio = Math.max(0, total - Number(rango[2]));
    }
    if (inicio > fin || inicio >= total) return res.status(416).set('Content-Range', `bytes */${total}`).end();
  } else if (total <= PARTE_BYTES) {
    return res.status(200).end(await leer(video, 0, total - 1));
  }
  // Como mucho una parte por respuesta: el navegador pide lo que sigue.
  fin = Math.min(fin, inicio + PARTE_BYTES - 1);
  res.status(206).set('Content-Range', `bytes ${inicio}-${fin}/${total}`);
  return res.end(await leer(video, inicio, fin));
}

// GET /api/lsu-videos/:id — público, solo los videos terminados de subir.
export const lsuVideosRouter = Router();

lsuVideosRouter.get('/:id', validate({ params: idParams }), async (req, res) => {
  const video = await LsuVideo.findOne({ _id: req.valid.params.id, status: 'listo' });
  if (!video) throw new HttpError(404, 'No encontramos ese video', { code: 'NOT_FOUND' });
  // Un video subido no cambia (si se reemplaza, cambia su dirección): caché de un día en el navegador.
  await enviar(req, res, video, 'public, max-age=86400');
});

// /api/admin/lsu-videos (editor): subir en partes, listar y eliminar.
export const adminLsuVideosRouter = Router();

const nuevoVideo = z.object({
  name: z.string({ error: 'Falta el nombre del archivo' }).trim().min(1).max(200),
  mime: z.enum(TIPOS, { error: 'El video tiene que ser MP4 o WebM' }),
  size: z.number().int().positive().max(LSU_MAX_BYTES, `El video puede pesar hasta ${mb(LSU_MAX_BYTES)}`),
});

adminLsuVideosRouter.get('/', async (_req, res) => {
  const videos = await LsuVideo.find({ status: 'listo' }).sort({ createdAt: -1 }).limit(200);
  sendOk(
    res,
    videos.map((v) => ({ ...v.toJSON(), url: urlLsuVideo(v.id) })),
    { meta: { bytes: await bytesOcupados(), maxBytes: LSU_TOTAL_BYTES } },
  );
});

adminLsuVideosRouter.post('/', validate({ body: nuevoVideo }), async (req, res) => {
  // Subidas que quedaron por la mitad hace más de un día: se borran.
  const viejas = await LsuVideo.find({ status: 'subiendo', createdAt: { $lt: new Date(Date.now() - 86_400_000) } }).select('_id');
  if (viejas.length) {
    await LsuVideoParte.deleteMany({ video: { $in: viejas.map((v) => v._id) } });
    await LsuVideo.deleteMany({ _id: { $in: viejas.map((v) => v._id) } });
  }
  const { name, mime, size } = req.valid.body;
  if ((await bytesOcupados()) + size > LSU_TOTAL_BYTES) {
    throw new HttpError(507, `No hay más lugar para videos (hasta ${mb(LSU_TOTAL_BYTES)} entre todos). Eliminá alguno que ya no se use.`, {
      code: 'LSU_FULL',
    });
  }
  const video = await LsuVideo.create({ name, mime, size, createdBy: req.user?.id ?? null });
  sendOk(res, { id: video.id, partes: partesDe(size), parteBytes: PARTE_BYTES }, { status: 201 });
});

const parteParams = z.object({ id: objectId, n: z.coerce.number().int().min(0).max(1000) });
const cuerpoParte = express.raw({ type: 'application/octet-stream', limit: PARTE_BYTES + 1024 });

adminLsuVideosRouter.put('/:id/partes/:n', validate({ params: parteParams }), cuerpoParte, async (req, res) => {
  const { id, n } = req.valid.params;
  const video = await LsuVideo.findOne({ _id: id, status: 'subiendo' });
  if (!video) throw new HttpError(404, 'No encontramos esa subida', { code: 'NOT_FOUND' });
  const esperado = n === partesDe(video.size) - 1 ? video.size - n * PARTE_BYTES : PARTE_BYTES;
  if (n >= partesDe(video.size) || !Buffer.isBuffer(req.body) || req.body.length !== esperado) {
    throw new HttpError(400, 'Esa parte del video no es la que esperábamos', { code: 'BAD_PART' });
  }
  await LsuVideoParte.updateOne({ video: video._id, n }, { $set: { data: req.body } }, { upsert: true });
  sendOk(res, { n });
});

adminLsuVideosRouter.post('/:id/listo', validate({ params: idParams }), async (req, res) => {
  const video = await LsuVideo.findOne({ _id: req.valid.params.id, status: 'subiendo' });
  if (!video) throw new HttpError(404, 'No encontramos esa subida', { code: 'NOT_FOUND' });
  const partes = await LsuVideoParte.find({ video: video._id }).sort({ n: 1 });
  let archivo = Buffer.concat(partes.map((p) => p.data));
  if (partes.length !== partesDe(video.size) || archivo.length !== video.size) {
    throw new HttpError(400, 'Faltan partes del video. Probá subirlo de nuevo.', { code: 'INCOMPLETE' });
  }
  if (!esVideo(archivo, video.mime)) {
    await LsuVideoParte.deleteMany({ video: video._id });
    await video.deleteOne();
    throw new HttpError(415, 'El archivo no es un video MP4 o WebM que podamos mostrar.', { code: 'UNSUPPORTED_MEDIA' });
  }
  if (video.mime === 'video/mp4') {
    const ordenado = faststart(archivo);
    if (ordenado !== archivo) {
      archivo = ordenado;
      // Mismo tamaño, otro orden: se reescriben las partes.
      await LsuVideoParte.bulkWrite(
        partes.map((p) => ({
          updateOne: { filter: { _id: p._id }, update: { $set: { data: archivo.subarray(p.n * PARTE_BYTES, (p.n + 1) * PARTE_BYTES) } } },
        })),
      );
    }
  }
  video.status = 'listo';
  await video.save();
  sendOk(res, { ...video.toJSON(), url: urlLsuVideo(video.id) });
});

adminLsuVideosRouter.delete('/:id', validate({ params: idParams }), async (req, res) => {
  const video = await LsuVideo.findByIdAndDelete(req.valid.params.id);
  if (!video) throw new HttpError(404, 'No encontramos ese video', { code: 'NOT_FOUND' });
  await LsuVideoParte.deleteMany({ video: video._id });
  sendOk(res, { id: video.id });
});
