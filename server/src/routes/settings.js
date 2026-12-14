import { Router } from 'express';
import { z } from 'zod';
import { CATEGORIES } from '../constants.js';
import { DEFAULT_SETTINGS, SiteSettings, currentSettings } from '../models/SiteSettings.js';
import { validate } from '../middleware/validate.js';
import { emptyToUndefined } from '../validators/common.js';
import { sendOk } from '../utils/respond.js';

/** Dominio de una dirección (sin www), o '' si no es una dirección válida. */
function hostOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

const emptyText = z.string().trim().max(1000, 'El texto admite hasta 1000 caracteres').default('');
/** Enlace a una red: vacío (no se muestra el ícono) o una dirección https del sitio de esa red. */
const socialUrl = (host, example) =>
  emptyToUndefined(
    z
      .string()
      .trim()
      // Un solo mensaje: dirección completa (https://) del sitio de esa red.
      .refine((u) => /^https?:\/\//i.test(u) && hostOf(u).endsWith(host), `Tiene que ser una dirección de ${host}, por ejemplo ${example}`)
      .optional(),
  ).transform((v) => v ?? '');

const settingsInput = z.object({
  poesiaEmpty: emptyText,
  cuentosEmpty: emptyText,
  talleresEmpty: emptyText,
  convocatoriasEmpty: emptyText,
  instagramUrl: socialUrl('instagram.com', 'https://www.instagram.com/relatosalmargen'),
  youtubeUrl: socialUrl('youtube.com', 'https://www.youtube.com/@relatosalmargen'),
  sectionOrder: z
    .array(z.enum(CATEGORIES))
    .refine((order) => order.length === CATEGORIES.length && new Set(order).size === CATEGORIES.length, 'El orden tiene que incluir cada sección una vez')
    .default([...CATEGORIES]),
  // Secciones fuera del menú. Al menos una queda en el menú.
  hiddenSections: z
    .array(z.enum(CATEGORIES))
    .refine((hidden) => new Set(hidden).size === hidden.length, 'Cada sección se indica una vez')
    .refine((hidden) => hidden.length < CATEGORIES.length, 'Dejá al menos una sección en el menú')
    .default([]),
  // Secciones fuera de la portada (por ejemplo, mientras no tienen publicaciones).
  homeHiddenSections: z
    .array(z.enum(CATEGORIES))
    .refine((hidden) => new Set(hidden).size === hidden.length, 'Cada sección se indica una vez')
    .default([]),
});

// GET /api/settings (público): textos, redes, orden de secciones y secciones deshabilitadas.
export const publicSettingsRouter = Router();

publicSettingsRouter.get('/', async (_req, res) => {
  sendOk(res, await currentSettings());
});

// GET y PUT /api/admin/settings (editor). Textos vacíos = vuelven al texto por defecto.
export const adminSettingsRouter = Router();

adminSettingsRouter.get('/', async (_req, res) => {
  const doc = (await SiteSettings.findById('sitio').lean()) ?? {};
  const current = await currentSettings();
  sendOk(res, {
    ...Object.fromEntries(CATEGORIES.map((c) => [`${c}Empty`, doc[`${c}Empty`] ?? ''])),
    instagramUrl: doc.instagramUrl ?? '',
    youtubeUrl: doc.youtubeUrl ?? '',
    sectionOrder: current.sectionOrder,
    hiddenSections: current.hiddenSections,
    homeHiddenSections: current.homeHiddenSections,
    defaults: DEFAULT_SETTINGS,
  });
});

adminSettingsRouter.put('/', validate({ body: settingsInput }), async (req, res) => {
  await SiteSettings.updateOne({ _id: 'sitio' }, { $set: { ...req.valid.body, updatedBy: req.user.id } }, { upsert: true });
  sendOk(res, await currentSettings());
});
