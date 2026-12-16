import mongoose from 'mongoose';
import { toJSONOptions } from './shared.js';

/**
 * Videos en lengua de señas que el equipo sube desde el panel para explicar
 * apartados de una publicación (por ejemplo, «Sobre la propuesta»).
 *
 * Vercel no acepta envíos de más de 4,5 MB, así que el panel manda el archivo en
 * partes de 2 MB (LsuVideoParte) y al final pide armarlo. Mientras tanto el video
 * está "subiendo" y no se muestra; al terminar pasa a "listo".
 */
export const PARTE_BYTES = 2 * 1024 * 1024;

const lsuVideoSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 200 },
    mime: { type: String, required: true, enum: ['video/mp4', 'video/webm'] },
    size: { type: Number, required: true, min: 1 },
    status: { type: String, enum: ['subiendo', 'listo'], default: 'subiendo' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true, toJSON: toJSONOptions },
);

const parteSchema = new mongoose.Schema({
  video: { type: mongoose.Schema.Types.ObjectId, ref: 'LsuVideo', required: true },
  n: { type: Number, required: true, min: 0 },
  data: { type: Buffer, required: true },
});
parteSchema.index({ video: 1, n: 1 }, { unique: true });

export const LsuVideo = mongoose.model('LsuVideo', lsuVideoSchema);
export const LsuVideoParte = mongoose.model('LsuVideoParte', parteSchema);
