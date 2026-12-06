import { useRouteLoaderData } from 'react-router';
import { api } from '../api/client.js';
import { CATEGORIES } from './site.js';

/**
 * Ajustes del sitio que se editan en el panel ("Textos del sitio"): mensajes
 * de secciones vacías, enlaces a redes, orden de las secciones y secciones
 * deshabilitadas.
 * Se cargan una vez, en la ruta raíz del sitio público (id "site"). Si la API
 * no responde, se usan estos valores: el sitio funciona igual.
 */
export const DEFAULT_SITE_SETTINGS = {
  empty: Object.fromEntries(CATEGORIES.map((c) => [c.slug, c.empty])),
  social: { instagram: '', youtube: '' },
  sectionOrder: CATEGORIES.map((c) => c.slug),
  hiddenSections: [],
};

export async function siteLoader({ request }) {
  try {
    const { data } = await api('/settings', { signal: request.signal });
    return { ...DEFAULT_SITE_SETTINGS, ...data, empty: { ...DEFAULT_SITE_SETTINGS.empty, ...data.empty } };
  } catch {
    return DEFAULT_SITE_SETTINGS;
  }
}

export function useSiteSettings() {
  return useRouteLoaderData('site') ?? DEFAULT_SITE_SETTINGS;
}

/** Categorías en el orden elegido en el panel. */
export function orderedCategories(order) {
  const bySlug = Object.fromEntries(CATEGORIES.map((c) => [c.slug, c]));
  const sorted = (order ?? []).map((slug) => bySlug[slug]).filter(Boolean);
  return sorted.length === CATEGORIES.length ? sorted : CATEGORIES;
}

/**
 * Secciones habilitadas, en el orden del panel: las que van en el menú y en la portada.
 * Una sección deshabilitada sigue existiendo: sus páginas y publicaciones se pueden abrir
 * por enlace directo (los enlaces compartidos no se rompen), pero no se ofrecen.
 */
export function visibleCategories({ sectionOrder, hiddenSections } = {}) {
  const hidden = new Set(hiddenSections ?? []);
  return orderedCategories(sectionOrder).filter((c) => !hidden.has(c.slug));
}
