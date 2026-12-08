import RootLayout from '../components/RootLayout.jsx';
import HomePage from '../pages/HomePage.jsx';
import CategoryPage from '../pages/CategoryPage.jsx';
import PostPage from '../pages/PostPage.jsx';
import AboutPage from '../pages/AboutPage.jsx';
import SavedPage from '../pages/SavedPage.jsx';
import ContactPage from '../pages/ContactPage.jsx';
import ErrorPage from '../pages/ErrorPage.jsx';
import PanelLayout from '../components/PanelLayout.jsx';
import LoginPage from '../pages/panel/LoginPage.jsx';
import PostsAdminPage from '../pages/panel/PostsAdminPage.jsx';
import PostFormPage from '../pages/panel/PostFormPage.jsx';
import AboutEditPage from '../pages/panel/AboutEditPage.jsx';
import SiteTextsPage from '../pages/panel/SiteTextsPage.jsx';
import ApplicationsAdminPage from '../pages/panel/ApplicationsAdminPage.jsx';
import MessagesAdminPage from '../pages/panel/MessagesAdminPage.jsx';
import SupportersAdminPage from '../pages/panel/SupportersAdminPage.jsx';
import VersesAdminPage from '../pages/panel/VersesAdminPage.jsx';
import VideosAdminPage from '../pages/panel/VideosAdminPage.jsx';
import ObraPage from '../pages/ObraPage.jsx';
import SalaPage from '../pages/SalaPage.jsx';
import MonitorPage from '../pages/MonitorPage.jsx';
import EscribamosPage from '../pages/EscribamosPage.jsx';
import { CATEGORIES, SITE_NAME } from '../lib/site.js';
import { siteLoader } from '../lib/siteSettings.js';
import { aboutLoader, categoryLoader, homeLoader, notFoundLoader, obraLoader, postLoader } from './loaders.js';
import {
  adminMessagesLoader,
  adminVersesLoader,
  adminVideosLoader,
  adminSupportersLoader,
  adminPostsLoader,
  applicationsLoader,
  editAboutLoader,
  siteTextsLoader,
  editPostLoader,
  loginLoader,
  requireUserLoader,
} from './panelLoaders.js';

/** Se muestra solo en la primera carga, mientras llegan los datos iniciales. */
function InitialLoading() {
  return (
    <main className="container">
      <p role="status">Cargando {SITE_NAME}…</p>
    </main>
  );
}

/**
 * Rutas del panel y del sitio público. El errorElement va en una ruta intermedia sin path:
 * así un error o un 404 se muestran DENTRO del layout (con header y menú).
 * Exportadas aparte para poder usarlas en tests con createMemoryRouter.
 */
export const routes = [
  // Panel del editor: va antes que el sitio público para que /panel no lo capture el comodín *.
  {
    path: '/panel',
    element: <PanelLayout />,
    hydrateFallbackElement: <InitialLoading />,
    children: [
      {
        errorElement: <ErrorPage />,
        children: [
          { path: 'ingresar', loader: loginLoader, element: <LoginPage /> },
          {
            // Ruta sin path que protege a todas sus hijas (y la que comparte el usuario con el layout).
            id: 'panel',
            loader: requireUserLoader,
            children: [
              { index: true, loader: adminPostsLoader, element: <PostsAdminPage /> },
              { path: 'publicaciones/nueva', element: <PostFormPage /> },
              { path: 'publicaciones/:id', loader: editPostLoader, element: <PostFormPage /> },
              { path: 'publicaciones/:id/postulaciones', loader: applicationsLoader, element: <ApplicationsAdminPage /> },
              { path: 'mensajes', loader: adminMessagesLoader, element: <MessagesAdminPage /> },
              { path: 'logos', loader: adminSupportersLoader, element: <SupportersAdminPage /> },
              { path: 'acerca', loader: editAboutLoader, element: <AboutEditPage /> },
              { path: 'textos', loader: siteTextsLoader, element: <SiteTextsPage /> },
              { path: 'versos', loader: adminVersesLoader, element: <VersesAdminPage /> },
              { path: 'videos', loader: adminVideosLoader, element: <VideosAdminPage /> },
            ],
          },
        ],
      },
    ],
  },
  // Videoinstalación y poesía colectiva: páginas sueltas, sin la cabecera ni el pie del sitio.
  { path: '/sala', element: <SalaPage />, errorElement: <ErrorPage /> },
  { path: '/monitor', element: <MonitorPage />, errorElement: <ErrorPage /> },
  { path: '/escribamos-entonces', element: <EscribamosPage />, errorElement: <ErrorPage /> },
  {
    path: '/',
    // Ajustes del sitio (orden de secciones, mensajes, redes): una vez, para todo el sitio público.
    id: 'site',
    loader: siteLoader,
    element: <RootLayout />,
    hydrateFallbackElement: <InitialLoading />,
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
          { path: 'obra', loader: obraLoader, element: <ObraPage /> },
          { path: '*', loader: notFoundLoader, element: null },
        ],
      },
    ],
  },
];
