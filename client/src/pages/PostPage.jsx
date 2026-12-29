import { Link, useLoaderData } from 'react-router';
import Breadcrumbs from '../components/Breadcrumbs.jsx';
import { CallStatus, PostMeta } from '../components/PostMeta.jsx';
import { SIGN_SECTION_ID } from '../components/PostCard.jsx';
import { SignLanguageIcon } from '../components/icons.jsx';
import EscucharPagina, { seLee } from '../components/EscucharPagina.jsx';
import ArticleActions from '../components/ArticleActions.jsx';
import ApplicationForm from '../components/ApplicationForm.jsx';
import VideoLsu, { APARTADO_DESTACADO, APARTADO_INSCRIPCION, claveApartado, videoDeApartado } from '../components/VideoLsu.jsx';
import { useDocumentTitle } from '../a11y/hooks.js';
import { formatDate } from '../lib/format.js';
import { CATEGORY_BY_SLUG } from '../lib/site.js';

/**
 * Audio y versión en lengua de señas, antes del texto: quien prefiere escuchar
 * o ver la versión en señas lo encuentra sin recorrer todo el contenido.
 * Cada uno es una sección con su h2, así aparecen en la lista de encabezados.
 */
function PostMedia({ post }) {
  if (!post.audio?.url && !post.signVideoId) return null;

  return (
    <div className="post-media">
      {post.audio?.url && (
        <section className="post-media__block" aria-labelledby="audio-titulo">
          <h2 id="audio-titulo" className="post-media__title">
            Escuchar
          </h2>
          {/* Controles nativos: accesibles con teclado y lector en todos los navegadores. */}
          {/* eslint-disable-next-line jsx-a11y/media-has-caption -- la transcripción es el texto de la publicación, en esta misma página */}
          <audio controls preload="none" src={post.audio.url} aria-labelledby="audio-titulo" className="post-media__audio">
            <a href={post.audio.url}>Descargar el audio</a>
          </audio>
        </section>
      )}

      {post.signVideoId && (
        <section className="post-media__block post-media__block--plain" aria-labelledby={SIGN_SECTION_ID}>
          {/* tabIndex -1: destino del enlace "Lengua de señas" de las tarjetas (recibe el foco al llegar). */}
          <h2 id={SIGN_SECTION_ID} className="post-media__title" tabIndex={-1}>
            <SignLanguageIcon /> Lengua de Señas Uruguaya
          </h2>
          <div className="video-frame">
            {/* youtube-nocookie: YouTube no guarda cookies de seguimiento hasta que se reproduce el video. */}
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${post.signVideoId}`}
              title={`Versión en Lengua de Señas Uruguaya de «${post.title}» (video de YouTube)`}
              loading="lazy"
              allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
            />
          </div>
        </section>
      )}
    </div>
  );
}

/**
 * Capítulos de un cuento, uno después del otro: cada uno es una sección con su
 * h2 ("Capítulo 2 El regreso"), así se recorren con la lista de encabezados
 * del lector de pantalla.
 */
function Chapters({ post }) {
  return (
    <div className="chapters-read">
      {post.chapters.map((chapter, i) => (
        <section key={i} className="chapter-read" aria-labelledby={`capitulo-${i + 1}`}>
          <h2 id={`capitulo-${i + 1}`} className="chapter-read__title">
            <span className="chapter-read__number">Capítulo {i + 1}</span> {chapter.title}
          </h2>
          <div className="prose prose--cuentos" dangerouslySetInnerHTML={{ __html: chapter.bodyHtml }} />
        </section>
      ))}
    </div>
  );
}

/** Texto plano de un fragmento de HTML (para comparar títulos). */
const textoDe = (html) =>
  html
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');

/**
 * Texto de la publicación con los videos en lengua de señas de cada apartado:
 * el video va justo debajo del título (h2–h4) al que corresponde. Sin videos,
 * el texto se muestra entero, como siempre.
 */
function Cuerpo({ post }) {
  const clase = `prose prose--${post.category}`;
  const videos = post.sectionVideos ?? [];
  if (videos.length === 0) return <div className={clase} dangerouslySetInnerHTML={{ __html: post.bodyHtml }} />;

  const claves = new Map(videos.map((v) => [claveApartado(v.section), v.url]));
  const partes = [];
  const titulo = /<h([2-4])[^>]*>([\s\S]*?)<\/h\1>/g;
  let desde = 0;
  let m;
  while ((m = titulo.exec(post.bodyHtml))) {
    const url = claves.get(claveApartado(textoDe(m[2])));
    if (!url) continue;
    const hasta = m.index + m[0].length;
    partes.push({ html: post.bodyHtml.slice(desde, hasta), video: url, apartado: textoDe(m[2]) });
    desde = hasta;
  }
  partes.push({ html: post.bodyHtml.slice(desde) });

  return partes.map((p, i) => (
    <div key={i} className="article-section">
      {p.html.trim() && <div className={clase} dangerouslySetInnerHTML={{ __html: p.html }} />}
      {p.video && <VideoLsu url={p.video} apartado={p.apartado} className="article-sign-video" />}
    </div>
  ));
}

/** Detalle de una publicación, pensado para lectura prolongada. */
export default function PostPage() {
  const { post } = useLoaderData();
  const category = CATEGORY_BY_SLUG[post.category];
  useDocumentTitle(`${post.title} · ${category.label}`);

  return (
    // Todas las publicaciones en una columna centrada, cómoda para leer.
    <div className="column-centered">
      <Breadcrumbs
        items={[
          { to: '/', label: 'Inicio' },
          { to: `/${category.slug}`, label: category.label },
          { label: post.title },
        ]}
      />

      {/* Orden: imagen → título → audio → lengua de señas → texto. */}
      <article className="article">
        {post.image && (
          <figure className="article__figure">
            <img src={post.image.url} alt={post.image.alt} decoding="async" />
          </figure>
        )}

        <header className="article__header">
          <h1 tabIndex={-1}>{post.title}</h1>
          <PostMeta post={post} withReadingTime />
          <ArticleActions post={post} />
        </header>

        {seLee(post) && <EscucharPagina key={post.id} post={post} />}

        <PostMedia post={post} />

        {/* Talleres: lo más importante, en un recuadro antes del texto. Región con nombre para encontrarla con el lector. */}
        {post.highlightHtml && (
          <section className="highlight-box" aria-labelledby="informacion-destacada">
            <h2 id="informacion-destacada" className="highlight-box__title">
              Información destacada
            </h2>
            {/* HTML generado y sanitizado en el servidor a partir del Markdown. */}
            <div className="prose" dangerouslySetInnerHTML={{ __html: post.highlightHtml }} />
            {videoDeApartado(post, APARTADO_DESTACADO) && (
              <VideoLsu url={videoDeApartado(post, APARTADO_DESTACADO)} apartado={APARTADO_DESTACADO} className="article-sign-video" />
            )}
          </section>
        )}

        {post.category === 'convocatorias' && (
          <section className="call-details" aria-labelledby="datos-convocatoria">
            <h2 id="datos-convocatoria" className="visually-hidden">
              Datos de la convocatoria
            </h2>
            <dl>
              <dt>Estado</dt>
              <dd>
                <CallStatus post={post} />
              </dd>
              {post.opensAt && (
                <>
                  <dt>Apertura</dt>
                  <dd>
                    <time dateTime={post.opensAt}>{formatDate(post.opensAt)}</time>
                  </dd>
                </>
              )}
              <dt>Fecha límite</dt>
              <dd>
                <time dateTime={post.deadline}>{formatDate(post.deadline)}</time>
              </dd>
              {post.basesUrl && (
                <>
                  <dt>Bases</dt>
                  <dd>
                    <a href={post.basesUrl}>
                      Leer las bases de la convocatoria <span className="visually-hidden">(sitio externo)</span>
                    </a>
                  </dd>
                </>
              )}
            </dl>
          </section>
        )}

        {post.category === 'talleres' && post.acceptsApplications && (
          <section className="call-details" aria-labelledby="datos-inscripcion">
            <h2 id="datos-inscripcion" className="visually-hidden">
              Datos de la inscripción
            </h2>
            <dl>
              <dt>Inscripción</dt>
              <dd>
                <CallStatus post={post} />
              </dd>
              {post.opensAt && (
                <>
                  <dt>Apertura</dt>
                  <dd>
                    <time dateTime={post.opensAt}>{formatDate(post.opensAt)}</time>
                  </dd>
                </>
              )}
              {post.deadline && (
                <>
                  <dt>Cierre</dt>
                  <dd>
                    <time dateTime={post.deadline}>{formatDate(post.deadline)}</time>
                  </dd>
                </>
              )}
            </dl>
            {videoDeApartado(post, APARTADO_INSCRIPCION) && (
              <VideoLsu url={videoDeApartado(post, APARTADO_INSCRIPCION)} apartado={APARTADO_INSCRIPCION} className="article-sign-video" />
            )}
          </section>
        )}

        {/* HTML generado y sanitizado en el servidor a partir del Markdown (sin scripts ni atributos peligrosos). */}
        {post.bodyHtml && <Cuerpo post={post} />}

        {post.chapters?.length > 0 && <Chapters post={post} />}

        {(post.category === 'convocatorias' || post.category === 'talleres') && post.acceptsApplications && <ApplicationForm post={post} />}
      </article>

      <nav className="back-links" aria-label="Volver">
        <Link to="/">Volver a Inicio</Link>
        <Link to={`/${category.slug}`}>Volver a {category.label}</Link>
      </nav>
    </div>
  );
}
