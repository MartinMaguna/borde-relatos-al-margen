import { useRef, useState } from 'react';
import { Link, useLoaderData, useRevalidator } from 'react-router';
import { api } from '../../api/client.js';
import { useAnnounce } from '../../a11y/Announcer.jsx';
import { useDocumentTitle } from '../../a11y/hooks.js';
import ConfirmDialog from '../../components/ConfirmDialog.jsx';
import { formatDate } from '../../lib/format.js';

/**
 * Moderación de «Escribamos entonces». Ocultar saca el verso de todas las
 * pantallas (la página, la obra y la sala) en la próxima consulta, en menos de 5 s.
 * Nada se borra: un verso oculto se puede volver a mostrar.
 * «Vaciar el poema» oculta todos los versos visibles: el poema vuelve a cero.
 */
export default function VersesAdminPage() {
  const { verses: initial } = useLoaderData();
  const [verses, setVerses] = useState(initial);
  const [busy, setBusy] = useState(null);
  const revalidator = useRevalidator();
  const announce = useAnnounce();
  const [confirmar, setConfirmar] = useState(false);
  const [vaciando, setVaciando] = useState(false);
  const headingRef = useRef(null);
  const focoAlCerrar = useRef(null);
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

  async function vaciar() {
    if (vaciando) return;
    setVaciando(true);
    try {
      const { data } = await api('/admin/verses/vaciar', { method: 'POST' });
      setVerses((list) => list.map((v) => ({ ...v, hidden: true })));
      focoAlCerrar.current = headingRef.current;
      setConfirmar(false);
      announce(
        data.hidden === 0
          ? 'El poema ya estaba vacío.'
          : `El poema quedó en cero: se ocultaron ${data.hidden} ${data.hidden === 1 ? 'verso' : 'versos'}. Dejan de verse en unos segundos.`,
      );
    } catch (err) {
      setConfirmar(false);
      announce(`No se pudo vaciar el poema. ${err.message}`, { assertive: true });
    } finally {
      setVaciando(false);
    }
  }

  const hidden = verses.filter((v) => v.hidden).length;
  const visibles = verses.length - hidden;

  return (
    <>
      <h1 tabIndex={-1} ref={headingRef}>
        Versos
      </h1>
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
        <span className="button-group">
          <button type="button" className="button button--secondary button--small" onClick={() => revalidator.revalidate()}>
            {revalidator.state === 'loading' ? 'Actualizando…' : 'Actualizar lista'}
          </button>
          {visibles > 0 && (
            <button type="button" className="button button--danger button--small" onClick={() => setConfirmar(true)}>
              Vaciar el poema
            </button>
          )}
        </span>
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

      <ConfirmDialog
        open={confirmar}
        title="¿Vaciar el poema?"
        confirmLabel="Sí, vaciar el poema"
        busy={vaciando}
        returnFocusRef={focoAlCerrar}
        onConfirm={vaciar}
        onCancel={() => setConfirmar(false)}
      >
        <p>
          Se ocultan los {visibles} {visibles === 1 ? 'verso visible' : 'versos visibles'}: el poema vuelve a cero en la página, en la obra y en la
          sala. No se borra nada; cualquier verso se puede volver a mostrar desde esta lista.
        </p>
      </ConfirmDialog>
    </>
  );
}
