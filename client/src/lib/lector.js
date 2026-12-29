import { vozEnEspanol } from './voces.js';

/** Parte un texto en frases cortas: algunas voces del navegador se cortan a los 15 segundos. */
export function frasesDe(texto, max = 200) {
  const frases = [];
  for (const oracion of texto.split(/(?<=[.!?…;:])\s+/)) {
    if (oracion.length <= max) frases.push(oracion);
    else frases.push(...oracion.match(new RegExp(`.{1,${max}}(?:\\s|$)|\\S{${max}}`, 'g')).map((t) => t.trim()));
  }
  return frases.filter(Boolean);
}

export const hayVozDelDispositivo = () => Boolean(globalThis.speechSynthesis) && typeof SpeechSynthesisUtterance !== 'undefined';

/**
 * Lee en voz alta los segmentos de una publicación, uno detrás del otro.
 * Usa el audio de voz neuronal si está; si no (o si falla), la voz en español más
 * natural del dispositivo. `alCambiar({ sonando, parte, terminado, error })` avisa cada cambio.
 */
export class Lector {
  constructor(segmentos, alCambiar) {
    this.segmentos = segmentos;
    this.alCambiar = alCambiar;
    this.parte = 0;
    this.frase = 0;
    this.sonando = false;
    this.turno = 0; // cada orden nueva invalida los avisos de la anterior
    this.audio = null;
    globalThis.speechSynthesis?.getVoices?.(); // las voces del sistema se cargan aparte: se piden ya
  }

  avisar(extra = {}) {
    this.alCambiar({ sonando: this.sonando, parte: this.parte, ...extra });
  }

  callar() {
    this.turno++;
    this.audio?.pause();
    if (this.hablando) globalThis.speechSynthesis?.cancel();
    this.hablando = false;
  }

  escuchar() {
    this.sonando = true;
    this.avisar();
    this.decirParte();
  }

  pausar() {
    this.callar();
    this.sonando = false;
    this.avisar();
  }

  /** Salta a otra parte; si estaba en pausa, queda en pausa. */
  irA(parte) {
    this.callar();
    this.parte = Math.max(0, Math.min(this.segmentos.length - 1, parte));
    this.frase = 0;
    this.audioDe = null;
    this.avisar();
    if (this.sonando) this.decirParte();
  }

  seguir() {
    this.frase = 0;
    this.audioDe = null;
    if (this.parte < this.segmentos.length - 1) {
      this.parte++;
      this.avisar();
      this.decirParte();
      return;
    }
    this.parte = 0;
    this.sonando = false;
    this.avisar({ terminado: true });
  }

  decirParte() {
    const { audio } = this.segmentos[this.parte];
    if (audio && !this.sinAudio) this.reproducir(audio);
    else this.hablar();
  }

  reproducir(src) {
    const turno = ++this.turno;
    // Un solo <audio> para todo: en el iPhone, el permiso para sonar es de ese elemento.
    this.audio ??= new Audio();
    const { audio } = this;
    if (this.audioDe !== src) {
      this.audioDe = src;
      audio.src = src;
    }
    const falla = () => {
      if (turno !== this.turno) return;
      this.sinAudio = true; // sigue con la voz del dispositivo
      this.hablar();
    };
    audio.onended = () => turno === this.turno && this.seguir();
    audio.onerror = falla;
    audio.play()?.catch((err) => {
      if (turno !== this.turno || err?.name === 'AbortError') return;
      if (err?.name === 'NotAllowedError') this.pausar(); // el navegador pide otro toque
      else falla();
    });
    // La parte siguiente se va bajando, para que no haya un silencio en el medio.
    const proxima = this.segmentos[this.parte + 1]?.audio;
    if (proxima) {
      this.previa = new Audio();
      this.previa.preload = 'auto';
      this.previa.src = proxima;
    }
  }

  hablar() {
    const turno = ++this.turno;
    if (!hayVozDelDispositivo()) {
      this.sonando = false;
      this.avisar({ error: true });
      return;
    }
    const sintesis = globalThis.speechSynthesis;
    const frases = frasesDe(this.segmentos[this.parte].texto);
    if (this.frase >= frases.length) {
      this.seguir();
      return;
    }
    const dicho = new SpeechSynthesisUtterance(frases[this.frase]);
    const voz = vozEnEspanol();
    if (voz) dicho.voice = voz;
    dicho.lang = voz?.lang ?? 'es-UY';
    dicho.rate = 0.95;
    const falla = () => {
      if (turno !== this.turno) return;
      this.sonando = false;
      this.avisar({ error: true });
    };
    let sono = false;
    const pedido = Date.now();
    dicho.onstart = () => (sono = true);
    dicho.onend = () => {
      if (turno !== this.turno) return;
      // Algunos navegadores sin voces dan la frase por dicha al instante, sin que suene nada.
      if (!sono && Date.now() - pedido < 50) return falla();
      this.frase++;
      this.hablar();
    };
    dicho.onerror = falla;
    this.dicho = dicho; // sin una referencia, Chrome puede descartarlo antes de que avise que terminó
    this.hablando = true;
    sintesis.cancel();
    sintesis.speak(dicho);
  }

  destruir() {
    this.alCambiar = () => {};
    this.callar();
    this.audio?.removeAttribute('src');
  }
}
