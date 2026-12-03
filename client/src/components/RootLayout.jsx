import { Link, Outlet, ScrollRestoration, useLocation } from 'react-router';
import MainNav from './MainNav.jsx';
import SupportersSection from './SupportersSection.jsx';
import { InstagramIcon, YoutubeIcon } from './icons.jsx';
import { SOCIAL_NETWORKS } from '../lib/site.js';
import { useSiteSettings } from '../lib/siteSettings.js';
import { useLoadingAnnouncement, useRouteFocus } from '../a11y/hooks.js';

const SOCIAL_ICONS = { instagram: InstagramIcon, youtube: YoutubeIcon };

/**
 * Estructura común a todas las vistas públicas:
 * enlace "Saltar al contenido" (primer elemento enfocable) → header (banner)
 * con navegación → main → footer (contentinfo).
 * Un único <main>, un único <nav aria-label="Principal">.
 */
export default function RootLayout() {
  const { pathname } = useLocation();
  const isPoemOrStory = /^\/(poesia|cuentos)\/[^/]+\/?$/.test(pathname);
  useRouteFocus();
  const isLoading = useLoadingAnnouncement();
  const { social } = useSiteSettings();
  const socialLinks = SOCIAL_NETWORKS.filter((s) => social?.[s.network]).map((s) => ({ ...s, url: social[s.network] }));

  return (
    <>
      <a className="skip-link" href="#contenido">
        Saltar al contenido
      </a>

      {isLoading && <div className="loading-bar" aria-hidden="true" />}

      <header className="site-header">
        <div className="container site-header__bar">
          <Link to="/" className="site-title">
            <span className="site-title__name">Relatos al margen</span>
          </Link>
          <MainNav />
        </div>
      </header>

      {/* tabIndex -1: destino del enlace "Saltar al contenido" (recibe foco sin entrar en el orden de tabulación). */}
      <main id="contenido" tabIndex={-1} className="container" aria-busy={isLoading}>
        <Outlet />
      </main>

      {/* Los logos van dentro del footer (contentinfo): todo el contenido queda en un landmark. */}
      <footer className="site-footer">
        {/* Al final de un poema o un cuento no van los logos: la lectura termina en el texto. */}
        {!isPoemOrStory && <SupportersSection />}
        <div className="container site-footer__bar">
          <p className="site-footer__name">Relatos al margen</p>
          {/* Íconos con nombre accesible ("Relatos al margen en Instagram"); solo las redes con dirección cargada en el panel. */}
          {socialLinks.length > 0 && (
            <ul className="social-links" aria-label="Redes sociales">
              {socialLinks.map((s) => {
                const Icon = SOCIAL_ICONS[s.network];
                return (
                  <li key={s.network}>
                    <a href={s.url} className="social-links__link" aria-label={`Relatos al margen en ${s.label}`}>
                      <Icon />
                    </a>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </footer>

      <ScrollRestoration />
    </>
  );
}
