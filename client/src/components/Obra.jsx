import { useEffect, useRef, useState } from 'react';
import '@fontsource/caveat/latin-500.css';
import '../styles/obra.css';
import { DURACION_LSU_S, LIMITE_ESCRITA_S, TITULO, VERSOS, enLectura, faseDeLectura, faseDelCiclo, versoEn, versoEnGrabacion } from '../obra/poema.js';
import { LectorColectivo, SIN_VERSOS } from '../obra/colectiva.js';
import { ReproductorVideos } from '../obra/videosColectivos.js';
import { useVersos, useVideos } from '../obra/useVersos.js';
import { cargarMotor, cargarQr, cargarSonido } from '../obra/cargar.js';

// Cada 100 ms: el texto cambia a tiempo con la voz (React solo redibuja si cambió algo).
const TICK_MS = 100;
export const RUTA_ESCRIBAMOS = '/escribamos-entonces';
const TITULOS = {
  forma: TITULO,
  escrita: 'Poesía colectiva',
  videos: 'Poesía colectiva en lengua de señas',
  reposo: 'Poesía colectiva',
};

const prefiereMenosMovimiento = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/** Estado de «La forma de las cadenas» según el reloj. */
function leerReloj() {
  const fase = faseDelCiclo(Date.now());
  const lectura = enLectura(fase);
  const { indice, progreso } = versoEn(fase);
  return { fase, faseLectura: faseDeLectura(fase), lectura, verso: indice, progreso };
}

/**
 * Video de la intérprete: sincronizado con la voz durante «La forma de las cadenas»;
 * en bucle (y distorsionado por hydra) en la poesía escrita; en pausa con los videos del público.
 */
