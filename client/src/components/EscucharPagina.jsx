import { useEffect, useRef, useState } from 'react';
import { api } from '../api/client.js';
import { Lector, hayVozDelDispositivo } from '../lib/lector.js';
import { useAnnounce } from '../a11y/Announcer.jsx';
import { PauseIcon, PlayIcon } from './icons.jsx';

/** Publicaciones con lectura de la página (las que ya tienen su propio audio usan ese). */
export const seLee = (post) => ['talleres', 'convocatorias'].includes(post.category) && !post.audio?.url;

/**
 * «Escuchar esta página»: dice en voz alta todo el texto, en el orden en que está,
 * incluido el formulario. Se puede pausar y saltar a la parte anterior o siguiente.
 *
 * - Botones nativos; el texto cambia entre «Escuchar esta página» y «Pausar».
 * - No se anuncia nada al empezar: el lector de pantalla hablaría encima de la voz.
 */
export default function EscucharPagina({ post }) {
  const [estado, setEstado] = useState({ sonando: false, parte: 0 });
  const [segmentos, setSegmentos] = useState(null);
  const [error, setError] = useState(null);
  const lectorRef = useRef(null);
  const announce = useAnnounce();

  // El texto se pide al abrir la página: al tocar el botón, la voz empieza enseguida.
  useEffect(() => {
    const control = new AbortController();
    api(`/posts/${post.category}/${post.slug}/lectura`, { signal: control.signal })
      .then(({ data }) => {
        lectorRef.current = new Lector(data.segmentos, ({ sonando, parte, terminado, error: fallo }) => {
          setEstado({ sonando, parte, empezo: !terminado });
          if (terminado) announce('Terminó la lectura de la página.');
          if (fallo) setError('No se pudo reproducir la voz en este dispositivo.');
        });
        setSegmentos(data.segmentos);
      })
      .catch(() => {}); // sin texto para leer, el botón no aparece
    return () => {
      control.abort();
      lectorRef.current?.destruir();
      lectorRef.current = null;
    };
  }, [post.category, post.slug, announce]);

  if (!segmentos?.length || (!segmentos[0].audio && !hayVozDelDispositivo())) return null;

  function alternar() {
    setError(null);
    if (estado.sonando) {
      lectorRef.current.pausar();
      return;
    }
    // Suena una sola cosa a la vez.
    for (const medio of document.querySelectorAll('audio, video')) medio.pause();
    lectorRef.current.escuchar();
  }

  const { sonando, parte, empezo } = estado;
  return (
    <section className="escuchar" aria-label="Escuchar esta página">
      <div className="escuchar__controles">
        <button type="button" className="button" onClick={alternar}>
          {sonando ? <PauseIcon /> : <PlayIcon />}
          {sonando ? 'Pausar' : empezo ? 'Seguir escuchando' : 'Escuchar esta página'}
        </button>
        {empezo && (
          <>
            {/* aria-disabled y no disabled: en los extremos, el foco no se pierde. */}
            <button type="button" className="button button--secondary" aria-disabled={parte === 0} onClick={() => parte > 0 && lectorRef.current.irA(parte - 1)}>
              Anterior <span className="visually-hidden">parte</span>
            </button>
            <button
              type="button"
              className="button button--secondary"
              aria-disabled={parte === segmentos.length - 1}
              onClick={() => parte < segmentos.length - 1 && lectorRef.current.irA(parte + 1)}
            >
              Siguiente <span className="visually-hidden">parte</span>
            </button>
            <p className="escuchar__parte">
              Parte {parte + 1} de {segmentos.length}
            </p>
          </>
        )}
      </div>
      {error && (
        <p className="field__error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
