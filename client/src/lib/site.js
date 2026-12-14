export const SITE_NAME = 'Relatos al margen';

/**
 * Categorías en el orden del menú. `slug` coincide con la URL y con el valor de la API.
 * Los textos de "ver todo" son distintos para cada una: así cada enlace se
 * entiende fuera de contexto (los lectores de pantalla permiten listar enlaces).
 */
export const CATEGORIES = [
  {
    slug: 'poesia',
    label: 'Poesía',
    intro: '',
    seeAll: 'Ver toda la poesía',
    empty: 'Las primeras publicaciones están a punto de escribirse.',
    centered: true, // listado en una columna centrada (las publicaciones se centran siempre)
  },
  {
    // La URL y la API siguen usando "cuentos" (no se rompen los enlaces); en el sitio se llama "Relatos".
    slug: 'cuentos',
    label: 'Relatos',
    intro: '',
    seeAll: 'Ver todos los relatos',
    empty: 'Las primeras publicaciones están a punto de escribirse.',
    centered: true,
  },
  {
    // La URL y la API siguen usando "talleres" (no se rompen los enlaces); en el sitio se llama "Laboratorio".
    slug: 'talleres',
    label: 'Laboratorio',
    intro: '',
    seeAll: 'Ver todos los laboratorios',
    empty: 'Por ahora no hay laboratorios anunciados.',
    banner: true, // a todo el ancho, con el formato de la portada
  },
  {
    slug: 'convocatorias',
    label: 'Convocatorias',
    intro: '',
    seeAll: 'Ver todas las convocatorias',
    empty: 'En este momento no hay convocatorias abiertas.',
    banner: true,
  },
];

export const CATEGORY_BY_SLUG = Object.fromEntries(CATEGORIES.map((c) => [c.slug, c]));

/** Elementos del menú principal: las secciones en el orden elegido en el panel. */
export function navItems(categories = CATEGORIES) {
  return [
    { to: '/', label: 'Inicio' },
    ...categories.map((c) => ({ to: `/${c.slug}`, label: c.label })),
    { to: '/acerca', label: 'Acerca' },
    { to: '/contacto', label: 'Contacto' },
  ];
}

export const NAV_ITEMS = navItems();

/**
 * Grupos de logos al pie del sitio, en el orden en que se muestran
 * (coinciden con los roles de la API).
 */
export const SUPPORTER_GROUPS = [
  { role: 'impulsan', label: 'Impulsan' },
  { role: 'apoyan', label: 'Apoyan' },
  { role: 'organizan', label: 'Organizan' },
  { role: 'colaboran', label: 'Colaboran' },
];

export const PAGE_SIZE = 10;

/** Redes del pie. Las direcciones se cargan en el panel ("Textos del sitio"); sin dirección, el ícono no se muestra. */
export const SOCIAL_NETWORKS = [
  { network: 'instagram', label: 'Instagram' },
  { network: 'youtube', label: 'YouTube' },
];
