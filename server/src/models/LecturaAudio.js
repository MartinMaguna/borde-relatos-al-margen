import mongoose from 'mongoose';

/** Audio (WAV) de un segmento de lectura, ya generado. Ver utils/lectura.js y utils/voz.js. */
const schema = new mongoose.Schema(
  {
    _id: String, // idSegmento(texto)
    post: { type: mongoose.Schema.Types.ObjectId, ref: 'Post', required: true, index: true },
    // null mientras se genera: así dos visitas a la vez no piden (ni gastan) dos veces el mismo audio.
    data: { type: Buffer, default: null },
    size: { type: Number, default: 0 },
    mime: { type: String, default: 'audio/wav' },
  },
  { timestamps: true },
);

export const LecturaAudio = mongoose.model('LecturaAudio', schema);
