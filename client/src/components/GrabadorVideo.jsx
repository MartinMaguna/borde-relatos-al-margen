import { useEffect, useRef, useState } from 'react';
import { useAnnounce } from '../a11y/Announcer.jsx';

const API_URL = import.meta.env.VITE_API_URL ?? '/api';
export const VIDEO_SEGUNDOS = 10;
const MAX_BYTES = 3 * 1024 * 1024; // el mismo tope que el servidor

/**
 * Calidad baja a propósito: alcanza para ver manos y cara en lengua de señas y deja
 * cada video en unos 600 KB (10 s). Sin audio: en lengua de señas no hace falta y
 * así el video pesa menos y no se graba lo que se dice alrededor.
 */
const CAMARA = {
  audio: false,
  video: { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 640 }, frameRate: { ideal: 24, max: 24 } },
};
const BITS_POR_SEGUNDO = 500_000;
// MP4 primero (lo reproducen todos los navegadores, también iPhone); si no, WebM.
const TIPOS = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];

const puedeGrabar = () => typeof window !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia) && typeof window.MediaRecorder === 'function';

function tipoDeGrabacion() {
  return TIPOS.find((t) => window.MediaRecorder.isTypeSupported?.(t)) ?? '';
}

/**
 * Grabar y enviar un verso en lengua de señas, de hasta 10 segundos, con la cámara del
 * celular. Pasos: abrir la cámara → grabar (se detiene sola a los 10 s) → revisar →
 * enviar. El video no se muestra hasta que el equipo lo aprueba.
 */
