import { useEffect, useRef, useState } from 'react';
import '@fontsource/caveat/latin-500.css';
import '../styles/obra.css';
import { DURACION_LSU_S, TITULO, VERSOS, enLectura, faseDelCiclo, versoEn } from '../obra/poema.js';
import { LectorColectivo } from '../obra/colectiva.js';
import { useVersos } from '../obra/useVersos.js';
import { cargarMotor, cargarQr, cargarSonido } from '../obra/cargar.js';

const TICK_MS = 250;
export const RUTA_ESCRIBAMOS = '/escribamos-entonces';
const TITULO_COLECTIVA = 'Poesía colectiva';

const prefiereMenosMovimiento = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/** Estado de «La forma de las cadenas» según el reloj. */
function leerReloj() {
  const fase = faseDelCiclo(Date.now());
  const lectura = enLectura(fase);
  const { indice, progreso } = versoEn(fase);
  return { fase, lectura, verso: indice, progreso };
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

/** Ícono del botón de sonido: parlante con ondas (encendido) o tachado (apagado). */
function IconoSonido({ encendido }) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
      <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" />
      {encendido ? (
        <path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      ) : (
        <path d="M16 9l5 6M21 9l-5 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      )}
    </svg>
  );
}

/**
 * «La forma de las cadenas».
 *   - "pagina" (/obra): dentro del sitio, con su encabezado.
 *   - "sala" (/sala): pantalla del museo; muro de versos y QR a la derecha.
 *
 * Ciclo de 5 minutos según el reloj: los primeros 76 s, «La forma de las cadenas» (voz
 * grabada, intérprete sin distorsión y versos sincronizados); el resto, la poesía
 * colectiva de «Escribamos entonces», verso por verso (dicha con la voz del dispositivo).
 * Cada verso aparece en cursiva sobre la imagen y en imprenta debajo, con su título.
 *
 * Sonido: encendido desde el inicio. Si el navegador lo bloquea hasta un gesto, empieza
 * con el primer toque o tecla de la persona en la página. Un botón chico lo apaga.
 */
export default function Obra({ modo = 'pagina' }) {
  const sala = modo === 'sala';

  const [reloj, setReloj] = useState(leerReloj);
  const [colectiva, setColectiva] = useState('');
  const [conHydra, setConHydra] = useState(false);
  // activo: suena. bloqueado: el navegador espera un gesto. apagado: la persona lo apagó.
  const [sonido, setSonido] = useState({ activo: false, bloqueado: false, apagado: false });
  const [qr, setQr] = useState(null);
  const { versos } = useVersos();

  const escenarioRef = useRef(null);
  const videoRef = useRef(null);
  const hydraRef = useRef(null);
  const botonSonidoRef = useRef(null);
  const moduloSonidoRef = useRef(null);
  const sonidoRef = useRef(null);
  const versosRef = useRef([]);
  const lectorRef = useRef(null);
  // Deja de esperar el primer gesto (cuando la persona ya usó el botón de sonido).
  const quitarEscuchaRef = useRef(() => {});
  // Objeto compartido con el motor (lo lee en cada cuadro, sin pasar por React).
  const estadoRef = useRef({ lectura: false, verso: -1, progreso: 0, colectiva: null });

  useEffect(() => {
    versosRef.current = versos.map((v) => v.text);
  }, [versos]);

  // Reloj: cada 250 ms. React solo se vuelve a dibujar cuando cambia el texto visible.
  useEffect(() => {
    lectorRef.current ??= new LectorColectivo();
    const id = setInterval(() => {
      const r = leerReloj();
      const lector = lectorRef.current;
      const voz = sonidoRef.current;
      let texto = '';
      if (r.lectura) {
        lector.pausar();
        estadoRef.current.colectiva = null;
      } else {
        const c = lector.actualizar(Date.now(), versosRef.current, voz?.sonando ? (t) => voz.decir(t) : null);
        estadoRef.current.colectiva = c;
        texto = c.texto;
      }
      Object.assign(estadoRef.current, { lectura: r.lectura, verso: r.verso, progreso: r.progreso });
      sincronizarVideo(videoRef.current, r);
      voz?.actualizar(r);
      setReloj((prev) => (prev.lectura === r.lectura && prev.verso === r.verso ? prev : r));
      setColectiva(texto);
    }, TICK_MS);
    return () => clearInterval(id);
  }, []);

  // Capas generativas (hydra + p5): se cargan aparte. Con "reducir movimiento", quietas.
  useEffect(() => {
    let cancelado = false;
    let motor = null;
    let redibujo = null;
    cargarMotor()
      .then(({ iniciarMotor }) =>
        iniciarMotor({ escenario: escenarioRef.current, video: videoRef.current, lienzoHydra: hydraRef.current, estado: estadoRef.current }),
      )
      .then((m) => {
        motor = m;
        if (cancelado) return m.destruir();
        setConHydra(m.conHydra);
        if (prefiereMenosMovimiento()) {
          m.pausar();
          // Imagen fija que se actualiza con cada verso.
          redibujo = setInterval(() => m.redibujar(), 1000);
        }
      })
      .catch((err) => console.warn('No se pudieron cargar las capas generativas:', err));
    return () => {
      cancelado = true;
      clearInterval(redibujo);
      motor?.destruir();
    };
  }, []);

  // Sonido: encendido desde el inicio.
  useEffect(() => {
    let cancelado = false;
    const eventos = ['pointerdown', 'keydown'];
    // Primer gesto en la página (que no sea el botón de sonido, que tiene su propio manejo).
    const alPrimerGesto = (event) => {
      if (botonSonidoRef.current?.contains(event.target)) return;
      quitarEscucha();
      sonidoRef.current?.iniciar().then((ok) => {
        if (!cancelado) setSonido((s) => ({ ...s, activo: ok, bloqueado: !ok }));
      });
    };
    const quitarEscucha = () => eventos.forEach((e) => document.removeEventListener(e, alPrimerGesto, true));
    quitarEscuchaRef.current = quitarEscucha;

    cargarSonido()
      .then(async (modulo) => {
        if (cancelado) return;
        moduloSonidoRef.current = modulo;
        sonidoRef.current = new modulo.Sonido();
        const ok = await sonidoRef.current.iniciar();
        if (cancelado) return;
        setSonido((s) => ({ ...s, activo: ok, bloqueado: !ok }));
        if (!ok) eventos.forEach((e) => document.addEventListener(e, alPrimerGesto, true));
      })
      .catch(() => {});
    return () => {
      cancelado = true;
      quitarEscucha();
      sonidoRef.current?.destruir();
      sonidoRef.current = null;
    };
  }, []);

  // QR y pantalla siempre encendida: solo en la sala.
  useEffect(() => {
    if (!sala) return undefined;
    let cancelado = false;
    cargarQr()
      .then(({ default: QRCode }) =>
        QRCode.toString(`${window.location.origin}${RUTA_ESCRIBAMOS}`, { type: 'svg', margin: 1, color: { dark: '#16122b', light: '#ffffff' } }),
      )
      .then((svg) => !cancelado && setQr(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`))
      .catch(() => {});
    let bloqueo = null;
    const pedirPantalla = () =>
      navigator.wakeLock
        ?.request('screen')
        .then((b) => (bloqueo = b))
        .catch(() => {});
    pedirPantalla();
    document.addEventListener('visibilitychange', pedirPantalla);
    return () => {
      cancelado = true;
      bloqueo?.release?.();
      document.removeEventListener('visibilitychange', pedirPantalla);
    };
  }, [sala]);

  async function encender() {
    quitarEscuchaRef.current();
    // Si se toca antes de que cargue el módulo (conexión lenta), se carga ahora.
    if (!moduloSonidoRef.current) moduloSonidoRef.current = await cargarSonido();
    sonidoRef.current ??= new moduloSonidoRef.current.Sonido();
    // play() se llama dentro del gesto de la persona: el navegador lo permite.
    const ok = await sonidoRef.current.iniciar();
    setSonido({ activo: ok, bloqueado: !ok, apagado: false });
  }

  function alternarSonido() {
    quitarEscuchaRef.current();
    if (sonido.activo) {
      sonidoRef.current?.detener();
      setSonido({ activo: false, bloqueado: false, apagado: true });
    } else {
      encender();
    }
  }

  const titulo = reloj.lectura ? TITULO : TITULO_COLECTIVA;
  const versoVisible = reloj.lectura ? (reloj.verso >= 0 ? VERSOS[reloj.verso].texto : '') : colectiva;
  const clase = `obra obra--${modo}${reloj.lectura ? ' obra--lectura' : ''}${conHydra ? ' obra--hydra' : ''}`;

  const botonSonido = (
    <button
      ref={botonSonidoRef}
      type="button"
      className="obra__sonido"
      aria-pressed={sonido.activo}
      onClick={alternarSonido}
      title={sonido.activo ? 'Apagar el sonido' : 'Encender el sonido'}
    >
      <IconoSonido encendido={sonido.activo} />
      <span className="visually-hidden">Sonido</span>
    </button>
  );

  const pieza = (
    <div className="obra__pieza">
      <div className="obra__encabezado">
        <div className="obra__titulos">
          {sala && (
            <>
              <h1 className="obra__sitio">Relatos al margen</h1>
              <div className="obra__regla" aria-hidden="true" />
            </>
          )}
          <p className="obra__laboratorio">Presentación del Laboratorio:</p>
          {sala ? (
            <p className="obra__tema">Cuerpo, relato y poesía</p>
          ) : (
            <h1 tabIndex={-1} className="obra__tema">
              Cuerpo, relato y poesía
            </h1>
          )}
        </div>
        {botonSonido}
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
        {/* En imprenta, debajo de la imagen: el título de lo que se lee y el verso de ese momento. */}
        <figcaption className="obra__pie-escenario">
          <span className="obra__poema-titulo">{titulo}</span>
          <span className="obra__subtitulo">{versoVisible || ' '}</span>
        </figcaption>
      </figure>

      {sala && sonido.bloqueado && !sonido.apagado && (
        <div className="obra__inicio">
          <button type="button" className="button" onClick={encender}>
            Iniciar la obra con sonido
          </button>
        </div>
      )}
    </div>
  );

  if (!sala) return <div className={clase}>{pieza}</div>;

  return (
    <div className={clase}>
      <main id="contenido" className="obra__main">
        {pieza}
        <aside className="obra__muro" aria-labelledby="muro-titulo">
          <h2 id="muro-titulo" className="obra__muro-titulo">
            Escribamos entonces
          </h2>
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
              <span className="obra__qr-url">
                {window.location.host}
                {RUTA_ESCRIBAMOS}
              </span>
            </p>
          </div>
        </aside>
      </main>
    </div>
  );
}
