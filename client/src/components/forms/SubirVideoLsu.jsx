import { useRef, useState } from 'react';
import { api } from '../../api/client.js';
import { useAnnounce } from '../../a11y/Announcer.jsx';
import { fieldId } from './fields.jsx';

export const LSU_MAX_MB = 40;

/** Tipo del archivo: algunos sistemas no lo informan, entonces se deduce de la extensión. */
function tipoDe(file) {
  if (file.type === 'video/mp4' || file.type === 'video/webm') return file.type;
  if (!file.type && /\.mp4$/i.test(file.name)) return 'video/mp4';
  if (!file.type && /\.webm$/i.test(file.name)) return 'video/webm';
  return null;
}

/**
 * Sube un video al sitio en partes (Vercel no acepta envíos de más de 4,5 MB) y
 * devuelve su dirección. `alAvanzar(fraccion)` informa el progreso.
 */
export async function subirVideoLsu(file, alAvanzar = () => {}) {
  const mime = tipoDe(file);
  if (!mime) throw new Error('El video tiene que ser MP4 o WebM. Si lo grabaste con un iPhone (.mov), exportalo como MP4.');
  if (file.size > LSU_MAX_MB * 1024 * 1024) throw new Error(`El video pesa más de ${LSU_MAX_MB} MB. Achicalo antes de subirlo.`);
  const { data } = await api('/admin/lsu-videos', { method: 'POST', body: { name: file.name, mime, size: file.size } });
  for (let n = 0; n < data.partes; n++) {
    const parte = file.slice(n * data.parteBytes, (n + 1) * data.parteBytes);
    // Una parte reintenta una vez si falla la conexión.
    try {
      await api(`/admin/lsu-videos/${data.id}/partes/${n}`, { method: 'PUT', body: parte, timeoutMs: 120_000 });
    } catch {
      await api(`/admin/lsu-videos/${data.id}/partes/${n}`, { method: 'PUT', body: parte, timeoutMs: 120_000 });
    }
    alAvanzar((n + 1) / data.partes);
  }
  const { data: listo } = await api(`/admin/lsu-videos/${data.id}/listo`, { method: 'POST', timeoutMs: 60_000 });
  return listo.url;
}

/**
 * Botón «Subir video» junto a un campo de enlace: elige un archivo, lo sube y
 * escribe su dirección en el campo `campo` (por su name). El progreso y el
 * resultado se leen en pantalla y se anuncian al lector.
 */
export default function SubirVideoLsu({ campo, etiqueta }) {
  const inputRef = useRef(null);
  const [estado, setEstado] = useState({ tipo: 'quieto' });
  const announce = useAnnounce();

  async function elegido(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setEstado({ tipo: 'subiendo', pct: 0 });
    announce(`Subiendo ${file.name}…`);
    try {
      const url = await subirVideoLsu(file, (f) => setEstado({ tipo: 'subiendo', pct: Math.round(f * 100) }));
      const input = document.getElementById(fieldId(campo));
      if (input) input.value = url;
      setEstado({ tipo: 'listo', nombre: file.name });
      announce(`Se subió ${file.name}. Guardá la publicación para que aparezca.`);
    } catch (err) {
      // El mensaje tiene role="alert": el lector lo anuncia solo.
      setEstado({ tipo: 'error', mensaje: `No se pudo subir el video. ${err.message}` });
    }
  }

  return (
    <div className="subir-video">
      <input
        ref={inputRef}
        type="file"
        accept="video/mp4,video/webm,.mp4,.webm"
        className="visually-hidden"
        tabIndex={-1}
        aria-hidden="true"
        onChange={elegido}
      />
      <button
        type="button"
        className="button button--secondary button--small"
        disabled={estado.tipo === 'subiendo'}
        onClick={() => inputRef.current?.click()}
      >
        {estado.tipo === 'subiendo' ? `Subiendo… ${estado.pct} %` : 'Subir video'}
        <span className="visually-hidden"> {etiqueta}</span>
      </button>
      {estado.tipo === 'listo' && <p className="field__hint">Listo: se subió «{estado.nombre}». Guardá la publicación para que aparezca.</p>}
      {estado.tipo === 'error' && (
        <p className="field__error" role="alert">
          {estado.mensaje}
        </p>
      )}
    </div>
  );
}
