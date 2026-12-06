import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import '@fontsource/caveat/latin-500.css';
import '../styles/obra.css';
import { useDocumentTitle } from '../a11y/hooks.js';
import { DURACION_LSU_S, TITULO, VERSOS, enLectura, faseDelCiclo, horaCorta, proximaLectura, versoEn } from '../obra/poema.js';
import { useTemaClaro, useVersos } from '../obra/useVersos.js';
import { cargarMotor, cargarQr, cargarSonido } from '../obra/cargar.js';

const TICK_MS = 250;
const RUTA_ESCRIBAMOS = '/escribamos-entonces';

const prefiereMenosMovimiento = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/** Estado de la obra según el reloj, recalculado cada 250 ms. */
function leerReloj() {
  const ahora = Date.now();
  const fase = faseDelCiclo(ahora);
  const lectura = enLectura(fase);
  const { indice, progreso } = versoEn(fase);
  return { fase, lectura, verso: indice, progreso, proxima: horaCorta(proximaLectura(ahora)) };
}

/** Lleva el video LSU al punto de la lectura (sin distorsión) o lo deja en bucle (con distorsión). */
function sincronizarVideo(video, { lectura, fase }) {
  if (!video || video.readyState < 1) return;
  if (lectura) {
    video.loop = false;
    const destino = Math.min(fase, DURACION_LSU_S - 0.05);
    if (Math.abs(video.currentTime - destino) > 0.6) video.currentTime = destino;
    if (fase < DURACION_LSU_S) {
      if (video.paused) video.play()?.catch?.(() => {});
    } else if (!video.paused) {
      video.pause(); // la intérprete terminó: último cuadro hasta el final de la lectura
    }
  } else {
    video.loop = true;
    if (video.paused) video.play()?.catch?.(() => {});
  }
}

/**
 * Pieza 1 · «La forma de las cadenas». Sin cabecera ni pie del sitio.
 * En la sala (?sala=1): muro de versos y QR a la derecha, y sonido.
 * En el celular: solo imagen (no se descarga audio).
 */
