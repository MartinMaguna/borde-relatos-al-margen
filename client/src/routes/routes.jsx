import RootLayout from '../components/RootLayout.jsx';
import HomePage from '../pages/HomePage.jsx';
import CategoryPage from '../pages/CategoryPage.jsx';
import PostPage from '../pages/PostPage.jsx';
import AboutPage from '../pages/AboutPage.jsx';
import SavedPage from '../pages/SavedPage.jsx';
import ContactPage from '../pages/ContactPage.jsx';
import ErrorPage from '../pages/ErrorPage.jsx';
import { CATEGORIES } from '../lib/site.js';
import { siteLoader } from '../lib/siteSettings.js';
import { aboutLoader, categoryLoader, homeLoader, notFoundLoader, obraLoader, postLoader } from './loaders.js';

/** En la primera carga se ve la pantalla de inicio de index.html (la quita lib/inicio.js): acá no hace falta nada. */
const INICIO = <></>;

/** Ruta del panel: su código se descarga recién al entrar. */
const panel = (Pagina, loader) => async () => {
  const m = await import('./panel.js');
  return { ...(Pagina && { Component: m[Pagina] }), ...(loader && { loader: m[loader] }) };
};
/** Página suelta con su propio archivo. */
const pagina = (importar) => async () => ({ Component: (await importar()).default });

/**
 * Rutas del panel y del sitio público. El errorElement va en una ruta intermedia sin path:
 * así un error o un 404 se muestran DENTRO del layout (con header y menú).
 * Exportadas aparte para poder usarlas en tests con createMemoryRouter.
 */
export const routes = [
  // Panel del editor: va antes que el sitio público para que /panel no lo capture el comodín *.
  {
    path: '/panel',
    lazy: panel('PanelLayout'),
    hydrateFallbackElement: INICIO,
    children: [
      {
        errorElement: <ErrorPage />,
        children: [
          { path: 'ingresar', lazy: panel('LoginPage', 'loginLoader') },
          {
            // Ruta sin path que protege a todas sus hijas (y la que comparte el usuario con el layout).
            id: 'panel',
            lazy: panel(null, 'requireUserLoader'),
            children: [
              { index: true, lazy: panel('PostsAdminPage', 'adminPostsLoader') },
              { path: 'publicaciones/nueva', lazy: panel('PostFormPage') },
              { path: 'publicaciones/:id', lazy: panel('PostFormPage', 'editPostLoader') },
              { path: 'publicaciones/:id/postulaciones', lazy: panel('ApplicationsAdminPage', 'applicationsLoader') },
              { path: 'mensajes', lazy: panel('MessagesAdminPage', 'adminMessagesLoader') },
              { path: 'logos', lazy: panel('SupportersAdminPage', 'adminSupportersLoader') },
              { path: 'acerca', lazy: panel('AboutEditPage', 'editAboutLoader') },
              { path: 'textos', lazy: panel('SiteTextsPage', 'siteTextsLoader') },
              { path: 'versos', lazy: panel('VersesAdminPage', 'adminVersesLoader') },
              { path: 'videos', lazy: panel('VideosAdminPage', 'adminVideosLoader') },
            ],
          },
        ],
      },
    ],
  },
  // Videoinstalación y poesía colectiva: páginas sueltas, sin la cabecera ni el pie del sitio.
  { path: '/sala', lazy: pagina(() => import('../pages/SalaPage.jsx')), hydrateFallbackElement: INICIO, errorElement: <ErrorPage /> },
  { path: '/monitor', lazy: pagina(() => import('../pages/MonitorPage.jsx')), hydrateFallbackElement: INICIO, errorElement: <ErrorPage /> },
  { path: '/escribamos-entonces', lazy: pagina(() => import('../pages/EscribamosPage.jsx')), hydrateFallbackElement: INICIO, errorElement: <ErrorPage /> },
  {
    path: '/',
    // Ajustes del sitio (orden de secciones, mensajes, redes): una vez, para todo el sitio público.
    id: 'site',
    loader: siteLoader,
    element: <RootLayout />,
    hydrateFallbackElement: INICIO,
    children: [
      {
        errorElement: <ErrorPage />,
        children: [
          { index: true, loader: homeLoader, element: <HomePage /> },
          ...CATEGORIES.flatMap((category) => [
            { path: category.slug, loader: categoryLoader(category.slug), element: <CategoryPage category={category} /> },
            { path: `${category.slug}/:slug`, loader: postLoader(category.slug), element: <PostPage /> },
          ]),
          { path: 'acerca', loader: aboutLoader, element: <AboutPage /> },
          { path: 'contacto', element: <ContactPage /> },
          { path: 'guardados', element: <SavedPage /> },
          // La obra, dentro del sitio. La dirección vieja de la sala (/obra?sala=1) lleva a /sala.
          { path: 'obra', loader: obraLoader, lazy: pagina(() => import('../pages/ObraPage.jsx')) },
          { path: '*', loader: notFoundLoader, element: null },
        ],
      },
    ],
  },
];
