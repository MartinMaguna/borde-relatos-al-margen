import mongoose from 'mongoose';
import { toJSONOptions } from './shared.js';

/**
 * Videos de «Escribamos entonces»: versos en lengua de señas, de hasta 10 segundos,
 * grabados con la cámara del celular. Sin firma.
 *
 * Se guardan en la base (como las imágenes del sitio), con topes de tamaño por video
 * y en total (ver routes/videos.js). El archivo (`data`) no se trae en los listados.
 *
 * Estados: "pendiente" (recién llegado; no se muestra), "aprobado" (se muestra en la
 * obra) y "oculto" (el equipo lo sacó). La moderación es previa: un video no se ve
 * hasta que alguien del equipo lo aprueba en el panel.
 */
export const VIDEO_STATUSES = ['pendiente', 'aprobado', 'oculto'];

const videoClipSchema = new mongoose.Schema(
  {
    data: { type: Buffer, required: true, select: false },
    mime: { type: String, required: true, enum: ['video/webm', 'video/mp4'] },
    size: { type: Number, required: true },
    duration: { type: Number, min: 0, max: 11 },
    status: { type: String, enum: VIDEO_STATUSES, default: 'pendiente' },
  },
  { timestamps: true, toJSON: toJSONOptions },
);

videoClipSchema.index({ status: 1, createdAt: -1 });

export const VideoClip = mongoose.model('VideoClip', videoClipSchema);
