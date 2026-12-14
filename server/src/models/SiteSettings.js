import mongoose from 'mongoose';
import { CATEGORIES } from '../constants.js';

/**
 * Textos y ajustes del sitio editables desde el panel ("Textos del sitio").
 * Es un único documento (_id: 'sitio'). Si un campo está vacío, se usa el
 * valor por defecto (las redes vacías no se muestran).
 */
export const DEFAULT_SETTINGS = {
  // Mensaje de cada sección cuando no tiene publicaciones.
  empty: {
    poesia: 'Las primeras publicaciones están a punto de escribirse.',
    cuentos: 'Las primeras publicaciones están a punto de escribirse.',
    talleres: 'Por ahora no hay laboratorios anunciados.',
    convocatorias: 'En este momento no hay convocatorias abiertas.',
  },
  social: { instagram: '', youtube: '' },
  // Orden de las secciones en el menú y en la portada.
  sectionOrder: [...CATEGORIES],
  // Secciones que no aparecen en el menú.
  hiddenSections: [],
  // Secciones que no aparecen en la portada (independiente del menú).
  homeHiddenSections: [],
};

const siteSettingsSchema = new mongoose.Schema(
  {
    _id: { type: String, default: 'sitio' },
    poesiaEmpty: { type: String, trim: true, maxlength: 1000, default: '' },
    cuentosEmpty: { type: String, trim: true, maxlength: 1000, default: '' },
    talleresEmpty: { type: String, trim: true, maxlength: 1000, default: '' },
    convocatoriasEmpty: { type: String, trim: true, maxlength: 1000, default: '' },
    instagramUrl: { type: String, trim: true, default: '' },
    youtubeUrl: { type: String, trim: true, default: '' },
    sectionOrder: { type: [String], default: undefined },
    hiddenSections: { type: [String], default: undefined },
    homeHiddenSections: { type: [String], default: undefined },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true },
);

export const SiteSettings = mongoose.model('SiteSettings', siteSettingsSchema, 'sitesettings');

/** Un orden válido: las cuatro secciones, sin repetir; si no, el de siempre. */
function validOrder(order) {
  return Array.isArray(order) && order.length === CATEGORIES.length && CATEGORIES.every((c) => order.includes(c))
    ? order
    : DEFAULT_SETTINGS.sectionOrder;
}

/** Ajustes vigentes (con los valores por defecto donde no hay uno propio). */
export async function currentSettings() {
  const doc = (await SiteSettings.findById('sitio').lean()) ?? {};
  return {
    empty: Object.fromEntries(CATEGORIES.map((c) => [c, doc[`${c}Empty`] || DEFAULT_SETTINGS.empty[c]])),
    social: { instagram: doc.instagramUrl || '', youtube: doc.youtubeUrl || '' },
    sectionOrder: validOrder(doc.sectionOrder),
    hiddenSections: (doc.hiddenSections ?? []).filter((c) => CATEGORIES.includes(c)),
    homeHiddenSections: (doc.homeHiddenSections ?? []).filter((c) => CATEGORIES.includes(c)),
  };
}