export default function ObraPage() {
  const [params] = useSearchParams();
  const sala = params.get('sala') === '1';
  useTemaClaro();
  useDocumentTitle(sala ? `${TITULO} · Sala` : TITULO);

  const [reloj, setReloj] = useState(leerReloj);
  const [pausado, setPausado] = useState(prefiereMenosMovimiento);
  const [conHydra, setConHydra] = useState(false);
  const [sonido, setSonido] = useState({ listo: false, bloqueado: false, silenciado: false, volumen: 80 });
  const [qr, setQr] = useState(null);
  const { versos } = useVersos();

  const escenarioRef = useRef(null);
  const videoRef = useRef(null);
  const hydraRef = useRef(null);
  const motorRef = useRef(null);
  const sonidoRef = useRef(null);
  // Objeto compartido con el motor (lo lee en cada cuadro, sin pasar por React).
  const estadoRef = useRef({ lectura: false, verso: -1, progreso: 0, colectivos: [] });
  const pausadoRef = useRef(pausado);

  // Los versos colectivos más recientes, para el margen de la obra.
  useEffect(() => {
    estadoRef.current.colectivos = versos.slice(-8).map((v) => v.text);
  }, [versos]);

  // Reloj: cada 250 ms. React solo se vuelve a dibujar cuando cambia algo visible.
  useEffect(() => {
    const id = setInterval(() => {
      const r = leerReloj();
      Object.assign(estadoRef.current, { lectura: r.lectura, verso: r.verso, progreso: r.progreso });
      sincronizarVideo(videoRef.current, r);
      sonidoRef.current?.actualizar(r);
      setReloj((prev) => (prev.lectura === r.lectura && prev.verso === r.verso && prev.proxima === r.proxima ? prev : r));
    }, TICK_MS);
    return () => clearInterval(id);
  }, []);

  // Con el movimiento en pausa, la imagen se actualiza solo al cambiar de verso.
  useEffect(() => {
    if (pausado) motorRef.current?.redibujar();
  }, [pausado, reloj.verso, reloj.lectura]);

  // Capas generativas (hydra + p5): se cargan aparte, solo en esta página.
  useEffect(() => {
    let cancelado = false;
    let motor = null;
    cargarMotor()
      .then(({ iniciarMotor }) =>
        iniciarMotor({ escenario: escenarioRef.current, video: videoRef.current, lienzoHydra: hydraRef.current, estado: estadoRef.current }),
      )
      .then((m) => {
        motor = m;
        if (cancelado) return m.destruir();
        motorRef.current = m;
        if (pausadoRef.current) m.pausar();
        setConHydra(m.conHydra);
      })
      .catch((err) => console.warn('No se pudieron cargar las capas generativas:', err));
    return () => {
      cancelado = true;
      motor?.destruir();
      motorRef.current = null;
    };
  }, []);

  useEffect(() => {
    pausadoRef.current = pausado;
    if (pausado) motorRef.current?.pausar();
    else motorRef.current?.reanudar();
  }, [pausado]);

  // Sonido y QR: solo en la sala.
  useEffect(() => {
    if (!sala) return undefined;
    let cancelado = false;
    let instancia = null;
    cargarSonido().then(async ({ Sonido }) => {
      if (cancelado) return;
      instancia = new Sonido();
      sonidoRef.current = instancia;
      const arranco = await instancia.iniciar();
      if (!cancelado) setSonido((s) => ({ ...s, listo: arranco, bloqueado: !arranco }));
    });
    cargarQr().then(({ default: QRCode }) =>
      QRCode.toString(`${window.location.origin}${RUTA_ESCRIBAMOS}`, { type: 'svg', margin: 1, color: { dark: '#16122b', light: '#ffffff' } }),
    ).then((svg) => !cancelado && setQr(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`))
      .catch(() => {});
    // La pantalla de la sala no se apaga sola.
    let bloqueo = null;
    const pedirPantalla = () => navigator.wakeLock?.request('screen').then((b) => (bloqueo = b)).catch(() => {});
    pedirPantalla();
    document.addEventListener('visibilitychange', pedirPantalla);
    return () => {
      cancelado = true;
      instancia?.destruir();
      sonidoRef.current = null;
      bloqueo?.release?.();
      document.removeEventListener('visibilitychange', pedirPantalla);
    };
  }, [sala]);

  async function iniciarConSonido() {
    const arranco = await sonidoRef.current?.iniciar();
    setSonido((s) => ({ ...s, listo: Boolean(arranco), bloqueado: !arranco }));
  }

  function alternarSonido() {
    if (!sonidoRef.current?.sonando) {
      iniciarConSonido();
      return;
    }
    const silenciado = !sonido.silenciado;
    sonidoRef.current?.setSilenciado(silenciado);
    setSonido((s) => ({ ...s, silenciado }));
  }

  function cambiarVolumen(event) {
    const volumen = Number(event.target.value);
    sonidoRef.current?.setVolumen(volumen / 100);
    setSonido((s) => ({ ...s, volumen }));
  }

  const versoActual = reloj.lectura && reloj.verso >= 0 ? VERSOS[reloj.verso].texto : null;
  const estadoTexto = reloj.lectura ? 'Lectura del poema en curso' : `Próxima lectura a las ${reloj.proxima}`;

  return (
    <div className={`obra${sala ? ' obra--sala' : ''}${reloj.lectura ? ' obra--lectura' : ''}${conHydra ? ' obra--hydra' : ''}`}>
      <main id="contenido" className="obra__main">
        <div className="obra__pieza">
          <div className="obra__encabezado">
            <div className="obra__titulos">
              <h1 className="obra__sitio">Relatos al margen</h1>
              <div className="obra__regla" aria-hidden="true" />
              <p className="obra__laboratorio">Presentación del Laboratorio:</p>
              <p className="obra__tema">Cuerpo, relato y poesía</p>
            </div>
            <div className="obra__controles">
              {sala && (
                <>
                  <button type="button" className="obra__boton" aria-pressed={!sonido.silenciado} onClick={alternarSonido}>
                    Sonido
                  </button>
                  <label className="obra__volumen">
                    <span>Volumen</span>
                    <input type="range" min="0" max="100" step="5" value={sonido.volumen} onChange={cambiarVolumen} />
                  </label>
                </>
              )}
              <button type="button" className="obra__boton" aria-pressed={pausado} onClick={() => setPausado((p) => !p)}>
                Pausar movimiento
              </button>
            </div>
          </div>

          <figure className="obra__escenario">
            <div className="obra__lienzo">
            <div className="obra__foto">
              <video
                ref={videoRef}
                className="obra__video"
                src="/instalacion/lsu.mp4"
                muted
                playsInline
                autoPlay
                loop
                preload="auto"
                aria-label="Intérprete en Lengua de Señas Uruguaya"
              />
              <canvas ref={hydraRef} className="obra__hydra" aria-hidden="true" />
              <span className="obra__marco" aria-hidden="true" />
            </div>
            <div ref={escenarioRef} className="obra__p5" aria-hidden="true" />
            </div>
            <figcaption className="obra__pie-escenario">
              <span className="obra__poema-titulo">{TITULO}</span>
              <span className="obra__estado">{estadoTexto}</span>
              <span className="obra__subtitulo">{versoActual ?? ' '}</span>
            </figcaption>
          </figure>

          {!sala && (
            <>
              <details className="obra__poema">
                <summary>Leer el poema</summary>
                <h2>{TITULO}</h2>
                <p>
                  {VERSOS.map((v, i) => (
                    <span key={v.t}>
                      {v.texto}
                      {i < VERSOS.length - 1 && <br />}
                    </span>
                  ))}
                </p>
              </details>
              <p className="obra__enlace">
                <Link to={RUTA_ESCRIBAMOS}>Escribamos entonces</Link>
              </p>
            </>
          )}

          {sala && sonido.bloqueado && (
            <div className="obra__inicio">
              <button type="button" className="button" onClick={iniciarConSonido}>
                Iniciar la obra con sonido
              </button>
            </div>
          )}
        </div>

        {sala && (
          <aside className="obra__muro" aria-labelledby="muro-titulo">
            <h2 id="muro-titulo" className="obra__muro-titulo">Escribamos entonces</h2>
            <p className="obra__muro-bajada">Poesía colectiva</p>
            <ol className="obra__muro-versos">
              {versos.map((v) => (
                <li key={v.id}>{v.text}</li>
              ))}
            </ol>
            <div className="obra__qr">
              {qr && <img src={qr} alt="Código QR hacia Escribamos entonces" width="160" height="160" />}
              <p>
                Escaneá y sumá tu verso
                <br />
                <span className="obra__qr-url">{window.location.host}{RUTA_ESCRIBAMOS}</span>
              </p>
            </div>
          </aside>
        )}
      </main>
    </div>
  );
}
