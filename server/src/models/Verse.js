import mongoose from 'mongoose';
import { toJSONOptions } from './shared.js';

/**
 * Versos de «Escribamos entonces» (poesía colectiva). Sin firma: no se guarda
 * nada de quien escribe. `hidden` lo maneja la moderación desde el panel.
 */
const verseSchema = new mongoose.Schema(
  {
    text: { type: String, required: true, trim: true, minlength: 3, maxlength: 240 },
    hidden: { type: Boolean, default: false },
  },
  { timestamps: true, toJSON: toJSONOptions },
);

verseSchema.index({ hidden: 1, createdAt: -1 });

export const Verse = mongoose.model('Verse', verseSchema);