export default function GrabadorVideo() {
  const announce = useAnnounce();
  const [paso, setPaso] = useState('inicial'); // inicial · camara · grabando · revision · enviando · enviado
  const [error, setError] = useState(null);
  const [quedan, setQuedan] = useState(VIDEO_SEGUNDOS);
  const [grabacion, setGrabacion] = useState(null); // { url, blob, tipo, duracion }
  const vivoRef = useRef(null);
  const flujoRef = useRef(null);
  const grabadorRef = useRef(null);
  const temporizadorRef = useRef(null);
  const accionRef = useRef(null);
  const primerPaso = useRef(true);

  const cerrarCamara = () => {
    flujoRef.current?.getTracks().forEach((t) => t.stop());
    flujoRef.current = null;
  };

  // Al salir de la página: cámara apagada y sin temporizadores.
  useEffect(
    () => () => {
      clearInterval(temporizadorRef.current);
      cerrarCamara();
    },
    [],
  );

  // La vista previa en vivo.
  useEffect(() => {
    if ((paso === 'camara' || paso === 'grabando') && vivoRef.current && flujoRef.current && vivoRef.current.srcObject !== flujoRef.current) {
      vivoRef.current.srcObject = flujoRef.current;
      vivoRef.current.play?.()?.catch?.(() => {});
    }
  }, [paso]);

  // El foco va a la acción principal de cada paso (teclado y lector de pantalla).
  useEffect(() => {
    if (primerPaso.current) {
      primerPaso.current = false;
      return;
    }
    accionRef.current?.focus();
  }, [paso]);

  // La URL de la grabación se libera al descartarla.
  useEffect(() => () => grabacion && URL.revokeObjectURL(grabacion.url), [grabacion]);

  if (!puedeGrabar()) {
    return (
      <section className="grabador" aria-labelledby="grabador-titulo">
        <h2 id="grabador-titulo" className="grabador__titulo">
          Tu verso en lengua de señas
        </h2>
        <p className="grabador__texto">Este navegador no permite grabar video desde la página. Podés escribir tu verso, o probar desde otro navegador.</p>
      </section>
    );
  }

  async function abrirCamara() {
    setError(null);
    try {
      flujoRef.current = await navigator.mediaDevices.getUserMedia(CAMARA);
      setPaso('camara');
    } catch (err) {
      setError(
        err?.name === 'NotAllowedError'
          ? 'No se pudo usar la cámara porque no se dio el permiso. Podés darlo desde la configuración del navegador.'
          : 'No se pudo abrir la cámara. Probá de nuevo o escribí tu verso.',
      );
    }
  }

  function grabar() {
    const tipo = tipoDeGrabacion();
    const partes = [];
    let grabador;
    try {
      grabador = new MediaRecorder(flujoRef.current, { ...(tipo && { mimeType: tipo }), videoBitsPerSecond: BITS_POR_SEGUNDO });
    } catch {
      setError('No se pudo empezar a grabar. Probá de nuevo.');
      return;
    }
    const inicio = Date.now();
    grabador.ondataavailable = (e) => e.data?.size && partes.push(e.data);
    grabador.onstop = () => {
      clearInterval(temporizadorRef.current);
      cerrarCamara();
      const duracion = Math.min(VIDEO_SEGUNDOS, (Date.now() - inicio) / 1000);
      const tipoFinal = (grabador.mimeType || tipo || 'video/webm').split(';')[0];
      const blob = new Blob(partes, { type: tipoFinal });
      if (blob.size > MAX_BYTES) {
        setError('El video quedó muy pesado para enviarlo. Grabalo de nuevo.');
        setPaso('inicial');
        return;
      }
      setGrabacion({ url: URL.createObjectURL(blob), blob, tipo: tipoFinal, duracion });
      setPaso('revision');
      announce('Listo. Revisá tu video antes de enviarlo.');
    };
    grabadorRef.current = grabador;
    grabador.start();
    setQuedan(VIDEO_SEGUNDOS);
    setPaso('grabando');
    announce(`Grabando. Tenés ${VIDEO_SEGUNDOS} segundos.`);
    temporizadorRef.current = setInterval(() => {
      const resto = Math.max(0, Math.ceil(VIDEO_SEGUNDOS - (Date.now() - inicio) / 1000));
      setQuedan(resto);
      if (resto === 0 && grabador.state === 'recording') grabador.stop();
    }, 250);
  }

  function detener() {
    if (grabadorRef.current?.state === 'recording') grabadorRef.current.stop();
  }

  function descartar() {
    cerrarCamara();
    setGrabacion(null);
    setError(null);
    setPaso('inicial');
  }

  async function enviar() {
    if (!grabacion || paso === 'enviando') return;
    setPaso('enviando');
    setError(null);
    try {
      const res = await fetch(`${API_URL}/videos`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': grabacion.tipo, 'X-Duracion': grabacion.duracion.toFixed(1) },
        body: grabacion.blob,
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message ?? 'No se pudo enviar el video. Probá de nuevo.');
      setGrabacion(null);
      setPaso('enviado');
      announce('Tu video llegó. Se va a ver en la obra cuando el equipo lo revise.');
    } catch (err) {
      setError(err.message || 'No se pudo enviar el video. Probá de nuevo.');
      setPaso('revision');
    }
  }

  return (
    <section className="grabador" aria-labelledby="grabador-titulo">
      <h2 id="grabador-titulo" className="grabador__titulo">
        Tu verso en lengua de señas
      </h2>
      <p className="grabador__texto">
        Grabá un video de hasta {VIDEO_SEGUNDOS} segundos con la cámara. Se graba sin sonido. Antes de mostrarse en la obra, el equipo lo revisa.
      </p>

      {error && (
        <p className="field__error" role="alert">
          <span className="field__error-prefix">Error:</span> {error}
        </p>
      )}

      {(paso === 'camara' || paso === 'grabando') && (
        <div className="grabador__visor">
          <video ref={vivoRef} className="grabador__vivo" muted playsInline autoPlay aria-label="Vista de la cámara" />
          {paso === 'grabando' && (
            <p className="grabador__contador" aria-hidden="true">
              <span className="grabador__punto" /> {quedan} s
            </p>
          )}
        </div>
      )}

      {paso === 'revision' && grabacion && (
        <video className="grabador__revision" src={grabacion.url} controls muted playsInline aria-label="Tu video grabado (sin sonido)" />
      )}

      {paso === 'enviado' && <p className="notice notice--success">Tu video llegó. Se va a ver en la obra cuando el equipo lo revise.</p>}

      <div className="button-group">
        {(paso === 'inicial' || paso === 'enviado') && (
          <button ref={accionRef} type="button" className="button" onClick={abrirCamara}>
            {paso === 'enviado' ? 'Grabar otro video' : 'Abrir la cámara'}
          </button>
        )}
        {paso === 'camara' && (
          <>
            <button ref={accionRef} type="button" className="button" onClick={grabar}>
              Empezar a grabar
            </button>
            <button type="button" className="button button--secondary" onClick={descartar}>
              Cerrar la cámara
            </button>
          </>
        )}
        {paso === 'grabando' && (
          <button ref={accionRef} type="button" className="button" onClick={detener}>
            Detener <span className="visually-hidden">(quedan {quedan} segundos)</span>
          </button>
        )}
        {(paso === 'revision' || paso === 'enviando') && (
          <>
            <button ref={accionRef} type="button" className="button" onClick={enviar}>
              {paso === 'enviando' ? 'Enviando…' : 'Enviar video'}
            </button>
            <button
              type="button"
              className="button button--secondary"
              onClick={() => {
                descartar();
                abrirCamara();
              }}
            >
              Grabar de nuevo
            </button>
          </>
        )}
      </div>
    </section>
  );
}