function sincronizarInterprete(video, momento, faseLectura) {
  if (!video || video.readyState < 1) return;
  if (momento === 'videos') {
    if (!video.paused) video.pause();
    return;
  }
  if (momento === 'forma') {
    video.loop = false;
    const destino = Math.min(Math.max(0, faseLectura), DURACION_LSU_S - 0.05);
    if (Math.abs(video.currentTime - destino) > 0.6) video.currentTime = destino;
    if (faseLectura < DURACION_LSU_S) {
      if (video.paused) video.play()?.catch?.(() => {});
    } else if (!video.paused) {
      video.pause(); // la intérprete terminó: último cuadro hasta el final de la lectura
    }
    return;
  }
  video.loop = true;
  if (video.paused) video.play()?.catch?.(() => {});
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
 *   - "sala" (/sala): la pantalla del museo con el sonido; la obra sola, centrada.
 *   - "monitor" (/monitor): otra pantalla, sin sonido: la obra y, a la derecha, el muro
 *     «Escribamos entonces» (versos y QR). Las dos siguen el mismo reloj.
 *
 * Ciclo de 5 minutos según el reloj, en tres momentos:
 *   1. "escrita": la poesía colectiva, verso por verso, dicha con la voz del dispositivo.
 *   2. "videos": los videos en lengua de señas del público (aprobados), con música.
 *   3. "forma": «La forma de las cadenas», el final del ciclo: lo que dura el video de la
 *      intérprete (la voz y los versos, en sus primeros 76 s).
 * Si hay videos, la poesía escrita se corta a los 100 s para dejarles lugar. Cuando
 * terminan los dos, queda "reposo" (música y la imagen distorsionada) hasta la lectura.
 *
 * Sonido: encendido desde el inicio. Si el navegador lo bloquea hasta un gesto, empieza
 * con el primer toque o tecla de la persona en la página. Un botón chico lo apaga.
 */
export default function Obra({ modo = 'pagina' }) {
  const sala = modo === 'sala';
  const monitor = modo === 'monitor';
  const suelta = sala || monitor; // pantalla completa, sin el encabezado del sitio
  const conSonido = !monitor;

  const [reloj, setReloj] = useState(leerReloj);
  const [momento, setMomento] = useState('escrita');
  const [colectiva, setColectiva] = useState('');
  const [conHydra, setConHydra] = useState(false);
  // activo: suena. bloqueado: el navegador espera un gesto. apagado: la persona lo apagó.
  const [sonido, setSonido] = useState({ activo: false, bloqueado: false, apagado: false });
  const [qr, setQr] = useState(null);
  const { versos } = useVersos();
  const videos = useVideos();

  const escenarioRef = useRef(null);
  const videoRef = useRef(null);
  const videoColectivoRef = useRef(null);
  const hydraRef = useRef(null);
  const botonSonidoRef = useRef(null);
  const moduloSonidoRef = useRef(null);
  const sonidoRef = useRef(null);
  const versosRef = useRef([]);
  const videosRef = useRef([]);
  const lectorRef = useRef(null);
  const reproductorRef = useRef(null);
  // Deja de esperar el primer gesto (cuando la persona ya usó el botón de sonido).
  const quitarEscuchaRef = useRef(() => {});
  // Objeto compartido con el motor (lo lee en cada cuadro, sin pasar por React).
  const estadoRef = useRef({ lectura: false, distorsion: true, verso: -1, progreso: 0, colectiva: null });

  useEffect(() => {
    versosRef.current = versos.map((v) => v.text);
  }, [versos]);

  useEffect(() => {
    videosRef.current = videos;
  }, [videos]);

  // Reloj: cada 250 ms decide el momento. React solo se vuelve a dibujar si cambia algo visible.
  useEffect(() => {
    lectorRef.current ??= new LectorColectivo();
    reproductorRef.current ??= videoColectivoRef.current ? new ReproductorVideos(videoColectivoRef.current) : null;
    const id = setInterval(() => {
      const r = leerReloj();
      const lector = lectorRef.current;
      const reproductor = reproductorRef.current;
      const voz = sonidoRef.current;
      const textos = versosRef.current;
      const hayVideos = videosRef.current.length > 0;
      let ahora = 'reposo';
      let texto = '';

      if (r.lectura) {
        ahora = 'forma';
        // Con la voz sonando, el texto sigue a la grabación (lo que se escucha), no al reloj.
        const t = voz?.tiempoVoz?.();
        if (t != null) Object.assign(r, (({ indice, progreso }) => ({ verso: indice, progreso }))(versoEnGrabacion(t)));
        lector.pausar();
        reproductor?.pausar();
        estadoRef.current.colectiva = null;
      } else {
        // 1. Poesía escrita (si hay videos, con tope de tiempo para dejarles lugar).
        if (!lector.terminado && hayVideos && r.fase >= LIMITE_ESCRITA_S) {
          lector.terminar();
          voz?.callar?.();
        }
        if (!lector.terminado) {
          const c = lector.actualizar(Date.now(), textos, voz?.sonando ? (t) => voz.decir(t) : null);
          estadoRef.current.colectiva = c;
          if (!c.terminado) {
            ahora = 'escrita';
            texto = c.texto;
          }
        }
        if (ahora !== 'escrita') {
          // Lo escrito queda en el margen.
          estadoRef.current.colectiva = { texto: '', progreso: 1, previos: textos.slice(-4) };
          // 2. Videos en lengua de señas.
          if (hayVideos && reproductor?.actualizar(videosRef.current)) ahora = 'videos';
          else if (!textos.length) texto = SIN_VERSOS;
        }
      }

      Object.assign(estadoRef.current, {
        lectura: r.lectura,
        distorsion: ahora === 'escrita' || ahora === 'reposo',
        verso: r.verso,
        progreso: r.progreso,
      });
      sincronizarInterprete(videoRef.current, ahora, r.faseLectura);
      voz?.actualizar({ lectura: r.lectura, fase: r.faseLectura });
      setReloj((prev) => (prev.lectura === r.lectura && prev.verso === r.verso ? prev : r));
      setMomento(ahora);
      setColectiva(texto);
    }, TICK_MS);
    return () => {
      clearInterval(id);
      reproductorRef.current?.destruir();
      reproductorRef.current = null;
    };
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

  // Sonido: encendido desde el inicio (el monitor no tiene sonido).
  useEffect(() => {
    if (!conSonido) return undefined;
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
  }, [conSonido]);

  // Pantallas del museo: siempre encendidas; el monitor, además, con el QR.
  useEffect(() => {
    if (!suelta) return undefined;
    let cancelado = false;
    if (monitor) {
      cargarQr()
        .then(({ default: QRCode }) =>
          QRCode.toString(`${window.location.origin}${RUTA_ESCRIBAMOS}`, { type: 'svg', margin: 1, color: { dark: '#16122b', light: '#ffffff' } }),
        )
        .then((svg) => !cancelado && setQr(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`))
        .catch(() => {});
    }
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
  }, [suelta, monitor]);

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

  const titulo = TITULOS[reloj.lectura ? 'forma' : momento];
  const versoVisible = reloj.lectura ? (reloj.verso >= 0 ? VERSOS[reloj.verso].texto : '') : colectiva;
  const clase = [
    'obra',
    `obra--${modo}`,
    `obra--momento-${reloj.lectura ? 'forma' : momento}`,
    reloj.lectura && 'obra--lectura',
    conHydra && 'obra--hydra',
  ]
    .filter(Boolean)
    .join(' ');

  const controles = conSonido && (
    <div className="obra__controles">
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
    </div>
  );

  const pieza = (
    <div className="obra__pieza">
      <div className="obra__encabezado">
        <div className="obra__titulos">
          {suelta && (
            <>
              <h1 className="obra__sitio">Relatos al margen</h1>
              <div className="obra__regla" aria-hidden="true" />
            </>
          )}
          <p className="obra__laboratorio">Presentación del Laboratorio:</p>
          {suelta ? (
            <p className="obra__tema">Cuerpo, relato y poesía</p>
          ) : (
            <h1 tabIndex={-1} className="obra__tema">
              Cuerpo, relato y poesía
            </h1>
          )}
        </div>
        {controles}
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
            {/* Los versos en lengua de señas del público (momento 2). */}
            <video ref={videoColectivoRef} className="obra__video-colectivo" muted playsInline preload="none" aria-label="Poesía colectiva en lengua de señas" />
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

  if (!suelta) return <div className={clase}>{pieza}</div>;

  return (
    <div className={clase}>
      <main id="contenido" className="obra__main">
        {pieza}
        {monitor && (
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
        )}
      </main>
    </div>
  );
}
