import { LecturaAudio } from '../models/LecturaAudio.js';
import { VOZ } from './lectura.js';

/**
 * Voz neuronal para escuchar las publicaciones, con AI Gateway de Vercel.
 *
 * - Se identifica con el token que Vercel le da a la función: no hay claves que guardar.
 * - Cada segmento se genera una sola vez y queda en la base. Solo se generan textos
 *   de publicaciones del sitio: nadie puede usarlo para decir otra cosa.
 * - Usa el crédito gratuito mensual de Vercel, que pide tener una tarjeta registrada.
 *   Sin ella (o si se termina), el sitio usa la voz del dispositivo.
 */
const ENDPOINT = 'https://ai-gateway.vercel.sh/v4/ai/speech-model';
const MAX_CARACTERES = 12_000; // por publicación (≈ 13 minutos)
const MAX_TOTAL = 120 * 1024 * 1024; // en la base, entre todas
const MAX_AUDIO = 4_000_000; // Vercel no responde más de 4,5 MB
const A_LA_VEZ = 3;
const ABANDONADO_MS = 2 * 60_000;
const ESPERA_TRAS_FALLO_MS = 10 * 60_000;

let noIntentarHasta = 0;
export const reiniciarVoz = () => { noIntentarHasta = 0; };

export async function sintetizar(texto, token) {
  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'ai-gateway-protocol-version': '0.0.1',
      'ai-speech-model-specification-version': '4',
      'ai-model-id': VOZ.modelo,
    },
    body: JSON.stringify({ text: texto, voice: VOZ.voz, instructions: VOZ.estilo, outputFormat: 'wav' }),
    signal: AbortSignal.timeout(50_000),
  });
  const cuerpo = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${res.status} ${cuerpo.error?.type ?? ''}`.trim());
  const audio = Buffer.from(cuerpo.audio ?? '', 'base64');
  if (audio.toString('latin1', 0, 4) !== 'RIFF' || audio.length > MAX_AUDIO) throw new Error(`audio inesperado (${audio.length} bytes)`);
  return audio;
}

/** Ids de los segmentos que ya tienen audio. */
export async function listos(segmentos) {
  const docs = await LecturaAudio.find({ _id: { $in: segmentos.map((s) => s.id) }, size: { $gt: 0 } }).select('_id');
  return new Set(docs.map((d) => d._id));
}

/** Reserva un segmento para generarlo; false si ya existe o lo está haciendo otra visita. */
async function reservar(id, post) {
  await LecturaAudio.deleteOne({ _id: id, size: 0, createdAt: { $lt: new Date(Date.now() - ABANDONADO_MS) } });
  try {
    await LecturaAudio.create({ _id: id, post });
    return true;
  } catch (err) {
    if (err.code === 11000) return false;
    throw err;
  }
}

/** Genera los audios que faltan de una publicación y borra los de textos que ya no están. */
export async function generarFaltantes(postId, segmentos, token, decir = sintetizar) {
  if (!token || Date.now() < noIntentarHasta) return;
  if (segmentos.reduce((n, s) => n + s.texto.length, 0) > MAX_CARACTERES) return;
  await LecturaAudio.deleteMany({ post: postId, _id: { $nin: segmentos.map((s) => s.id) } });
  const [uso] = await LecturaAudio.aggregate([{ $group: { _id: null, bytes: { $sum: '$size' } } }]);
  if ((uso?.bytes ?? 0) > MAX_TOTAL) return;

  const hechos = await listos(segmentos);
  const unicos = new Map(segmentos.map((s) => [s.id, s]));
  const pendientes = [...unicos.values()].filter((s) => !hechos.has(s.id));
  const trabajar = async () => {
    while (pendientes.length && Date.now() >= noIntentarHasta) {
      const { id, texto } = pendientes.shift();
      if (!(await reservar(id, postId))) continue;
      try {
        const data = await decir(texto, token);
        await LecturaAudio.updateOne({ _id: id }, { $set: { data, size: data.length } });
      } catch (err) {
        noIntentarHasta = Date.now() + ESPERA_TRAS_FALLO_MS;
        await LecturaAudio.deleteOne({ _id: id, size: 0 });
        console.warn('⚠️  No se pudo generar la voz de lectura (se usa la del dispositivo):', err.message);
      }
    }
  };
  await Promise.all(Array.from({ length: A_LA_VEZ }, trabajar));
}
