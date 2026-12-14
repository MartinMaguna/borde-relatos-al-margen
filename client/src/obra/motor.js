/**
 * Motor visual de «La forma de las cadenas»: se carga solo en /obra (import dinámico).
 *
 *   capa 1 · hydra-synth: el video de la intérprete (LSU) distorsionado, fuera de la lectura.
 *   capa 2 · p5.js: línea braille, versos manuscritos, círculos, trazo violeta y anillos que laten.
 *   (capa 3 · DOM: títulos, poema, estado y controles; está en ObraPage).
 *
 * Un solo bucle (el de p5) mueve las dos capas. Pausar = detener ese bucle.
 * Sin destellos: los cambios de luz son lentos y de bajo contraste (WCAG 2.3.1).
 *
 * `estado` es un objeto mutable que la página actualiza cada 250 ms:
 *   { lectura, distorsion, textura, verso, progreso, colectiva: { texto, progreso, previos } }
 */
import { VERSOS } from './poema.js';
import { aBraille } from './braille.js';

const COLOR = {
  tinta: '#16122b',
  violeta: '#5b2a9a',
  indigo: '#2f2a8c',
  linea: '#7c7690',
};
const LETRA = 'Caveat';

/** Ruido suave (0..1) a partir de senos: sirve para la intensidad del glitch sin saltos de luz. */
const suave = (t) => 0.5 + 0.25 * Math.sin(t * 0.37) + 0.15 * Math.sin(t * 0.91 + 1.3) + 0.1 * Math.sin(t * 2.3 + 0.4);

/** Resuelve cuando el video tiene su primer cuadro (medidas conocidas); falla a los 8 s. */
function esperarVideo(video) {
  if (video.readyState >= 2 && video.videoWidth) return Promise.resolve();
  return new Promise((resolve, reject) => {
    // Si el video no carga (algunos celulares lo frenan), la obra sigue sin la capa hydra.
    const espera = setTimeout(() => reject(new Error('El video no cargó a tiempo')), 8000);
    video.addEventListener(
      'loadeddata',
      () => {
        clearTimeout(espera);
        resolve();
      },
      { once: true },
    );
  });
}

async function crearHydra(canvas, video) {
  // hydra-synth (y sus dependencias) usan `global`, de Node: en el navegador es window.
  globalThis.global ??= globalThis;
  const { default: Hydra } = await import('hydra-synth');
  const hydra = new Hydra({ canvas, detectAudio: false, makeGlobal: false, autoLoop: false, precision: 'mediump' });
  const h = hydra.synth;
  // hydra necesita las medidas del video: se espera al primer cuadro.
  await esperarVideo(video);
  h.s0.init({ src: video, dynamic: true });
  const intensidad = () => Math.max(0, suave(h.time * 0.6) - 0.35) * 1.6;
  // Desgarros: bandas horizontales que se corren de a ratos.
  const corrimiento = () => (intensidad() > 0.55 ? 0.04 * Math.sin(h.time * 1.7) : 0);
  h.src(h.s0)
    .saturate(0)
    .contrast(1.12)
    .modulate(h.noise(2.2, 0.06), () => 0.008 + 0.03 * intensidad())
    .modulateScrollX(h.osc(28, 0.02).thresh(0.93, 0.02), () => 0.06 * intensidad(), 0)
    .scrollX(corrimiento)
    .pixelate(() => 120 + 900 * (1 - intensidad()), () => 120 + 900 * (1 - intensidad()))
    .blend(h.src(h.o0).scale(1.006), 0.3)
    .color(0.97, 0.93, 1.05)
    .out(h.o0);
  // Textura sin la intérprete (durante la voz de «La forma de las cadenas»): ruido y ondas
  // lentas en blanco y negro, como papel que respira. Cambios suaves, sin destellos.
  h.noise(1.6, 0.03)
    .add(h.osc(7, 0.008, 0).rotate(0.5).saturate(0), 0.25)
    .modulate(h.noise(0.8, 0.02), 0.12)
    .saturate(0)
    .contrast(0.75)
    .brightness(0.28)
    .color(0.97, 0.93, 1.05)
    .out(h.o1);
  return {
    tick: (ms) => hydra.tick(ms),
    tamano: (w, hgt) => hydra.setResolution(w, hgt),
    mostrar: (generativa) => h.render(generativa ? h.o1 : h.o0),
  };
}

