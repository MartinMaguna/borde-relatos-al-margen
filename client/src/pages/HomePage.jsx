import { Link, useLoaderData } from 'react-router';
import PostCard from '../components/PostCard.jsx';
import CallBanner from '../components/CallBanner.jsx';
import GeometricArt from '../components/GeometricArt.jsx';
import { useDocumentTitle } from '../a11y/hooks.js';
import { homeCategories, useSiteSettings } from '../lib/siteSettings.js';

/**
 * Portada: presentación y últimas publicaciones de cada categoría habilitada.
 * Jerarquía: h1 (sitio) → h2 (categoría) → h3 (cada publicación).
 * Cada <section> se etiqueta con su h2, así aparece como región con nombre.
 */
export default function HomePage() {
  const { latest } = useLoaderData();
  // Orden de las secciones y mensajes de secciones vacías: se eligen en el panel.
  const settings = useSiteSettings();
  useDocumentTitle(null);

  return (
    <>
      <div className="hero">
        <div className="hero__text">
          <h1 tabIndex={-1} className="hero__title">
            Relatos al margen
          </h1>
        </div>
        <GeometricArt className="hero__art" />
      </div>

      {homeCategories(settings).map((category) => {
        const posts = latest[category.slug] ?? [];
        const headingId = `seccion-${category.slug}`;
        // Talleres y convocatorias: cada uno a todo el ancho, con el formato de la portada.
        const isCalls = Boolean(category.banner);
        // Laboratorio: hay uno solo, así que en lugar de «Ver todos» se invita a postularse (si la inscripción está abierta).
        const abierto = category.slug === 'talleres' && posts.find((p) => p.acceptsApplications && p.callStatus === 'abierta');
        // Convocatorias: la sección se muestra solo si hay alguna abierta o por abrir (la API ya filtra las cerradas).
        if (category.slug === 'convocatorias' && !posts.length) return null;
        return (
          <section key={category.slug} className="section" aria-labelledby={headingId}>
            <div className="section__header">
              <h2 id={headingId}>{category.label}</h2>
            </div>
            {posts.length ? (
              <ul className={isCalls ? 'call-list' : 'post-list post-list--grid'}>
                {posts.map((post) => (
                  <li key={post.id}>
                    {isCalls ? <CallBanner post={post} headingLevel={3} /> : <PostCard post={post} headingLevel={3} />}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted notice--multiline">{settings.empty[category.slug] || category.empty}</p>
            )}
            {/* Después de las publicaciones: primero se ve qué hay, después cómo seguir. */}
            {category.slug !== 'talleres' && (
              <p className="section__more">
                <Link to={`/${category.slug}`}>{category.seeAll}</Link>
              </p>
            )}
            {abierto && (
              <p className="section__more">
                <Link className="button button--postulate" to={`/${abierto.category}/${abierto.slug}#postular`}>
                  Postulate <span className="visually-hidden">a {category.label}: {abierto.title}</span>
                </Link>
              </p>
            )}
          </section>
        );
      })}
    </>
  );
}
