import { SignLanguageIcon } from './icons.jsx';

/** Id del video de YouTube (la API lo guarda como https://www.youtube.com/watch?v=ID). */
export function youTubeIdDe(url) {
  try {
    const id = new URL(url).searchParams.get('v');
    return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

/** Archivo de video del propio sitio: /lsu/como-postular.mp4 o uno subido desde el panel (/api/lsu-videos/<id>). */
export const esVideoDelSitio = (url) => /^(\/[a-z0-9][a-z0-9/_-]*\.(mp4|webm)|\/api\/lsu-videos\/[a-f0-9]{24})$/i.test(url ?? '');

/**
 * Video que explica un apartado en Lengua de Señas Uruguaya, con su rótulo.
 * Acepta un video de YouTube o un archivo del sitio. El archivo se muestra con
 * los controles nativos (accesibles con teclado) y no se descarga hasta que
 * alguien lo reproduce.
 */
export default function VideoLsu({ url, apartado, className = 'application__section-video' }) {
  const titulo = `«${apartado}» en Lengua de Señas Uruguaya`;
  let video = null;
  if (esVideoDelSitio(url)) {
    video = (
      // eslint-disable-next-line jsx-a11y/media-has-caption -- es la versión en LSU del texto que está en esta misma página
      <video controls playsInline preload="metadata" src={url} aria-label={titulo} />
    );
  } else {
    const id = youTubeIdDe(url);
    if (!id) return null;
    video = (
      // youtube-nocookie: YouTube no guarda cookies de seguimiento hasta que se reproduce el video.
      <iframe
        src={`https://www.youtube-nocookie.com/embed/${id}`}
        title={`${titulo} (video de YouTube)`}
        loading="lazy"
        allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
      />
    );
  }
  return (
    <div className={className}>
      <p className="application__section-video-title">
        <SignLanguageIcon /> Lengua de Señas Uruguaya
      </p>
      <div className="video-frame">{video}</div>
    </div>
  );
}

/** Normaliza el nombre de un apartado para compararlo: sin tildes, signos ni mayúsculas. */
export function claveApartado(texto) {
  return String(texto ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9ñ]+/g, ' ')
    .trim();
}

/** Nombres fijos de los apartados que no son títulos del texto. */
export const APARTADO_DESTACADO = 'Información destacada';
export const APARTADO_FORMULARIO = 'Formulario de postulación';
export const APARTADO_INSCRIPCION = 'Inscripción';

/** Busca el video de un apartado entre los que tiene la publicación. */
export function videoDeApartado(post, apartado) {
  const clave = claveApartado(apartado);
  return (post.sectionVideos ?? []).find((v) => claveApartado(v.section) === clave)?.url ?? null;
}
