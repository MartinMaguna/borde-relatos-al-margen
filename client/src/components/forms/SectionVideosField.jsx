import { useRef, useState } from 'react';
import { Fieldset, TextField } from './fields.jsx';
import { APARTADO_DESTACADO, APARTADO_FORMULARIO, APARTADO_INSCRIPCION } from '../VideoLsu.jsx';
import SubirVideoLsu from './SubirVideoLsu.jsx';

/** Títulos (##, ###, ####) del texto en Markdown, para sugerirlos como apartados. */
function titulosDe(markdown = '') {
  return [...markdown.matchAll(/^#{2,4}\s+(.+?)\s*#*\s*$/gm)].map((m) => m[1]);
}

/** Lee del formulario los videos por apartado (las filas sin enlace se ignoran). */
export function sectionVideosFrom(form) {
  const videos = [];
  for (let i = 0; form.has(`sectionVideos.${i}.url`); i++) {
    const section = String(form.get(`sectionVideos.${i}.section`) ?? '').trim();
    const url = String(form.get(`sectionVideos.${i}.url`) ?? '').trim();
    if (url || section) videos.push({ section, url });
  }
  return videos;
}

let siguiente = 0;
const fila = (v = {}) => ({ id: `video-${siguiente++}`, section: v.section ?? '', url: v.url ?? '' });

/**
 * Videos en lengua de señas para cada apartado de la página: debajo de
 * «Información destacada», de un título del texto o del formulario.
 */
export default function SectionVideosField({ post, errors = {} }) {
  const [filas, setFilas] = useState(() => (post.sectionVideos ?? []).map(fila));
  const agregarRef = useRef(null);
  const sugerencias = [APARTADO_DESTACADO, APARTADO_INSCRIPCION, ...titulosDe(post.body), APARTADO_FORMULARIO];

  return (
    <Fieldset
      legend="Videos en lengua de señas por apartado"
      hint="Opcional. Cada video aparece debajo del apartado que elijas: «Información destacada», «Inscripción» (estado y fechas), un título del texto (por ejemplo, «Sobre la propuesta») o «Formulario de postulación». Podés subir el video (MP4 o WebM, hasta 40 MB) con «Subir video», o pegar un enlace de YouTube."
    >
      <datalist id="apartados-sugeridos">
        {sugerencias.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
      {filas.map((f, i) => (
        <div key={f.id} className="section-video-row">
          <TextField
            name={`sectionVideos.${i}.section`}
            label={`Apartado del video ${i + 1}`}
            list="apartados-sugeridos"
            defaultValue={f.section}
            error={errors[`sectionVideos.${i}.section`]}
          />
          <div>
            <TextField
              name={`sectionVideos.${i}.url`}
              label={`Enlace del video ${i + 1}`}
              spellCheck={false}
              defaultValue={f.url}
              error={errors[`sectionVideos.${i}.url`]}
            />
            <SubirVideoLsu campo={`sectionVideos.${i}.url`} etiqueta={`para el video ${i + 1}`} />
          </div>
          <button
            type="button"
            className="button button--danger button--small"
            onClick={() => {
              setFilas((prev) => prev.filter((x) => x.id !== f.id));
              agregarRef.current?.focus();
            }}
          >
            Quitar <span className="visually-hidden">{`el video ${i + 1}`}</span>
          </button>
        </div>
      ))}
      <button ref={agregarRef} type="button" className="button button--secondary" onClick={() => setFilas((prev) => [...prev, fila()])}>
        Agregar un video
      </button>
    </Fieldset>
  );
}
