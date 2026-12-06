import { useState } from 'react';
import { Link, useLoaderData, useRevalidator } from 'react-router';
import { api } from '../../api/client.js';
import { useAnnounce } from '../../a11y/Announcer.jsx';
import { useDocumentTitle } from '../../a11y/hooks.js';
import { formatDate } from '../../lib/format.js';

/**
 * Moderación de «Escribamos entonces». Ocultar saca el verso de todas las
 * pantallas (la página, la obra y la sala) en la próxima consulta, en menos de 5 s.
 * Nada se borra: un verso oculto se puede volver a mostrar.
 */
export default function VersesAdminPage() {
  const { verses: initial } = useLoaderData();
  const [verses, setVerses] = useState(initial);
  const [busy, setBusy] = useState(null);
  const revalidator = useRevalidator();
  const announce = useAnnounce();
  useDocumentTitle('Versos · Panel');

  // Al actualizar la lista desde la API, se reemplaza la copia local.
  const [source, setSource] = useState(initial);
  if (source !== initial) {
    setSource(initial);
    setVerses(initial);
  }

  async function toggle(verse) {
    if (busy) return;
    setBusy(verse.id);
    try {
      const { data } = await api(`/admin/verses/${verse.id}`, { method: 'PATCH', body: { hidden: !verse.hidden } });
      setVerses((list) => list.map((v) => (v.id === data.id ? data : v)));
      announce(data.hidden ? 'Se ocultó el verso. Deja de verse en unos segundos.' : 'El verso volvió a mostrarse.');
    } catch (err) {
      announce(`No se pudo cambiar el verso. ${err.message}`, { assertive: true });
    } finally {
      setBusy(null);
    }
  }

  const hidden = verses.filter((v) => v.hidden).length;

  return (
    <>
      <h1 tabIndex={-1}>Versos</h1>
      <p className="lead">
        Lo que se escribe en <Link to="/escribamos-entonces">Escribamos entonces</Link>. Ocultá un verso para sacarlo de la página, de la obra y
        de la pantalla de la sala.
      </p>

      <div className="verses-admin__bar">
        <p className="results-count">
          {verses.length === 0
            ? 'Todavía no hay versos.'
            : `${verses.length} ${verses.length === 1 ? 'verso' : 'versos'}, ${hidden} ${hidden === 1 ? 'oculto' : 'ocultos'}. Los más nuevos, primero.`}
        </p>
        <button type="button" className="button button--secondary button--small" onClick={() => revalidator.revalidate()}>
          {revalidator.state === 'loading' ? 'Actualizando…' : 'Actualizar lista'}
        </button>
      </div>

      {verses.length > 0 && (
        <ul className="admin-list">
          {verses.map((v) => (
            <li key={v.id} className={`admin-item${v.hidden ? ' admin-item--muted' : ''}`}>
              <p className="verses-admin__text">{v.text}</p>
              <p className="post-meta">
                <time dateTime={v.createdAt}>{formatDate(v.createdAt)}</time>
                {v.hidden && <> · <strong>Oculto</strong></>}
              </p>
              <button type="button" className="button button--secondary button--small" onClick={() => toggle(v)}>
                {busy === v.id ? 'Guardando…' : v.hidden ? 'Mostrar' : 'Ocultar'}{' '}
                <span className="visually-hidden">el verso «{v.text}»</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
