/**
 * Todo el panel, en un solo archivo aparte: quien visita el sitio no lo descarga.
 * Lo importa routes.jsx la primera vez que se entra a /panel.
 */
export { default as PanelLayout } from '../components/PanelLayout.jsx';
export { default as LoginPage } from '../pages/panel/LoginPage.jsx';
export { default as PostsAdminPage } from '../pages/panel/PostsAdminPage.jsx';
export { default as PostFormPage } from '../pages/panel/PostFormPage.jsx';
export { default as AboutEditPage } from '../pages/panel/AboutEditPage.jsx';
export { default as SiteTextsPage } from '../pages/panel/SiteTextsPage.jsx';
export { default as ApplicationsAdminPage } from '../pages/panel/ApplicationsAdminPage.jsx';
export { default as MessagesAdminPage } from '../pages/panel/MessagesAdminPage.jsx';
export { default as SupportersAdminPage } from '../pages/panel/SupportersAdminPage.jsx';
export { default as VersesAdminPage } from '../pages/panel/VersesAdminPage.jsx';
export { default as VideosAdminPage } from '../pages/panel/VideosAdminPage.jsx';
export * from './panelLoaders.js';