/**
 * Al cargarse, p5 busca la traducción de sus mensajes de ayuda: primero en el
 * sitio (/es.json) y después en un servidor externo (jsdelivr). La obra no usa
 * esos mensajes, así que se deja una traducción vacía guardada donde p5 la busca
 * primero: no sale ninguna petición a la red.
 */
async function cargarP5() {
  try {
    // __P5_VERSION__ lo define vite.config.js (la versión instalada de p5).
    const clave = `${navigator.language}-${__P5_VERSION__}`;
    if (!localStorage.getItem(clave)) localStorage.setItem(clave, '{}');
  } catch {
    // Sin localStorage (navegación privada estricta): p5 hace su pedido y no pasa nada más.
  }
  const { default: p5 } = await import('p5');
  return p5;
}

/** Parte un texto en líneas que entran en `ancho`. */
function partir(p, texto, ancho) {
  const lineas = [];
  let linea = '';
  for (const palabra of texto.split(' ')) {
    const prueba = linea ? `${linea} ${palabra}` : palabra;
    if (linea && p.textWidth(prueba) > ancho) {
      lineas.push(linea);
      linea = palabra;
    } else linea = prueba;
  }
  if (linea) lineas.push(linea);
  return lineas;
}

function boceto(contenedor, estado, capas) {
  return (p) => {
    let w = 0;
    let h = 0;

    const medir = () => {
      w = contenedor.clientWidth;
      h = contenedor.clientHeight;
    };

    p.setup = () => {
      medir();
      p.createCanvas(w, h);
      p.pixelDensity(Math.min(2, window.devicePixelRatio || 1));
      p.textFont(LETRA);
    };

    p.windowResized = () => {
      medir();
      p.resizeCanvas(w, h);
    };

    function braille(texto, revelado) {
      const celdas = aBraille(texto);
      const paso = Math.max(9, w * 0.034); // ancho de celda
      const punto = paso * 0.2; // diámetro
      const sep = paso * 0.34; // separación entre puntos
      const visibles = Math.floor((w * 0.9) / paso);
      const hasta = Math.min(celdas.length, Math.ceil(revelado * celdas.length));
      const desde = Math.max(0, hasta - visibles);
      p.noStroke();
      p.fill(COLOR.violeta);
      for (let i = desde; i < hasta; i++) {
        const x0 = w * 0.02 + (i - desde) * paso;
        const y0 = h * 0.03;
        for (const n of celdas[i]) {
          const col = n > 3 ? 1 : 0;
          const fila = (n - 1) % 3;
          p.circle(x0 + col * sep, y0 + fila * sep, punto);
        }
      }
    }

    function versos(lineasCompletas, actual, progreso) {
      const tam = Math.max(13, h * 0.058);
      p.textSize(tam);
      p.textAlign(p.LEFT, p.BASELINE);
      p.noStroke();
      const ancho = w * 0.5;
      const alto = tam * 1.25;
      const filas = [];
      lineasCompletas.forEach((texto, i) => {
        for (const l of partir(p, texto, ancho)) filas.push({ texto: l, edad: lineasCompletas.length - i });
      });
      if (actual) {
        const visible = actual.slice(0, Math.ceil(actual.length * progreso));
        for (const l of partir(p, visible, ancho)) filas.push({ texto: l, edad: 0 });
      }
      const max = Math.floor((h * 0.62) / alto);
      const desde = Math.max(0, filas.length - max);
      filas.slice(desde).forEach((f, i) => {
        const c = p.color(COLOR.tinta);
        c.setAlpha(255 * Math.max(0.35, 1 - f.edad * 0.12));
        p.fill(c);
        p.text(f.texto, w * 0.035 + (i % 2) * w * 0.012, h * 0.2 + i * alto);
      });
    }

    function trazo(t) {
      p.noFill();
      p.stroke(COLOR.violeta);
      p.strokeWeight(Math.max(2, h * 0.007));
      p.beginShape();
      for (let i = 0; i <= 40; i++) {
        const k = i / 40;
        const x = w * (0.29 - 0.05 * k) + w * 0.035 * Math.sin(k * 9 + t * 0.4) * (0.6 + 0.4 * p.noise(k * 2, t * 0.05));
        p.vertex(x, h * (0.42 + 0.52 * k));
      }
      p.endShape();
    }

    function circulos(t) {
      p.noStroke();
      p.fill(COLOR.violeta);
      p.circle(w * 0.36, h * 0.84, h * (0.1 + 0.004 * Math.sin(t * 0.8)));
      p.fill(COLOR.indigo);
      p.circle(w * 0.43, h * 0.93, h * 0.045);
    }

    function anillos(t, lectura) {
      // Latido: dos pulsos cortos y una pausa (más marcado durante la lectura).
      const fase = (t * (lectura ? 1.1 : 0.8)) % 1;
      const latido = Math.exp(-((fase - 0.1) ** 2) / 0.004) + 0.6 * Math.exp(-((fase - 0.3) ** 2) / 0.004);
      const cx = w * 0.88;
      const cy = h * 0.8;
      const r = h * 0.15;
      p.noFill();
      p.stroke(COLOR.linea);
      p.strokeWeight(1);
      p.circle(cx, cy, 2 * r * (1 + 0.035 * latido));
      p.circle(cx, cy, 2 * r * 0.72 * (1 + 0.05 * latido));
      // Una onda que se expande y se apaga.
      const onda = p.color(COLOR.linea);
      onda.setAlpha(110 * (1 - fase));
      p.stroke(onda);
      p.circle(cx, cy, 2 * r * (1 + fase * 0.5));
    }

    p.draw = () => {
      const t = p.millis() / 1000;
      p.clear();
      capas.hydraTick?.(p.deltaTime);

      if (estado.lectura) {
        const indice = estado.verso;
        const previos = indice > 0 ? VERSOS.slice(Math.max(0, indice - 6), indice).map((v) => v.texto) : [];
        const actual = indice >= 0 ? VERSOS[indice].texto : '';
        braille(actual || 'La forma de las cadenas', indice >= 0 ? estado.progreso : 1);
        versos(previos, actual, estado.progreso);
      } else {
        // Poesía colectiva: el verso que se está leyendo (lo maneja LectorColectivo, en la página).
        const { texto, progreso, previos } = estado.colectiva ?? { texto: '', progreso: 0, previos: [] };
        braille(texto, progreso);
        versos(previos, texto, progreso);
      }
      trazo(t);
      circulos(t);
      anillos(t, estado.lectura);
    };

  };
}

