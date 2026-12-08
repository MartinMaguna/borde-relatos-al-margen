import { useRef, useState } from 'react';
import { api, ApiError } from '../api/client.js';
import { useAnnounce } from '../a11y/Announcer.jsx';
import { useDocumentTitle } from '../a11y/hooks.js';
import Honeypot from '../components/forms/Honeypot.jsx';
import GrabadorVideo from '../components/GrabadorVideo.jsx';
import { useTemaClaro, useVersos } from '../obra/useVersos.js';
import '../styles/obra.css';

export const VERSO_MIN = 3;
export const VERSO_MAX = 140;
// Lo mismo que rechaza el servidor; acá solo para avisar antes de enviar.
const ENLACE = /https?:\/\/|\bwww\s*\.|@\s*[\p{L}\d_]|\b[a-z0-9-]{2,}\s*\.\s*(com|net|org|uy|ar|io|me|ly|gl|co)\b/iu;

function validar(texto) {
  const limpio = texto.replace(/\s+/g, ' ').trim();
  if (!limpio) return 'Escribí tu verso';
  if (limpio.length < VERSO_MIN) return `El verso tiene que tener al menos ${VERSO_MIN} caracteres`;
  if (limpio.length > VERSO_MAX) return `El verso admite hasta ${VERSO_MAX} caracteres`;
  if (ENLACE.test(limpio)) return 'Los versos no pueden llevar enlaces, correos ni cuentas de redes';
  return null;
}

/**
 * Pieza 2 · «Escribamos entonces»: poesía colectiva, sin firma.
 * Los versos aparecen para todos (esta página, el margen de la obra y la sala).
 */
export default function EscribamosPage() {
  useTemaClaro();
  const [texto, setTexto] = useState('');
  const [error, setError] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const [propio, setPropio] = useState(null);
  const campoRef = useRef(null);
  const announce = useAnnounce();
  const { versos, cargado, error: errorCarga, agregar } = useVersos();
  useDocumentTitle(`${error ? 'Error: ' : ''}Escribamos entonces`);

  const restantes = VERSO_MAX - texto.length;

  function cambiar(event) {
    // Un verso va en una sola línea.
    const valor = event.target.value.replace(/[\r\n]+/g, ' ');
    setTexto(valor);
    if (error) setError(null);
    const quedan = VERSO_MAX - valor.length;
    if (quedan === 20) announce('Quedan 20 caracteres.');
    if (quedan === 0) announce(`Llegaste al máximo de ${VERSO_MAX} caracteres.`);
  }

  function mostrarError(mensaje) {
    setError(mensaje);
    campoRef.current?.focus();
  }

  async function enviar(event) {
    event.preventDefault();
    if (enviando) return;
    const problema = validar(texto);
    if (problema) return mostrarError(problema);
    setEnviando(true);
    const form = new FormData(event.currentTarget);
    try {
      const { data } = await api('/verses', { method: 'POST', body: { text: texto, website: String(form.get('website') ?? '') } });
      if (data.id) {
        agregar(data);
        setPropio(data.id);
      }
      setTexto('');
      setError(null);
      announce('Tu verso ya es parte del poema.');
      campoRef.current?.focus();
    } catch (err) {
      const mensaje = err instanceof ApiError ? (err.details?.[0]?.message ?? err.message) : 'No se pudo enviar el verso. Probá de nuevo.';
      mostrarError(mensaje);
    } finally {
      setEnviando(false);
    }
  }

  function alPresionarTecla(event) {
    // Enter envía (un verso es una línea); con Mayúscula no hace nada.
    if (event.key === 'Enter') {
      event.preventDefault();
      if (!event.shiftKey) event.currentTarget.form.requestSubmit();
    }
  }

  return (
    <div className="obra obra--escribamos">
      <main id="contenido" className="escribamos">
        <div className="escribamos__escribir">
          <h1 className="escribamos__titulo">Escribamos entonces</h1>
          <p className="escribamos__bajada">Poesía colectiva</p>
          <form className="escribamos__form" onSubmit={enviar} noValidate>
            <label htmlFor="campo-text" className="escribamos__consigna">
              Esta poesía necesita de tus versos.
            </label>
            {error && (
              <p id="campo-text-error" className="field__error">
                <span className="field__error-prefix">Error:</span> {error}
              </p>
            )}
            <textarea
              ref={campoRef}
              id="campo-text"
              name="text"
              className="field__input escribamos__campo"
              rows={3}
              maxLength={VERSO_MAX}
              value={texto}
              onChange={cambiar}
              onKeyDown={alPresionarTecla}
              aria-required="true"
              aria-invalid={error ? true : undefined}
              aria-describedby={`escribamos-contador${error ? ' campo-text-error' : ''}`}
              autoComplete="off"
            />
            <p id="escribamos-contador" className="escribamos__contador">
              {restantes} {restantes === 1 ? 'carácter' : 'caracteres'}{' '}
              <span className="visually-hidden">disponibles</span>
            </p>
            <Honeypot id="escribamos-website" />
            <button type="submit" className="button">
              {enviando ? 'Enviando…' : 'Enviar verso'}
            </button>
          </form>

          <GrabadorVideo />
        </div>

        <section className="escribamos__poema" aria-labelledby="poema-titulo">
          <h2 id="poema-titulo" className="escribamos__poema-titulo">
            El poema, hasta ahora
          </h2>
          {versos.length > 0 ? (
            <ol className="escribamos__versos">
              {versos.map((v) => (
                <li key={v.id} className={v.id === propio ? 'escribamos__verso--propio' : undefined}>
                  {v.text}
                </li>
              ))}
            </ol>
          ) : (
            cargado && <p className="escribamos__vacio">{errorCarga ? 'No pudimos traer los versos. Se vuelve a intentar en unos segundos.' : 'El primer verso puede ser el tuyo.'}</p>
          )}
        </section>
      </main>
    </div>
  );
}
