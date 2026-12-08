import { useRef, useState } from 'react';
import { Link, useLoaderData, useRevalidator } from 'react-router';
import { api } from '../../api/client.js';
import { useAnnounce } from '../../a11y/Announcer.jsx';
import { useDocumentTitle } from '../../a11y/hooks.js';
import ConfirmDialog from '../../components/ConfirmDialog.jsx';
import { formatDate } from '../../lib/format.js';

const API_URL = import.meta.env.VITE_API_URL ?? '/api';
const ESTADO = { pendiente: 'Esperando revisión', aprobado: 'Aprobado: se ve en la obra', oculto: 'Oculto' };
const mb = (bytes) => (bytes / (1024 * 1024)).toLocaleString('es-UY', { maximumFractionDigits: 1 });

/**
 * Moderación de los videos en lengua de señas de «Escribamos entonces».
 * Ningún video se ve en la obra hasta que se aprueba acá. «Ocultar» lo saca de la
 * obra; «Eliminar» además libera espacio en la base (no se puede deshacer).
 */
export default function VideosAdminPage() {
  const { videos: inicial, meta } = useLoaderData();
  const [videos, setVideos] = useState(inicial);
  const [fuente, setFuente] = useState(inicial);
  const [ocupado, setOcupado] = useState(null);
  const [aEliminar, setAEliminar] = useState(null);
  const revalidator = useRevalidator();
  const announce = useAnnounce();
  const headingRef = useRef(null);
  const focoAlCerrar = useRef(null);
  useDocumentTitle('Videos · Panel');

  // Al actualizar la lista desde la API, se reemplaza la copia local.
  if (fuente !== inicial) {
    setFuente(inicial);
    setVideos(inicial);
  }

  async function cambiar(video, status) {
    if (ocupado) return;
    setOcupado(video.id);
    try {
      const { data } = await api(`/admin/videos/${video.id}`, { method: 'PATCH', body: { status } });
      setVideos((lista) => lista.map((v) => (v.id === data.id ? data : v)));
      announce(status === 'aprobado' ? 'Video aprobado: se va a ver en la obra.' : 'Video oculto.');
    } catch (err) {
      announce(`No se pudo cambiar el video. ${err.message}`, { assertive: true });
    } finally {
      setOcupado(null);
    }
  }

  async function eliminar() {
    if (ocupado) return;
    setOcupado(aEliminar.id);
    try {
      await api(`/admin/videos/${aEliminar.id}`, { method: 'DELETE' });
      setVideos((lista) => lista.filter((v) => v.id !== aEliminar.id));
      focoAlCerrar.current = headingRef.current;
      setAEliminar(null);
      announce('Video eliminado.');
      revalidator.revalidate();
    } catch (err) {
      setAEliminar(null);
      announce(`No se pudo eliminar el video. ${err.message}`, { assertive: true });
    } finally {
      setOcupado(null);
    }
  }

  const pendientes = videos.filter((v) => v.status === 'pendiente').length;
  const aprobados = videos.filter((v) => v.status === 'aprobado').length;

  return (
    <>
      <h1 tabIndex={-1} ref={headingRef}>
        Videos
      </h1>
      <p className="lead">
        Versos en lengua de señas enviados desde <Link to="/escribamos-entonces">Escribamos entonces</Link>. Ninguno se ve en la obra hasta que lo aprobás.
      </p>

      <div className="verses-admin__bar">
        <p className="results-count">
          {videos.length === 0
            ? 'Todavía no hay videos.'
            : `${pendientes} esperando revisión, ${aprobados} ${aprobados === 1 ? 'aprobado' : 'aprobados'}. Espacio usado: ${mb(meta.bytes)} de ${mb(meta.maxBytes)} MB.`}
        </p>
        <button type="button" className="button button--secondary button--small" onClick={() => revalidator.revalidate()}>
          {revalidator.state === 'loading' ? 'Actualizando…' : 'Actualizar lista'}
        </button>
      </div>

      {videos.length > 0 && (
        <ul className="videos-admin">
          {videos.map((v, i) => (
            <li key={v.id} className={`admin-item videos-admin__item${v.status === 'oculto' ? ' admin-item--muted' : ''}`}>
              <video
                className="videos-admin__video"
                src={`${API_URL}/admin/videos/${v.id}/archivo`}
                controls
                muted
                playsInline
                preload="metadata"
                aria-label={`Video ${videos.length - i}, recibido el ${formatDate(v.createdAt)}`}
              />
              <p className="post-meta">
                <time dateTime={v.createdAt}>{formatDate(v.createdAt)}</time>
                {v.duration ? ` · ${v.duration} s` : ''} · <strong>{ESTADO[v.status]}</strong>
              </p>
              <div className="button-group">
                {v.status !== 'aprobado' && (
                  <button type="button" className="button button--small" onClick={() => cambiar(v, 'aprobado')}>
                    {ocupado === v.id ? 'Guardando…' : 'Aprobar'}{' '}
                    <span className="visually-hidden">el video {videos.length - i}</span>
                  </button>
                )}
                {v.status !== 'oculto' && (
                  <button type="button" className="button button--secondary button--small" onClick={() => cambiar(v, 'oculto')}>
                    Ocultar <span className="visually-hidden">el video {videos.length - i}</span>
                  </button>
                )}
                <button type="button" className="button button--danger button--small" onClick={() => setAEliminar(v)}>
                  Eliminar <span className="visually-hidden">el video {videos.length - i}</span>
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <ConfirmDialog
        open={Boolean(aEliminar)}
        title="¿Eliminar este video?"
        confirmLabel="Sí, eliminar"
        busy={Boolean(ocupado)}
        returnFocusRef={focoAlCerrar}
        onConfirm={eliminar}
        onCancel={() => setAEliminar(null)}
      >
        <p>El video se borra y libera espacio. Esta acción no se puede deshacer. Si solo querés sacarlo de la obra, usá «Ocultar».</p>
      </ConfirmDialog>
    </>
  );
}