/**
 * Arranca las capas. Devuelve controles: pausar(), reanudar(), redibujar(), destruir().
 * Si WebGL no está disponible, la capa hydra no arranca y la página muestra el video
 * con un filtro CSS (`conHydra: false`).
 */
export async function iniciarMotor({ escenario, video, lienzoHydra, estado }) {
  const p5 = await cargarP5();
  await document.fonts?.load(`32px ${LETRA}`).catch(() => {});
  // Sin los mensajes de ayuda de p5 (piden traducciones a la red y la obra no los necesita).
  p5.disableFriendlyErrors = true;
  const capas = { hydraTick: null };
  const sketch = new p5(boceto(escenario, estado, capas), escenario);
  let hydra = null;
  try {
    hydra = await crearHydra(lienzoHydra, video);
    const ajustar = () => {
      const { clientWidth, clientHeight } = lienzoHydra;
      if (clientWidth && clientHeight) hydra.tamano(Math.round(clientWidth), Math.round(clientHeight));
    };
    ajustar();
    window.addEventListener('resize', ajustar);
    hydra.quitar = () => window.removeEventListener('resize', ajustar);
    // hydra solo trabaja cuando se ve: con la intérprete distorsionada (poesía escrita, reposo)
    // o con la textura generativa (voz de «La forma de las cadenas»). Con la intérprete limpia
    // o con los videos del público, no.
    let generativa = false;
    capas.hydraTick = (ms) => {
      if (!estado.distorsion) return;
      const quiere = estado.textura === 'generativa';
      if (quiere !== generativa) {
        hydra.mostrar(quiere);
        generativa = quiere;
      }
      hydra.tick(ms);
    };
  } catch (err) {
    console.warn('La capa hydra no pudo arrancar (WebGL):', err);
  }

  return {
    conHydra: Boolean(hydra),
    pausar: () => sketch.noLoop(),
    reanudar: () => sketch.loop(),
    redibujar: () => sketch.redraw(),
    destruir: () => {
      hydra?.quitar?.();
      sketch.remove();
    },
  };
}
